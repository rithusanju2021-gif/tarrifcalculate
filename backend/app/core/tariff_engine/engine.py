"""
Centralized, pure, independently testable Tariff Calculation Engine (v3.3)
for Rithish Tours & Travels.

Guarantees exact currency precision using Decimal + ROUND_HALF_UP (with integer paise
fields matching the JavaScript BigInt paise engine identically).

Supports ALL configurable tariff methods (Methods A–H + Legacy RTT):
  - per_km_flat  (Method A) — Actual KM * Per-KM Rate (+ Bata + Additional + Night - Discount)
  - fixed_daily  (Method B) — Chargeable Days * Daily Rental (+ Bata + Additional + Night - Discount)
  - day_rent     (Method C/D) — Chargeable Days * Daily Rental + Extra KM beyond Included KM (+ Bata + Additional + Night - Discount)
  - per_km       (Method E) — max(Actual KM, Min KM * Days) * Per-KM Rate (+ Bata + Additional + Night - Discount)
  - hybrid       (Method F) — Daily Rental + Included KM + Extra KM + Driver Bata + Additional + Night - Discount
  - multi_day    (Method G) — Independent day-wise calculation via calculate_multiday_tour()
  - legacy_fuel  (Legacy RTT) — Method 1 (<= incl: Rent + Fuel/KM + Bata) / Method 2 (> incl: Entire KM * Rate + Bata)
  - custom       (Method H) — Safe declarative formula (NO eval):
                              custom_base_fee + (days * day_rent) + (billable_km * km_rate) + (extra_km * extra_km_rate)
                              + (days * driver_bata) + additional + night - discount
"""

from __future__ import annotations

from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from typing import Any

SUPPORTED_METHODS = (
    "day_rent",
    "per_km",
    "per_km_flat",
    "fixed_daily",
    "hybrid",
    "legacy_fuel",
    "custom",
)


def to_decimal(val: Any, default: str = "0.00") -> Decimal:
    if val is None or val == "" or isinstance(val, bool):
        return Decimal(default)
    try:
        cleaned = str(val).replace(",", "").strip()
        if not cleaned:
            return Decimal(default)
        d = Decimal(cleaned)
        if not d.is_finite():
            return Decimal(default)
        return max(Decimal("0.00"), d)
    except (InvalidOperation, ValueError, TypeError):
        return Decimal(default)


def round_curr(val: Decimal) -> Decimal:
    return val.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def to_paise(val: Decimal) -> int:
    return int((round_curr(val) * 100).to_integral_value(rounding=ROUND_HALF_UP))


def format_indian_currency(val: Any, prefix: str = "Rs. ") -> str:
    """Format currency using genuine Indian Lakh/Crore grouping (e.g. 12,34,567.89)."""
    d = round_curr(to_decimal(val))
    s = f"{d:.2f}"
    int_part, frac_part = s.split(".")
    if len(int_part) <= 3:
        grouped = int_part
    else:
        last3 = int_part[-3:]
        rest = int_part[:-3]
        groups = []
        while len(rest) > 2:
            groups.insert(0, rest[-2:])
            rest = rest[:-2]
        if rest:
            groups.insert(0, rest)
        grouped = ",".join(groups) + "," + last3
    return f"{prefix}{grouped}.{frac_part}"


def _format_km(val: Decimal) -> str:
    rounded = round_curr(val)
    if rounded == rounded.to_integral_value():
        return f"{int(rounded)}"
    return f"{rounded:.2f}".rstrip("0").rstrip(".")


