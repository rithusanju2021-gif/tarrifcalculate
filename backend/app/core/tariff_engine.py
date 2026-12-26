"""
Centralized, pure, independently testable Tariff Calculation Engine (v3.0)
for Rithish Tours & Travels.

Guarantees exact currency precision using Decimal + ROUND_HALF_UP (with integer paise
fields matching the JavaScript BigInt paise engine identically).

Supports three clearly documented methods:
  A. day_rent    — Base Day Rent + Extra KM (strictly beyond included KM; NEVER double-charged) + Driver Bata + Additional Charges
  B. per_km      — Max(Actual KM, Min Billable KM) * Per-KM Rate + Driver Bata + Additional Charges
  C. legacy_fuel — Preserved existing RTT rule:
                   Method 1 (actual_km <= included_km): Day Rent + (Actual KM * Fuel/KM) + Driver Bata
                   Method 2 (actual_km >  included_km): (Entire Actual KM * KM Rate) + Driver Bata
                   (with optional manual override)
"""

from __future__ import annotations

from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from typing import Any


def to_decimal(val: Any, default: str = "0.00") -> Decimal:
    if val is None or val == "":
        return Decimal(default)
    if isinstance(val, bool):
        return Decimal(default)
    try:
        d = Decimal(str(val))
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
        ("day_rent", "Daily Rental"),
        ("included_km", "Included KM"),
        ("extra_km_rate", "Extra KM Rate"),
        ("km_rate", "Per-KM Rate"),
        ("min_km_per_day", "Minimum KM / Day"),
        ("fuel_cost_per_km", "Fuel Cost / KM"),
        ("driver_bata", "Driver Bata"),
    ]
    for key, label in numeric_fields:
        if key not in data or data[key] is None or data[key] == "":
            continue
        raw = data[key]
        if isinstance(raw, bool):
            errors.append(f"{label} must be a valid number.")
            continue
        try:
            d = Decimal(str(raw))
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


def _normalize_additional_charges(raw: dict[str, Any] | None) -> tuple[dict[str, float], Decimal]:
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


def calculate_trip_tariff(
    *,
    actual_km: Any = 0,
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
) -> dict[str, Any]:
    """Calculate trip rental tariff with exact Decimal precision and full explanation."""
    km = round_curr(to_decimal(actual_km))
    t_days = max(1, int(trip_days or 1))
    min_days = max(1, int(min_billing_days or 1))
    chargeable_days = max(t_days, min_days)

    rent_per_day = round_curr(to_decimal(day_rent))
    inc_km_per_day = round_curr(to_decimal(included_km, default="250.00"))
    extra_rate = round_curr(to_decimal(extra_km_rate))
    per_km_rate = round_curr(to_decimal(km_rate))
    min_km_day = round_curr(to_decimal(min_km_per_day, default="250.00"))
    fuel_rate = round_curr(to_decimal(fuel_cost_per_km))
    bata_per_day = round_curr(to_decimal(driver_bata))

    add_breakdown, add_total = _normalize_additional_charges(additional_charges)

    method = str(tariff_method or "day_rent").strip().lower()
    if method not in ("day_rent", "per_km", "legacy_fuel"):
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

    if vehicle_name:
        explanation_lines.append(f"Vehicle: {vehicle_name}")

    if method == "day_rent":
        included_distance = round_curr(inc_km_per_day * chargeable_days)
        extra_distance = round_curr(max(Decimal("0.00"), km - included_distance))
        base_rental = round_curr(rent_per_day * chargeable_days)
        extra_km_charge = round_curr(extra_distance * extra_rate)
        subtotal = round_curr(base_rental + extra_km_charge + bata_total)
        final_amount = round_curr(subtotal + add_total)

        method_label = "Day-Rent Method (Included KM + Extra KM)"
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

    elif method == "per_km":
        min_billable_distance = round_curr(min_km_day * chargeable_days)
        included_distance = min_billable_distance
        billable_distance = round_curr(max(km, min_billable_distance))
        extra_distance = round_curr(max(Decimal("0.00"), km - min_billable_distance))
        base_rental = round_curr(billable_distance * per_km_rate)
        extra_km_charge = Decimal("0.00")
        subtotal = round_curr(base_rental + bata_total)
        final_amount = round_curr(subtotal + add_total)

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
            final_amount = round_curr(subtotal + add_total)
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
            final_amount = round_curr(subtotal + add_total)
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

    explanation_lines.append(f"Grand Total = {format_indian_currency(final_amount)}")
    formula = " + ".join(formula_parts) + f" = {format_indian_currency(final_amount)}"

    return {
        "tariff_method": method,
        "method_label": method_label,
        "method_explanation": method_explanation,
        "legacy_applied_method": legacy_applied,
        "is_manual_override": is_manual_override,
        "trip_days": t_days,
        "min_billing_days": min_days,
        "chargeable_days": chargeable_days,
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
        "subtotal": float(subtotal),
        "subtotal_paise": to_paise(subtotal),
        "final_amount": float(final_amount),
        "final_amount_paise": to_paise(final_amount),
        "formula": formula,
        "explanation_lines": explanation_lines,
    }


def calculate_multiday_tour(
    days_data: list[dict[str, Any]],
    min_billing_days: int = 1,
    package_additional_charges: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """
    Calculate a multi-day tour package with independent per-day rules.
    Guarantees final_amount == sum(days.final_amount) + min_day_adjustment + package_additional_charges.
    """
    calculated_days: list[dict[str, Any]] = []
    total_km_paise = 0
    total_inc_paise = 0
    total_extra_paise = 0
    total_base_paise = 0
    total_extra_chg_paise = 0
    total_fuel_paise = 0
    total_bata_paise = 0
    days_subtotal_paise = 0

    for idx, day in enumerate(days_data):
        calc = calculate_trip_tariff(
            actual_km=day.get("actual_km", 0),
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
        )

        total_km_paise += to_paise(to_decimal(calc["total_distance_km"]))
        total_inc_paise += to_paise(to_decimal(calc["included_distance_km"]))
        total_extra_paise += to_paise(to_decimal(calc["extra_distance_km"]))
        total_base_paise += calc["base_rental_paise"]
        total_extra_chg_paise += calc["extra_km_charge_paise"]
        total_fuel_paise += calc["fuel_charge_paise"]
        total_bata_paise += calc["driver_bata_total_paise"]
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
    final_paise = days_subtotal_paise + min_day_adj_paise + pkg_add_paise

    return {
        "days": calculated_days,
        "days_count": actual_days_count,
        "min_billing_days": min_days,
        "chargeable_days": max(actual_days_count, min_days),
        "min_day_adjustment": min_day_adj_paise / 100.0,
        "min_day_adjustment_paise": min_day_adj_paise,
        "min_day_adjustment_detail": min_day_adj_detail,
        "total_distance_km": total_km_paise / 100.0,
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
        "package_additional_charges": pkg_add_breakdown,
        "additional_charges_total": pkg_add_paise / 100.0,
        "additional_charges_total_paise": pkg_add_paise,
        "final_amount": final_paise / 100.0,
        "final_amount_paise": final_paise,
    }