def validate_tariff_inputs(data: dict[str, Any]) -> list[str]:
    """Validate raw tariff inputs and return human-readable error strings."""
    errors: list[str] = []
    numeric_fields = [
        ("actual_km", "Total KM"),
        ("local_sightseeing_km", "Local Sightseeing KM"),
        ("day_rent", "Daily Rental"),
        ("included_km", "Included KM"),
        ("extra_km_rate", "Extra KM Rate"),
        ("km_rate", "Per-KM Rate"),
        ("min_km_per_day", "Minimum KM / Day"),
        ("fuel_cost_per_km", "Fuel Cost / KM"),
        ("driver_bata", "Driver Bata"),
        ("night_charge", "Night Charge"),
        ("discount", "Discount"),
        ("custom_base_fee", "Custom Base Fee"),
    ]
    for key, label in numeric_fields:
        if key not in data or data[key] is None or data[key] == "":
            continue
        raw = data[key]
        if isinstance(raw, bool):
            errors.append(f"{label} must be a valid number.")
            continue
        try:
            d = Decimal(str(raw).replace(",", "").strip())
            if not d.is_finite():
                errors.append(f"{label} must be a finite number.")
            elif d < Decimal("0"):
                errors.append(f"{label} cannot be negative.")
        except (InvalidOperation, ValueError, TypeError):
            errors.append(f"{label} must be a valid number.")

    for day_key, label in (("trip_days", "Trip Days"), ("min_billing_days", "Minimum Billing Days")):
        if day_key in data and data[day_key] is not None and data[day_key] != "":
            try:
                v = int(data[day_key])
                if v < 1:
                    errors.append(f"{label} must be at least 1.")
            except (ValueError, TypeError):
                errors.append(f"{label} must be a whole number >= 1.")

    if "vehicle_name" in data and data["vehicle_name"] is not None:
        if not str(data["vehicle_name"]).strip():
            errors.append("Vehicle name is required.")

    return errors


def _normalize_additional_charges(raw: dict[str, Any] | None) -> tuple[dict[str, Any], Decimal]:
    raw = raw or {}
    toll = round_curr(to_decimal(raw.get("toll")))
    parking = round_curr(to_decimal(raw.get("parking")))
    permit = round_curr(to_decimal(raw.get("permit")))
    other = round_curr(to_decimal(raw.get("other")))
    other_label = str(raw.get("other_label") or "Other Charges").strip()[:80] or "Other Charges"
    total = round_curr(toll + parking + permit + other)
    breakdown = {
        "toll": float(toll),
        "parking": float(parking),
        "permit": float(permit),
        "other": float(other),
        "other_label": other_label,
        "total": float(total),
        "total_paise": to_paise(total),
    }
    return breakdown, total


def _resolve_km_rate(
    *,
    trip_type: str,
    km_rate: Decimal,
    one_way_km_rate: Any,
    round_trip_km_rate: Any,
) -> Decimal:
    if trip_type == "one_way" and one_way_km_rate not in (None, "", 0, "0"):
        cand = round_curr(to_decimal(one_way_km_rate))
        if cand > Decimal("0.00"):
            return cand
    if trip_type == "round_trip" and round_trip_km_rate not in (None, "", 0, "0"):
        cand = round_curr(to_decimal(round_trip_km_rate))
        if cand > Decimal("0.00"):
            return cand
    return km_rate


def calculate_trip_tariff(
    *,
    actual_km: Any = 0,
    local_sightseeing_km: Any = 0,
    trip_days: int = 1,
    min_billing_days: int = 1,
    tariff_method: str = "day_rent",
    day_rent: Any = 0,
    included_km: Any = 250,
    extra_km_rate: Any = 0,
    km_rate: Any = 0,
    min_km_per_day: Any = 250,
    fuel_cost_per_km: Any = 0,
    driver_bata: Any = 0,
    legacy_sub_method: Any = None,
    additional_charges: dict[str, Any] | None = None,
    vehicle_name: str = "",
    trip_type: str = "round_trip",
    one_way_km_rate: Any = None,
    round_trip_km_rate: Any = None,
    night_charge: Any = 0,
    discount: Any = 0,
    custom_base_fee: Any = 0,
) -> dict[str, Any]:
    """Calculate trip rental tariff with exact Decimal precision and transparent breakdown."""
    route_km = round_curr(to_decimal(actual_km))
    sightseeing_km = round_curr(to_decimal(local_sightseeing_km))
    km = round_curr(route_km + sightseeing_km)
    t_days = max(1, int(trip_days or 1))
    min_days = max(1, int(min_billing_days or 1))
    chargeable_days = max(t_days, min_days)

    rent_per_day = round_curr(to_decimal(day_rent))
    inc_km_per_day = round_curr(to_decimal(included_km, default="250.00"))
    extra_rate = round_curr(to_decimal(extra_km_rate))
    base_km_rate = round_curr(to_decimal(km_rate))
    t_type = str(trip_type or "round_trip").strip().lower()
    if t_type not in ("one_way", "round_trip", "multi_day"):
        t_type = "round_trip"
    per_km_rate = _resolve_km_rate(
        trip_type=t_type,
        km_rate=base_km_rate,
        one_way_km_rate=one_way_km_rate,
        round_trip_km_rate=round_trip_km_rate,
    )
    min_km_day = round_curr(to_decimal(min_km_per_day, default="250.00"))
    fuel_rate = round_curr(to_decimal(fuel_cost_per_km))
    bata_per_day = round_curr(to_decimal(driver_bata))
    night_amt = round_curr(to_decimal(night_charge))
    raw_discount = round_curr(to_decimal(discount))
    custom_base = round_curr(to_decimal(custom_base_fee))

    add_breakdown, add_total = _normalize_additional_charges(additional_charges)

    method = str(tariff_method or "day_rent").strip().lower()
    if method not in SUPPORTED_METHODS:
        method = "day_rent"

    included_distance = Decimal("0.00")
    min_billable_distance = Decimal("0.00")
    billable_distance = km
    extra_distance = Decimal("0.00")
    base_rental = Decimal("0.00")
    extra_km_charge = Decimal("0.00")
    fuel_charge = Decimal("0.00")
    bata_total = round_curr(bata_per_day * chargeable_days)
    is_manual_override = False
    legacy_applied = None
    explanation_lines: list[str] = []
    formula_parts: list[str] = []

    if vehicle_name:
        explanation_lines.append(f"Vehicle: {vehicle_name}")

    if method in ("day_rent", "hybrid"):
        included_distance = round_curr(inc_km_per_day * chargeable_days)
        extra_distance = round_curr(max(Decimal("0.00"), km - included_distance))
        base_rental = round_curr(rent_per_day * chargeable_days)
        extra_km_charge = round_curr(extra_distance * extra_rate)
        subtotal = round_curr(base_rental + extra_km_charge + bata_total)

        method_label = (
            "Hybrid Pricing (Day Rent + Included/Extra KM + Bata + Charges)"
            if method == "hybrid"
            else "Day-Rent Method (Included KM + Extra KM)"
        )
        explanation_lines.extend([
            f"Total distance: {_format_km(km)} KM",
            f"Included distance: {_format_km(included_distance)} KM ({chargeable_days} day(s) × {_format_km(inc_km_per_day)} KM)",
            f"Extra distance: {_format_km(extra_distance)} KM",
            f"Base rental: {chargeable_days} × {format_indian_currency(rent_per_day)} = {format_indian_currency(base_rental)}",
            f"Extra KM charges: {_format_km(extra_distance)} × {format_indian_currency(extra_rate)} = {format_indian_currency(extra_km_charge)}",
            f"Driver bata: {chargeable_days} × {format_indian_currency(bata_per_day)} = {format_indian_currency(bata_total)}",
        ])
        if extra_distance > Decimal("0.00"):
            method_explanation = (
                f"Total distance ({_format_km(km)} km) exceeds included limit ({_format_km(included_distance)} km "
                f"for {chargeable_days} chargeable day(s)). Extra KM rate applies ONLY to "
                f"{_format_km(extra_distance)} km (included KM are never double-charged)."
            )
            formula_parts = [
                f"({chargeable_days} day(s) × {format_indian_currency(rent_per_day)} = {format_indian_currency(base_rental)} Base)",
                f"({_format_km(extra_distance)} extra km × {format_indian_currency(extra_rate)} = {format_indian_currency(extra_km_charge)})",
                f"({chargeable_days} day(s) × {format_indian_currency(bata_per_day)} = {format_indian_currency(bata_total)} Bata)",
            ]
        else:
            method_explanation = (
                f"Total distance ({_format_km(km)} km) is within included limit ({_format_km(included_distance)} km "
                f"for {chargeable_days} chargeable day(s)). No extra KM charge applies."
            )
            formula_parts = [
                f"({chargeable_days} day(s) × {format_indian_currency(rent_per_day)} = {format_indian_currency(base_rental)} Base)",
                "(0 extra km = Rs. 0.00)",
                f"({chargeable_days} day(s) × {format_indian_currency(bata_per_day)} = {format_indian_currency(bata_total)} Bata)",
            ]

    elif method == "per_km_flat":
        billable_distance = km
        base_rental = round_curr(km * per_km_rate)
        subtotal = round_curr(base_rental + bata_total)
        method_label = "Per-Kilometre Flat Rate (No Minimum KM)"
        method_explanation = (
            f"Charged strictly on actual distance ({_format_km(km)} km) × {format_indian_currency(per_km_rate)}/km "
            f"({t_type.replace('_', ' ')} rate)."
        )
        explanation_lines.extend([
            f"Total distance: {_format_km(km)} KM",
            f"Per-KM charge: {_format_km(km)} × {format_indian_currency(per_km_rate)}/km = {format_indian_currency(base_rental)}",
            f"Driver bata: {chargeable_days} × {format_indian_currency(bata_per_day)} = {format_indian_currency(bata_total)}",
        ])
        formula_parts = [
            f"({_format_km(km)} km × {format_indian_currency(per_km_rate)}/km = {format_indian_currency(base_rental)})",
            f"({chargeable_days} day(s) × {format_indian_currency(bata_per_day)} = {format_indian_currency(bata_total)} Bata)",
        ]

    elif method == "fixed_daily":
        base_rental = round_curr(rent_per_day * chargeable_days)
        subtotal = round_curr(base_rental + bata_total)
        method_label = "Fixed Daily Rental (No Extra KM Charge)"
        method_explanation = (
            f"Fixed rental charged for {chargeable_days} chargeable day(s) regardless of distance "
            f"({_format_km(km)} km recorded)."
        )
        explanation_lines.extend([
            f"Recorded distance: {_format_km(km)} KM (informational)",
            f"Fixed daily rental: {chargeable_days} × {format_indian_currency(rent_per_day)} = {format_indian_currency(base_rental)}",
            f"Driver bata: {chargeable_days} × {format_indian_currency(bata_per_day)} = {format_indian_currency(bata_total)}",
        ])
        formula_parts = [
            f"({chargeable_days} day(s) × {format_indian_currency(rent_per_day)} = {format_indian_currency(base_rental)} Fixed)",
            f"({chargeable_days} day(s) × {format_indian_currency(bata_per_day)} = {format_indian_currency(bata_total)} Bata)",
        ]

    elif method == "per_km":
        min_billable_distance = round_curr(min_km_day * chargeable_days)
        included_distance = min_billable_distance
        billable_distance = round_curr(max(km, min_billable_distance))
        extra_distance = round_curr(max(Decimal("0.00"), km - min_billable_distance))
        base_rental = round_curr(billable_distance * per_km_rate)
        subtotal = round_curr(base_rental + bata_total)

        method_label = "Per-Kilometre Method (with Minimum Billing)"
        explanation_lines.extend([
            f"Actual distance: {_format_km(km)} KM",
            f"Minimum billable distance: {_format_km(min_billable_distance)} KM ({chargeable_days} day(s) × {_format_km(min_km_day)} KM)",
            f"Final billable distance: {_format_km(billable_distance)} KM",
            f"Base amount: {_format_km(billable_distance)} × {format_indian_currency(per_km_rate)}/km = {format_indian_currency(base_rental)}",
            f"Driver bata: {chargeable_days} × {format_indian_currency(bata_per_day)} = {format_indian_currency(bata_total)}",
        ])
        if km < min_billable_distance:
            method_explanation = (
                f"Actual distance ({_format_km(km)} km) is below minimum billable distance "
                f"({_format_km(min_billable_distance)} km = {chargeable_days} day(s) × {_format_km(min_km_day)} km). "
                f"Minimum billing applied."
            )
        else:
            method_explanation = (
                f"Actual distance ({_format_km(km)} km) meets or exceeds minimum ({_format_km(min_billable_distance)} km). "
                f"Billed once on {_format_km(billable_distance)} km ({_format_km(extra_distance)} km above minimum "
                f"is already included — no double-charging)."
            )
        formula_parts = [
            f"({_format_km(billable_distance)} billable km × {format_indian_currency(per_km_rate)}/km = {format_indian_currency(base_rental)})",
            f"({chargeable_days} day(s) × {format_indian_currency(bata_per_day)} = {format_indian_currency(bata_total)} Bata)",
        ]

    elif method == "custom":
        included_distance = round_curr(inc_km_per_day * chargeable_days)
        extra_distance = round_curr(max(Decimal("0.00"), km - included_distance))
        day_rent_part = round_curr(rent_per_day * chargeable_days)
        km_part = round_curr(km * per_km_rate)
        base_rental = round_curr(custom_base + day_rent_part + km_part)
        extra_km_charge = round_curr(extra_distance * extra_rate)
        subtotal = round_curr(base_rental + extra_km_charge + bata_total)

        method_label = "Custom Configurable Pricing Formula"
        method_explanation = (
            "Declarative formula combining Custom Base Fee + (Days × Rent) + (KM × Per-KM Rate) "
            "+ (Extra KM beyond Included × Extra Rate) + Bata + Charges − Discount."
        )
        explanation_lines.extend([
            f"Custom base fee: {format_indian_currency(custom_base)}",
            f"Daily rent component: {chargeable_days} × {format_indian_currency(rent_per_day)} = {format_indian_currency(day_rent_part)}",
            f"Distance component: {_format_km(km)} × {format_indian_currency(per_km_rate)}/km = {format_indian_currency(km_part)}",
            f"Extra KM charges (>{_format_km(included_distance)} km): {_format_km(extra_distance)} × {format_indian_currency(extra_rate)} = {format_indian_currency(extra_km_charge)}",
            f"Driver bata: {chargeable_days} × {format_indian_currency(bata_per_day)} = {format_indian_currency(bata_total)}",
        ])
        formula_parts = [
            f"({format_indian_currency(custom_base)} Fee + {format_indian_currency(day_rent_part)} Rent + {format_indian_currency(km_part)} KM)",
            f"({_format_km(extra_distance)} extra km × {format_indian_currency(extra_rate)} = {format_indian_currency(extra_km_charge)})",
            f"({chargeable_days} day(s) × {format_indian_currency(bata_per_day)} = {format_indian_currency(bata_total)} Bata)",
        ]

    else:
        included_distance = round_curr(inc_km_per_day * chargeable_days)
        if legacy_sub_method in (1, "1", "method_1"):
            legacy_applied = 1
            is_manual_override = True
        elif legacy_sub_method in (2, "2", "method_2"):
            legacy_applied = 2
            is_manual_override = True
        else:
            legacy_applied = 1 if km <= included_distance else 2
            is_manual_override = False

        if legacy_applied == 1:
            base_rental = round_curr(rent_per_day * chargeable_days)
            fuel_charge = round_curr(km * fuel_rate)
            subtotal = round_curr(base_rental + fuel_charge + bata_total)
            method_label = "Legacy RTT Method 1: Day Rent + Fuel Cost"
            method_explanation = (
                f"Actual distance ({_format_km(km)} km) is within included limit ({_format_km(included_distance)} km)"
                + (" [Manual Override]." if is_manual_override else ".")
            )
            explanation_lines.extend([
                f"Total distance: {_format_km(km)} KM (Included limit: {_format_km(included_distance)} KM)",
                f"Day rent: {chargeable_days} × {format_indian_currency(rent_per_day)} = {format_indian_currency(base_rental)}",
                f"Fuel cost: {_format_km(km)} × {format_indian_currency(fuel_rate)} = {format_indian_currency(fuel_charge)}",
                f"Driver bata: {chargeable_days} × {format_indian_currency(bata_per_day)} = {format_indian_currency(bata_total)}",
            ])
            formula_parts = [
                f"({chargeable_days} day(s) × {format_indian_currency(rent_per_day)} = {format_indian_currency(base_rental)} Rent)",
                f"({_format_km(km)} km × {format_indian_currency(fuel_rate)} Fuel = {format_indian_currency(fuel_charge)})",
                f"({chargeable_days} day(s) × {format_indian_currency(bata_per_day)} = {format_indian_currency(bata_total)} Bata)",
            ]
        else:
            billable_distance = km
            extra_distance = round_curr(max(Decimal("0.00"), km - included_distance))
            base_rental = round_curr(km * per_km_rate)
            subtotal = round_curr(base_rental + bata_total)
            method_label = "Legacy RTT Method 2: Entire Distance × KM Rate"
            method_explanation = (
                f"Actual distance ({_format_km(km)} km) exceeds included limit ({_format_km(included_distance)} km). "
                f"KM rate applies to entire distance; day rent and fuel cost are NOT added"
                + (" [Manual Override]." if is_manual_override else ".")
            )
            explanation_lines.extend([
                f"Total distance: {_format_km(km)} KM (Exceeds {_format_km(included_distance)} KM limit)",
                f"Entire KM charge: {_format_km(km)} × {format_indian_currency(per_km_rate)}/km = {format_indian_currency(base_rental)}",
                f"Driver bata: {chargeable_days} × {format_indian_currency(bata_per_day)} = {format_indian_currency(bata_total)}",
            ])
            formula_parts = [
                f"({_format_km(km)} km entire distance × {format_indian_currency(per_km_rate)}/km = {format_indian_currency(base_rental)})",
                f"({chargeable_days} day(s) × {format_indian_currency(bata_per_day)} = {format_indian_currency(bata_total)} Bata)",
            ]

    if add_total > Decimal("0.00"):
        explanation_lines.append(f"Additional charges: {format_indian_currency(add_total)}")
        formula_parts.append(f"{format_indian_currency(add_total)} Additional Charges")
    if night_amt > Decimal("0.00"):
        explanation_lines.append(f"Night charge: {format_indian_currency(night_amt)}")
        formula_parts.append(f"{format_indian_currency(night_amt)} Night Charge")

    gross_total = round_curr(subtotal + add_total + night_amt)
    discount_amt = min(raw_discount, gross_total)
    final_amount = round_curr(max(Decimal("0.00"), gross_total - discount_amt))

    if discount_amt > Decimal("0.00"):
        explanation_lines.append(f"Discount: -{format_indian_currency(discount_amt)}")
        formula = " + ".join(formula_parts) + f" − {format_indian_currency(discount_amt)} Discount = {format_indian_currency(final_amount)}"
    else:
        formula = " + ".join(formula_parts) + f" = {format_indian_currency(final_amount)}"

    explanation_lines.append(f"Grand Total = {format_indian_currency(final_amount)}")

    return {
        "tariff_method": method,
        "trip_type": t_type,
        "method_label": method_label,
        "method_explanation": method_explanation,
        "legacy_applied_method": legacy_applied,
        "is_manual_override": is_manual_override,
        "trip_days": t_days,
        "min_billing_days": min_days,
        "chargeable_days": chargeable_days,
        "route_distance_km": float(route_km),
        "local_sightseeing_km": float(sightseeing_km),
        "total_coverage_km": float(km),
        "total_distance_km": float(km),
        "included_distance_km": float(included_distance),
        "min_billable_distance_km": float(min_billable_distance),
        "billable_distance_km": float(billable_distance),
        "extra_distance_km": float(extra_distance),
        "day_rent_per_day": float(rent_per_day),
        "included_km_per_day": float(inc_km_per_day),
        "extra_km_rate": float(extra_rate),
        "km_rate": float(per_km_rate),
        "min_km_per_day": float(min_km_day),
        "fuel_cost_per_km": float(fuel_rate),
        "driver_bata_per_day": float(bata_per_day),
        "custom_base_fee": float(custom_base),
        "base_rental": float(base_rental),
        "base_rental_paise": to_paise(base_rental),
        "extra_km_charge": float(extra_km_charge),
        "extra_km_charge_paise": to_paise(extra_km_charge),
        "fuel_charge": float(fuel_charge),
        "fuel_charge_paise": to_paise(fuel_charge),
        "driver_bata_total": float(bata_total),
        "driver_bata_total_paise": to_paise(bata_total),
        "additional_charges": add_breakdown,
        "additional_charges_total": float(add_total),
        "additional_charges_total_paise": to_paise(add_total),
        "night_charge": float(night_amt),
        "night_charge_paise": to_paise(night_amt),
        "gross_total": float(gross_total),
        "gross_total_paise": to_paise(gross_total),
        "discount_amount": float(discount_amt),
        "discount_amount_paise": to_paise(discount_amt),
        "subtotal": float(subtotal),
        "subtotal_paise": to_paise(subtotal),
        "final_amount": float(final_amount),
        "final_amount_paise": to_paise(final_amount),
        "formula": formula,
        "explanation_lines": explanation_lines,
    }


def compare_tariff_methods(**kwargs: Any) -> list[dict[str, Any]]:
    """Compare all supported calculation methods side-by-side without auto-selecting cheapest."""
    results: list[dict[str, Any]] = []
    for method in SUPPORTED_METHODS:
        params = dict(kwargs)
        params["tariff_method"] = method
        res = calculate_trip_tariff(**params)
        results.append({
            "tariff_method": method,
            "method_label": res["method_label"],
            "base_rental": res["base_rental"],
            "extra_km_charge": res["extra_km_charge"],
            "fuel_charge": res["fuel_charge"],
            "driver_bata_total": res["driver_bata_total"],
            "additional_charges_total": res["additional_charges_total"],
            "night_charge": res["night_charge"],
            "discount_amount": res["discount_amount"],
            "final_amount": res["final_amount"],
            "final_amount_paise": res["final_amount_paise"],
            "formula": res["formula"],
        })
    return results


def calculate_multiday_tour(
    days_data: list[dict[str, Any]],
    min_billing_days: int = 1,
    package_additional_charges: dict[str, Any] | None = None,
    package_night_charge: Any = 0,
    package_discount: Any = 0,
    package_total_km_override: Any = None,
) -> dict[str, Any]:
    """Calculate a multi-day tour package with independent per-day rules & optional overrides.

    Guarantees:
      final_amount_paise == max(0, sum(days.final_amount_paise) + min_day_adjustment_paise
                                + package_additional_charges_paise + package_night_charge_paise
                                - package_discount_paise)
    """
    calculated_days: list[dict[str, Any]] = []
    total_route_km_paise = 0
    total_sightseeing_km_paise = 0
    total_km_paise = 0
    total_inc_paise = 0
    total_extra_paise = 0
    total_base_paise = 0
    total_extra_chg_paise = 0
    total_fuel_paise = 0
    total_bata_paise = 0
    total_night_paise = 0
    total_day_discount_paise = 0
    days_subtotal_paise = 0

    for idx, day in enumerate(days_data):
        calc = calculate_trip_tariff(
            actual_km=day.get("actual_km", 0),
            local_sightseeing_km=day.get("local_sightseeing_km", 0),
            trip_days=1,
            min_billing_days=1,
            tariff_method=day.get("tariff_method", "day_rent"),
            day_rent=day.get("day_rent", 0),
            included_km=day.get("included_km", 250),
            extra_km_rate=day.get("extra_km_rate", 0),
            km_rate=day.get("km_rate", 0),
            min_km_per_day=day.get("min_km_per_day", 250),
            fuel_cost_per_km=day.get("fuel_cost_per_km", 0),
            driver_bata=day.get("driver_bata", 0),
            legacy_sub_method=day.get("legacy_sub_method"),
            additional_charges=day.get("additional_charges"),
            vehicle_name=str(day.get("vehicle_name") or ""),
            trip_type="multi_day",
            night_charge=day.get("night_charge", 0),
            discount=day.get("discount", 0),
            custom_base_fee=day.get("custom_base_fee", 0),
        )

        total_route_km_paise += to_paise(to_decimal(calc["route_distance_km"]))
        total_sightseeing_km_paise += to_paise(to_decimal(calc["local_sightseeing_km"]))
        total_km_paise += to_paise(to_decimal(calc["total_distance_km"]))
        total_inc_paise += to_paise(to_decimal(calc["included_distance_km"]))
        total_extra_paise += to_paise(to_decimal(calc["extra_distance_km"]))
        total_base_paise += calc["base_rental_paise"]
        total_extra_chg_paise += calc["extra_km_charge_paise"]
        total_fuel_paise += calc["fuel_charge_paise"]
        total_bata_paise += calc["driver_bata_total_paise"]
        total_night_paise += calc["night_charge_paise"]
        total_day_discount_paise += calc["discount_amount_paise"]
        days_subtotal_paise += calc["final_amount_paise"]

        calculated_days.append(
            {
                "day_number": int(day.get("day_number") or idx + 1),
                "title": str(day.get("title") or f"Day {idx + 1}"),
                "overnight_halt": str(day.get("overnight_halt") or ""),
                "stops": day.get("stops") or [],
                **calc,
            }
        )

    actual_days_count = len(calculated_days)
    min_days = max(1, int(min_billing_days or 1))
    extra_min_days = max(0, min_days - actual_days_count)
    min_day_adj_paise = 0
    min_day_adj_detail = ""

    if extra_min_days > 0 and calculated_days:
        ref = calculated_days[0]
        if ref["tariff_method"] == "per_km":
            ref_day_charge = round_curr(to_decimal(ref["min_km_per_day"]) * to_decimal(ref["km_rate"]))
        else:
            ref_day_charge = to_decimal(ref["day_rent_per_day"])
        ref_bata = to_decimal(ref["driver_bata_per_day"])
        ref_day_paise = to_paise(ref_day_charge)
        ref_bata_paise = to_paise(ref_bata)
        min_day_adj_paise = (ref_day_paise + ref_bata_paise) * extra_min_days
        total_base_paise += ref_day_paise * extra_min_days
        total_bata_paise += ref_bata_paise * extra_min_days
        min_day_adj_detail = (
            f"{extra_min_days} minimum billing day(s) added: "
            f"{extra_min_days} × ({format_indian_currency(ref_day_charge)} base + "
            f"{format_indian_currency(ref_bata)} bata)"
        )

    pkg_add_breakdown, pkg_add_total = _normalize_additional_charges(package_additional_charges)
    pkg_add_paise = to_paise(pkg_add_total)
    pkg_night_paise = to_paise(round_curr(to_decimal(package_night_charge)))
    total_night_paise += pkg_night_paise

    gross_paise = days_subtotal_paise + min_day_adj_paise + pkg_add_paise + pkg_night_paise
    raw_pkg_discount_paise = to_paise(round_curr(to_decimal(package_discount)))
    applied_pkg_discount_paise = min(raw_pkg_discount_paise, gross_paise)
    final_paise = max(0, gross_paise - applied_pkg_discount_paise)

    has_override = package_total_km_override not in (None, "")
    display_km_paise = to_paise(round_curr(to_decimal(package_total_km_override))) if has_override else total_km_paise

    return {
        "days": calculated_days,
        "days_count": actual_days_count,
        "min_billing_days": min_days,
        "chargeable_days": max(actual_days_count, min_days),
        "min_day_adjustment": min_day_adj_paise / 100.0,
        "min_day_adjustment_paise": min_day_adj_paise,
        "min_day_adjustment_detail": min_day_adj_detail,
        "calculated_distance_km": total_km_paise / 100.0,
        "route_distance_km": total_route_km_paise / 100.0,
        "local_sightseeing_km": total_sightseeing_km_paise / 100.0,
        "total_coverage_km": display_km_paise / 100.0,
        "is_total_distance_overridden": has_override,
        "total_distance_km": display_km_paise / 100.0,
        "included_distance_km": total_inc_paise / 100.0,
        "extra_distance_km": total_extra_paise / 100.0,
        "base_rental": total_base_paise / 100.0,
        "base_rental_paise": total_base_paise,
        "extra_km_charge": total_extra_chg_paise / 100.0,
        "extra_km_charge_paise": total_extra_chg_paise,
        "fuel_charge": total_fuel_paise / 100.0,
        "fuel_charge_paise": total_fuel_paise,
        "driver_bata_total": total_bata_paise / 100.0,
        "driver_bata_total_paise": total_bata_paise,
        "night_charge": total_night_paise / 100.0,
        "night_charge_paise": total_night_paise,
        "package_night_charge": pkg_night_paise / 100.0,
        "package_night_charge_paise": pkg_night_paise,
        "package_additional_charges": pkg_add_breakdown,
        "additional_charges_total": pkg_add_paise / 100.0,
        "additional_charges_total_paise": pkg_add_paise,
        "discount_amount": (total_day_discount_paise + applied_pkg_discount_paise) / 100.0,
        "discount_amount_paise": total_day_discount_paise + applied_pkg_discount_paise,
        "package_discount": applied_pkg_discount_paise / 100.0,
        "package_discount_paise": applied_pkg_discount_paise,
        "final_amount": final_paise / 100.0,
        "final_amount_paise": final_paise,
    }
