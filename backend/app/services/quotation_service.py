"""Quotation PDF & WhatsApp formatter service (v4.0).

Features:
  - Uses the official Rithish Tours & Travels logo (`Centered Rithish Tours Logo.png`)
    centered in the header on Page 1 and repeated on every subsequent page without
    cropping, stretching, or excessive blank margins.
  - Eliminates Page 1 -> Page 2 voids using tight natural ReportLab flow, per-day
    `KeepTogether` cards, repeating table headers (`repeatRows=1`), and a unified
    `KeepTogether` summary + Grand Total + Terms block.
  - Renders complete Customer, Trip, Vehicle, Day-Wise Itinerary, Day-Wise Tariff
    Calculation Breakdown (KM-Wise / Day-Rent), and Complete Expense Breakdown
    (Vehicle Rent / KM Charges, Fuel, Driver Batta, Toll, Parking, Additional,
    Permit, Other Expenses, Night Charge, Discount, Grand Total).
  - Keeps graceful ReportLab availability detection for restricted runtimes.
"""

from __future__ import annotations

from datetime import datetime
import io
import logging
import os
from pathlib import Path
from typing import Any
from xml.sax.saxutils import escape

from app.utils.formatting import format_indian_currency, format_km_precise, sanitize_filename

logger = logging.getLogger(__name__)

try:
    from reportlab.lib import colors
    from reportlab.lib.pagesizes import A4
    from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
    from reportlab.platypus import (
        HRFlowable,
        KeepTogether,
        Paragraph,
        SimpleDocTemplate,
        Spacer,
        Table,
        TableStyle,
    )

    REPORTLAB_AVAILABLE = True
except ImportError:
    REPORTLAB_AVAILABLE = False


def resolve_logo_path() -> Path | None:
    """Locate the official Rithish Tours & Travels logo without changing folder structure."""
    candidates: list[Path] = []
    env_path = os.getenv("RTT_LOGO_PATH", "").strip()
    if env_path:
        candidates.append(Path(env_path))
    repo_root = Path(__file__).resolve().parents[3]
    candidates.append(repo_root / "frontend" / "public" / "Centered Rithish Tours Logo.png")
    for cand in candidates:
        if cand.is_file():
            return cand
    return None


def _safe_float(val: Any, default: float = 0.0) -> float:
    try:
        n = float(val)
        return n if n == n else default
    except (ValueError, TypeError):
        return default


def _fmt_rs(val: Any) -> str:
    return format_indian_currency(_safe_float(val), prefix="Rs. ")


def _fmt_inr_symbol(val: Any) -> str:
    return format_indian_currency(_safe_float(val), prefix="₹")


def _esc(val: Any) -> str:
    # Helvetica in ReportLab lacks the ₹ glyph; replace with ASCII 'Rs. ' inside PDF text safely.
    return escape(str(val if val is not None else "").replace("₹", "Rs. "))


def _method_display_name(method: str | None, fallback_label: str | None = None) -> str:
    key = str(method or "").strip().lower()
    if key in ("km_wise", "per_km", "per_km_flat"):
        return "KM-Based"
    if key in ("day_rent_fuel", "day_rent", "fixed_daily", "hybrid", "custom", "legacy_fuel"):
        return "Day-Rent"
    if fallback_label:
        low = fallback_label.lower()
        if "km-wise" in low or "km-based" in low or "per-km" in low or "per-kilometre" in low or "kilometer-based" in low:
            return "KM-Based"
        if "day-rent" in low or "fixed" in low:
            return "Day-Rent"
    return "Day-Rent"


def _extract_route_label(day: dict[str, Any]) -> str:
    stops = day.get("stops") or []
    names = [
        str(s.get("name") or s.get("display_name") or "").strip()
        for s in stops
        if isinstance(s, dict) and str(s.get("name") or s.get("display_name") or "").strip()
    ]
    if not names:
        return ""
    if day.get("includeReturn") and len(names) >= 2:
        names = [*names, names[0]]
    return " -> ".join(names)


def _extract_charges(raw: dict[str, Any] | None) -> dict[str, Any]:
    raw = raw or {}
    custom_list: list[dict[str, Any]] = []
    custom_total = 0.0
    for idx, item in enumerate(raw.get("custom_expenses") or []):
        if not isinstance(item, dict):
            continue
        amt = _safe_float(item.get("amount"))
        if amt <= 0:
            continue
        lbl = str(item.get("label") or f"Custom Expense {idx + 1}").strip()[:80] or f"Custom Expense {idx + 1}"
        custom_list.append({"label": lbl, "amount": amt})
        custom_total += amt
    return {
        "toll": _safe_float(raw.get("toll")),
        "parking": _safe_float(raw.get("parking")),
        "permit": _safe_float(raw.get("permit")),
        "additional": _safe_float(raw.get("additional")),
        "other": _safe_float(raw.get("other")),
        "other_label": str(raw.get("other_label") or "Other Expenses").strip()[:80] or "Other Expenses",
        "custom_expenses": custom_list,
        "custom_expenses_total": round(custom_total, 2),
    }


def _collect_multiday_expense_totals(days: list[dict[str, Any]], summary: dict[str, Any]) -> dict[str, Any]:
    pkg = _extract_charges(summary.get("package_additional_charges"))
    all_custom: list[dict[str, Any]] = []
    for d in days:
        dc = _extract_charges(d.get("additional_charges"))
        all_custom.extend(dc["custom_expenses"])
    all_custom.extend(pkg["custom_expenses"])
    custom_sum = round(sum(item["amount"] for item in all_custom), 2)

    rent_total = _safe_float(summary.get("rent_charge_total"))
    dist_total = _safe_float(summary.get("distance_charge_total"))
    if rent_total == 0.0 and dist_total == 0.0 and _safe_float(summary.get("base_rental")) > 0:
        for d in days:
            dm = _method_display_name(d.get("tariff_method"), d.get("method_label"))
            if dm == "KM-Based":
                dist_total += _safe_float(d.get("base_rental"))
            else:
                rent_total += _safe_float(d.get("base_rental"))

    other_labels = {
        _extract_charges(d.get("additional_charges"))["other_label"]
        for d in days
        if _extract_charges(d.get("additional_charges"))["other"] > 0
    }
    if pkg["other"] > 0:
        other_labels.add(pkg["other_label"])
    resolved_other_label = next(iter(other_labels)) if len(other_labels) == 1 else "Other Expenses"

    has_explicit = any(
        k in summary for k in ("toll_total", "parking_total", "additional_fee_total", "other_total", "permit_total", "custom_expenses_total")
    )
    if has_explicit:
        return {
            "base_rental": _safe_float(summary.get("base_rental")),
            "rent_charge_total": round(rent_total, 2),
            "distance_charge_total": round(dist_total, 2),
            "included_distance_km": _safe_float(summary.get("included_distance_km")),
            "extra_distance_km": _safe_float(summary.get("extra_distance_km")),
            "extra_km_charge": _safe_float(summary.get("extra_km_charge")),
            "fuel_charge": _safe_float(summary.get("fuel_charge")),
            "driver_bata_total": _safe_float(summary.get("driver_bata_total")),
            "toll": _safe_float(summary.get("toll_total")),
            "parking": _safe_float(summary.get("parking_total")),
            "permit": _safe_float(summary.get("permit_total")),
            "additional": _safe_float(summary.get("additional_fee_total")),
            "other": _safe_float(summary.get("other_total")),
            "other_label": resolved_other_label,
            "custom_expenses": all_custom,
            "custom_expenses_total": _safe_float(summary.get("custom_expenses_total"), custom_sum),
            "min_day_adjustment": _safe_float(summary.get("min_day_adjustment")),
            "night_charge": _safe_float(summary.get("night_charge")),
            "discount_amount": _safe_float(summary.get("discount_amount")),
            "unitemized_additional": 0.0,
        }

    toll = pkg["toll"]
    parking = pkg["parking"]
    permit = pkg["permit"]
    additional = pkg["additional"]
    other = pkg["other"]
    for d in days:
        dc = _extract_charges(d.get("additional_charges"))
        toll += dc["toll"]
        parking += dc["parking"]
        permit += dc["permit"]
        additional += dc["additional"]
        other += dc["other"]

    unitemized = 0.0
    if toll + parking + permit + additional + other + custom_sum == 0.0 and _safe_float(summary.get("additional_charges_total")) > 0:
        unitemized = _safe_float(summary.get("additional_charges_total"))

    return {
        "base_rental": _safe_float(summary.get("base_rental")),
        "rent_charge_total": round(rent_total, 2),
        "distance_charge_total": round(dist_total, 2),
        "included_distance_km": _safe_float(summary.get("included_distance_km")),
        "extra_distance_km": _safe_float(summary.get("extra_distance_km")),
        "extra_km_charge": _safe_float(summary.get("extra_km_charge")),
        "fuel_charge": _safe_float(summary.get("fuel_charge")),
        "driver_bata_total": _safe_float(summary.get("driver_bata_total")),
        "toll": toll,
        "parking": parking,
        "permit": permit,
        "additional": additional,
        "other": other,
        "other_label": resolved_other_label,
        "custom_expenses": all_custom,
        "custom_expenses_total": custom_sum,
        "min_day_adjustment": _safe_float(summary.get("min_day_adjustment")),
        "night_charge": _safe_float(summary.get("night_charge")),
        "discount_amount": _safe_float(summary.get("discount_amount")),
        "unitemized_additional": unitemized,
    }


def _build_day_card(
    day: dict[str, Any],
    idx: int,
    *,
    content_w: float,
    primary,
    accent,
    border_col,
    bg_light,
    head_bg,
    s_body,
    s_bold,
    s_small,
    s_right,
    s_right_bold,
) -> Any:
    day_num = int(day.get("day_number") or idx + 1)
    title = str(day.get("title") or f"Day {day_num}").strip()
    halt = str(day.get("overnight_halt") or "").strip()
    route_label = _extract_route_label(day)
    method_tag = _method_display_name(day.get("tariff_method"), day.get("method_label"))
    total_km = _safe_float(day.get("total_distance_km", day.get("total_coverage_km", 0)))
    seg_days = max(1, int(day.get("chargeable_days") or day.get("trip_days") or 1))
    bata_mode = str(day.get("driver_bata_mode") or "daily").lower()
    bata_days = int(day.get("bata_days") if day.get("bata_days") is not None else seg_days)
    bata_rate = _safe_float(day.get("driver_bata_per_day"))
    if bata_mode == "total":
        bata_label = "Driver Batta (Manual Total)"
    elif bata_rate > 0:
        bata_label = f"Driver Batta ({bata_days} day(s) x {_fmt_rs(bata_rate)})"
    else:
        bata_label = f"Driver Batta ({bata_days} day(s))"

    day_veh = str(day.get("vehicle_name") or "").strip()
    header_left = f"<b>Day {day_num}:</b> {_esc(title)}"
    header_right = f"<b>{_esc(method_tag)}</b>  |  {seg_days}d  |  {format_km_precise(total_km)} km"

    rows: list[list[Any]] = [
        [
            Paragraph(header_left, ParagraphStyle("DHL", parent=s_bold, fontSize=8.3, textColor=primary)),
            Paragraph(header_right, ParagraphStyle("DHR", parent=s_bold, fontSize=8.0, textColor=accent, alignment=2)),
        ]
    ]

    meta_bits = []
    if day_veh:
        meta_bits.append(f"<b>Vehicle:</b> {_esc(day_veh)}")
    if route_label:
        meta_bits.append(f"<b>Route:</b> {_esc(route_label)}")
    if halt:
        meta_bits.append(f"<b>Night Halt:</b> {_esc(halt)}")
    if meta_bits:
        rows.append([Paragraph("  |  ".join(meta_bits), s_small), Paragraph("", s_small)])

    def _add_item(label: str, amount: float, bold: bool = False) -> None:
        rows.append([
            Paragraph(label, s_bold if bold else s_body),
            Paragraph(_fmt_rs(amount), s_right_bold if bold else s_right),
        ])

    base_rental = _safe_float(day.get("base_rental"))
    fuel_charge = _safe_float(day.get("fuel_charge"))
    inc_km = _safe_float(day.get("included_distance_km"))
    inc_scope = "entire trip" if str(day.get("included_km_scope") or "per_day") == "per_trip" else "per day"
    extra_km = _safe_float(day.get("extra_distance_km"))
    extra_rate = _safe_float(day.get("extra_km_rate"))
    extra_km_charge = _safe_float(day.get("extra_km_charge"))
    driver_bata = _safe_float(day.get("driver_bata_total"))
    charges = _extract_charges(day.get("additional_charges"))
    night_amt = _safe_float(day.get("night_charge"))
    discount_amt = _safe_float(day.get("discount_amount"))
    day_total = _safe_float(day.get("final_amount"))

    if method_tag == "KM-Based":
        km_rate = _safe_float(day.get("km_rate"))
        lbl = f"Distance Charges ({format_km_precise(total_km)} km x Rs. {km_rate:.2f}/km)" if km_rate > 0 else "Distance Charges"
        _add_item(lbl, base_rental)
    else:
        rent_rate = _safe_float(day.get("day_rent_per_day"))
        lbl = f"Base Rent ({seg_days} day(s) x {_fmt_rs(rent_rate)})" if rent_rate > 0 else "Base Rent"
        _add_item(lbl, base_rental)
        if inc_km > 0:
            rows.append([
                Paragraph(f"Included KM ({inc_scope}): {format_km_precise(inc_km)} km  |  Extra KM: {format_km_precise(extra_km)} km", s_small),
                Paragraph(f"{_fmt_rs(extra_km_charge)}" if extra_km_charge > 0 else "Rs. 0.00", s_right),
            ])
        elif extra_km_charge > 0:
            elbl = f"Extra KM Charges ({format_km_precise(extra_km)} km x Rs. {extra_rate:.2f}/km)" if extra_rate > 0 else "Extra KM Charges"
            _add_item(elbl, extra_km_charge)
        fuel_rate = _safe_float(day.get("fuel_cost_per_km"))
        if fuel_charge > 0 or fuel_rate > 0:
            flbl = f"Fuel Charges ({format_km_precise(total_km)} km x Rs. {fuel_rate:.2f}/km)" if fuel_rate > 0 else "Fuel Charges"
            _add_item(flbl, fuel_charge)

    if driver_bata > 0 or bata_mode == "daily":
        _add_item(bata_label, driver_bata)
    if charges["toll"] > 0:
        _add_item("Toll Charges", charges["toll"])
    if charges["parking"] > 0:
        _add_item("Parking Charges", charges["parking"])
    if charges["permit"] > 0:
        _add_item("State Permit Charges", charges["permit"])
    if charges["additional"] > 0:
        _add_item("Additional Charges", charges["additional"])
    if charges["other"] > 0:
        _add_item(_esc(charges["other_label"]), charges["other"])
    for c_item in charges["custom_expenses"]:
        _add_item(_esc(c_item["label"]), c_item["amount"])
    if night_amt > 0:
        _add_item("Night Charge", night_amt)
    if discount_amt > 0:
        rows.append([
            Paragraph("Discount", s_body),
            Paragraph(f"-{_fmt_rs(discount_amt)}", s_right),
        ])

    rows.append([
        Paragraph(f"<b>Day {day_num} Total</b>", s_bold),
        Paragraph(f"<b>{_fmt_rs(day_total)}</b>", s_right_bold),
    ])

    has_meta_row = bool(meta_bits)
    tbl = Table(rows, colWidths=[content_w * 0.70, content_w * 0.30], repeatRows=1)
    style_cmds = [
        ("BACKGROUND", (0, 0), (-1, 0), head_bg),
        ("BACKGROUND", (0, -1), (-1, -1), bg_light),
        ("BOX", (0, 0), (-1, -1), 0.65, border_col),
        ("LINEBELOW", (0, 0), (-1, 0), 0.5, border_col),
        ("INNERGRID", (0, 1), (-1, -1), 0.35, border_col),
        ("TOPPADDING", (0, 0), (-1, -1), 2.2),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 2.2),
        ("LEFTPADDING", (0, 0), (-1, -1), 6.0),
        ("RIGHTPADDING", (0, 0), (-1, -1), 6.0),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
    ]
    if has_meta_row:
        style_cmds.extend([
            ("SPAN", (0, 1), (1, 1)),
            ("BACKGROUND", (0, 1), (1, 1), bg_light),
        ])
    tbl.setStyle(TableStyle(style_cmds))
    return KeepTogether([tbl, Spacer(1, 4.5)])


def _tour_type_display(payload: dict[str, Any], customer_safe: bool = True) -> str:
    details = payload.get("details") or {}
    is_multiday = bool(payload.get("is_multiday"))
    raw = str(payload.get("tour_type") or details.get("tour_type") or "").strip().lower()
    if raw == "local_sightseeing" or raw == "local":
        return "Local Trip" if customer_safe else "Local Sightseeing"
    if is_multiday or raw == "multi_day":
        return "Multi-Day Tour Package"
    return "One-Day Trip"


def _extract_customer_view_data(payload: dict[str, Any]) -> dict[str, Any]:
    """Extract strictly customer-safe fields (never leg KM, daily KM/costs, or formulas)."""
    details = payload.get("details") or {}
    is_multiday = bool(payload.get("is_multiday"))
    total_km = _safe_float(payload.get("total_km"))
    total_cost = _safe_float(payload.get("total_cost"))
    quotation_number = str(payload.get("quotation_number") or details.get("quotation_number") or "").strip()

    raw_start = str(details.get("starting_location") or "").strip()
    raw_final = str(details.get("final_destination") or "").strip()
    method_label = str(details.get("method_label") or "").strip()
    raw_dests = details.get("destination_summary") or []
    dests = [str(x).strip() for x in raw_dests if str(x).strip()]
    itinerary_names_only: list[dict[str, Any]] = []

    raw_itin = details.get("itinerary_names_only") or []
    if is_multiday and isinstance(raw_itin, list) and raw_itin:
        for idx, item in enumerate(raw_itin):
            if not isinstance(item, dict):
                continue
            places = [str(p).strip() for p in (item.get("places") or []) if str(p).strip()]
            itinerary_names_only.append({
                "day_number": int(item.get("day_number") or idx + 1),
                "title": str(item.get("title") or f"Day {idx + 1}").strip(),
                "overnight_halt": str(item.get("overnight_halt") or "").strip(),
                "places": places,
            })
            if not raw_start and places:
                raw_start = places[0]
            for p in places:
                if p not in dests:
                    dests.append(p)
    elif is_multiday and isinstance(details.get("days"), list):
        for idx, d in enumerate(details.get("days") or []):
            if not isinstance(d, dict):
                continue
            places = [
                str(s.get("name") or s.get("display_name") or "").strip()
                for s in (d.get("stops") or [])
                if isinstance(s, dict) and str(s.get("name") or s.get("display_name") or "").strip()
            ]
            itinerary_names_only.append({
                "day_number": int(d.get("day_number") or idx + 1),
                "title": str(d.get("title") or f"Day {idx + 1}").strip(),
                "overnight_halt": str(d.get("overnight_halt") or "").strip(),
                "places": places,
            })
            if not raw_start and places:
                raw_start = places[0]
            for p in places:
                if p not in dests:
                    dests.append(p)
    elif not dests:
        for s in (details.get("stops") or []):
            name = str(s.get("name") or s.get("display_name") or "").strip() if isinstance(s, dict) else ""
            if name and name not in dests:
                dests.append(name)
        if not raw_start and dests:
            raw_start = dests[0]

    days_count = len(itinerary_names_only) if itinerary_names_only else int((details.get("summary") or {}).get("chargeable_days") or (details.get("calculation") or {}).get("chargeable_days") or 1)
    duration_label = str(details.get("duration_label") or f"{days_count} {'Day' if days_count == 1 else 'Days'}").strip()
    if not raw_final and dests:
        raw_final = dests[-1]

    cc = details.get("customer_charges")
    if isinstance(cc, dict):
        return {
            "quotation_number": quotation_number,
            "starting_location": raw_start,
            "final_destination": raw_final,
            "method_label": method_label,
            "destination_summary": dests,
            "itinerary_names_only": itinerary_names_only,
            "duration_label": duration_label,
            "total_km": total_km,
            "total_rental": _safe_float(cc.get("total_rental")),
            "toll": _safe_float(cc.get("toll")),
            "toll_is_estimate": bool(cc.get("toll_is_estimate")),
            "parking": _safe_float(cc.get("parking")),
            "parking_is_estimate": bool(cc.get("parking_is_estimate")),
            "driver_bata": _safe_float(cc.get("driver_bata")),
            "other": _safe_float(cc.get("other")),
            "other_label": str(cc.get("other_label") or "Other Charges").strip() or "Other Charges",
            "discount": _safe_float(cc.get("discount")),
            "final_amount": _safe_float(cc.get("final_amount"), total_cost),
        }

    # Graceful fallback for legacy payloads passed with customer_safe=True
    if is_multiday:
        summary = details.get("summary") or {}
        exp = _collect_multiday_expense_totals(details.get("days") or [], summary)
        total_rental = exp["base_rental"] + exp["extra_km_charge"] + exp["fuel_charge"] + exp["min_day_adjustment"]
        other_amt = exp["permit"] + exp["additional"] + exp["other"] + exp["custom_expenses_total"] + exp["unitemized_additional"] + exp["night_charge"]
        return {
            "quotation_number": quotation_number,
            "starting_location": raw_start,
            "final_destination": raw_final,
            "method_label": method_label,
            "destination_summary": dests,
            "itinerary_names_only": itinerary_names_only,
            "duration_label": duration_label,
            "total_km": total_km,
            "total_rental": round(total_rental, 2),
            "toll": exp["toll"],
            "toll_is_estimate": False,
            "parking": exp["parking"],
            "parking_is_estimate": False,
            "driver_bata": exp["driver_bata_total"],
            "other": round(other_amt, 2),
            "other_label": exp["other_label"] if exp["other"] > 0 and other_amt == exp["other"] else "Other Charges",
            "discount": exp["discount_amount"],
            "final_amount": total_cost,
        }

    calc = details.get("calculation") or {}
    ch = _extract_charges(calc.get("additional_charges"))
    total_rental = _safe_float(calc.get("base_rental")) + _safe_float(calc.get("extra_km_charge")) + _safe_float(calc.get("fuel_charge"))
    other_amt = ch["permit"] + ch["additional"] + ch["other"] + ch["custom_expenses_total"] + _safe_float(calc.get("night_charge"))
    return {
        "quotation_number": quotation_number,
        "starting_location": raw_start,
        "final_destination": raw_final,
        "method_label": method_label,
        "destination_summary": dests,
        "itinerary_names_only": [],
        "duration_label": duration_label,
        "total_km": total_km,
        "total_rental": round(total_rental, 2),
        "toll": ch["toll"],
        "toll_is_estimate": False,
        "parking": ch["parking"],
        "parking_is_estimate": False,
        "driver_bata": _safe_float(calc.get("driver_bata_total")),
        "other": round(other_amt, 2),
        "other_label": ch["other_label"] if ch["other"] > 0 and other_amt == ch["other"] else "Other Charges",
        "discount": _safe_float(calc.get("discount_amount")),
        "final_amount": total_cost,
    }


def _build_customer_pdf_story(
    payload: dict[str, Any],
    *,
    content_w: float,
    primary,
    accent,
    border_col,
    bg_light,
    head_bg,
    s_title,
    s_sub,
    s_meta,
    s_h2,
    s_body,
    s_bold,
    s_small,
    s_right,
    s_right_bold,
) -> list[Any]:
    """Strict Customer PDF story: NO leg distances, NO daily KM/costs, NO formulas, NO capacity."""
    company = payload.get("company") or {}
    customer = payload.get("customer") or {}
    cview = _extract_customer_view_data(payload)
    trip_label = _tour_type_display(payload, customer_safe=True)
    title = str(payload.get("title") or "Tour Quotation")
    vehicle_name = str(payload.get("vehicle_name") or "Tourist Vehicle")
    generated_str = datetime.now().strftime("%d %b %Y, %I:%M %p")
    contact_parts = [
        p
        for p in [
            company.get("address"),
            f"Phone: {company.get('phone')}" if company.get("phone") else "",
            f"Email: {company.get('email')}" if company.get("email") else "",
            company.get("website"),
        ]
        if p
    ]

    story: list[Any] = [
        Paragraph(_esc(company.get("name") or "Rithish Tours & Travels").upper(), s_title),
        Paragraph(_esc(company.get("tagline") or "South India Tour Packages & Tourist Vehicle Rentals"), s_sub),
        Paragraph(_esc(" | ".join(contact_parts)), s_meta),
        HRFlowable(width="100%", thickness=1.4, color=accent, spaceBefore=4, spaceAfter=7),
    ]

    q_num_text = cview["quotation_number"] or "-"
    travel_dates = (
        f"{customer.get('pickup_date') or '-'}"
        + (f" to {customer.get('return_date')}" if customer.get("return_date") else "")
        + (f" ({customer.get('pickup_time')})" if customer.get("pickup_time") else "")
    )
    overview_rows = [
        [
            Paragraph(f"<b>Quotation #:</b> {_esc(q_num_text)}", s_body),
            Paragraph(f"<b>Generated:</b> {_esc(generated_str)}", s_body),
        ],
        [
            Paragraph(f"<b>Quotation:</b> {_esc(title)}", s_body),
            Paragraph(f"<b>Trip Type:</b> {_esc(trip_label)}", s_body),
        ],
        [
            Paragraph(f"<b>Vehicle:</b> {_esc(vehicle_name)}", s_body),
            Paragraph(f"<b>Trip Duration:</b> {_esc(cview['duration_label'])}", s_body),
        ],
        [
            Paragraph(f"<b>Customer:</b> {_esc(customer.get('name') or '-')}", s_body),
            Paragraph(f"<b>Contact:</b> {_esc(' | '.join([x for x in [customer.get('phone'), customer.get('email')] if x]) or '-')}", s_body),
        ],
        [
            Paragraph(f"<b>Travel Dates:</b> {_esc(travel_dates)}", s_body),
            Paragraph(f"<b>Passengers:</b> {_esc(customer.get('passengers') or '-')}", s_body),
        ],
        [
            Paragraph(f"<b>Starting Location:</b> {_esc(cview['starting_location'] or '-')}", s_body),
            Paragraph(f"<b>Final Destination:</b> {_esc(cview['final_destination'] or '-')}", s_body),
        ],
        [
            Paragraph(f"<b>Tariff Summary:</b> {_esc(cview['method_label'] or 'Standard')}", s_body),
            Paragraph(f"<b>Total KM Coverage:</b> {format_km_precise(cview['total_km'])} km", s_bold),
        ],
    ]
    if customer.get("pickup_address"):
        overview_rows.append(
            [Paragraph(f"<b>Pickup Address:</b> {_esc(customer.get('pickup_address'))}", s_body), Paragraph("", s_body)]
        )
    ov_tbl = Table(overview_rows, colWidths=[content_w * 0.54, content_w * 0.46])
    ov_style = [
        ("BACKGROUND", (0, 0), (-1, -1), bg_light),
        ("BOX", (0, 0), (-1, -1), 0.7, border_col),
        ("INNERGRID", (0, 0), (-1, -1), 0.35, border_col),
        ("TOPPADDING", (0, 0), (-1, -1), 3.8),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 3.8),
        ("LEFTPADDING", (0, 0), (-1, -1), 6.5),
        ("RIGHTPADDING", (0, 0), (-1, -1), 6.5),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
    ]
    if customer.get("pickup_address"):
        ov_style.append(("SPAN", (0, -1), (1, -1)))
    ov_tbl.setStyle(TableStyle(ov_style))
    story.append(ov_tbl)
    story.append(Spacer(1, 8))

    # Destination summary (names ONLY — zero distances, zero costs!)
    if cview["itinerary_names_only"]:
        story.append(Paragraph("Destination Summary", s_h2))
        itin_rows = [
            [Paragraph("<b>Day</b>", s_bold), Paragraph("<b>Places Covered</b>", s_bold)]
        ]
        for d in cview["itinerary_names_only"]:
            place_text = " -> ".join(d["places"]) if d["places"] else d["title"]
            if d["overnight_halt"]:
                place_text += f" (Night Halt: {d['overnight_halt']})"
            itin_rows.append([
                Paragraph(f"Day {d['day_number']}", s_bold),
                Paragraph(_esc(place_text), s_body),
            ])
        itin_tbl = Table(itin_rows, colWidths=[content_w * 0.16, content_w * 0.84], repeatRows=1)
        itin_tbl.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), head_bg),
            ("BOX", (0, 0), (-1, -1), 0.65, border_col),
            ("INNERGRID", (0, 0), (-1, -1), 0.35, border_col),
            ("TOPPADDING", (0, 0), (-1, -1), 3.5),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 3.5),
            ("LEFTPADDING", (0, 0), (-1, -1), 6.5),
            ("RIGHTPADDING", (0, 0), (-1, -1), 6.5),
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ]))
        story.append(itin_tbl)
        story.append(Spacer(1, 8))
    elif cview["destination_summary"]:
        story.append(Paragraph("Destination Summary", s_h2))
        d_tbl = Table([[Paragraph(_esc(", ".join(cview["destination_summary"])), s_body)]], colWidths=[content_w])
        d_tbl.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, -1), bg_light),
            ("BOX", (0, 0), (-1, -1), 0.55, border_col),
            ("TOPPADDING", (0, 0), (-1, -1), 5),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
            ("LEFTPADDING", (0, 0), (-1, -1), 7),
            ("RIGHTPADDING", (0, 0), (-1, -1), 7),
        ]))
        story.append(d_tbl)
        story.append(Spacer(1, 8))

    # Strict Customer Price Summary (NO formulas, NO rate-per-km, NO included/extra KM math!)
    toll_label = "Toll Charges (Estimated)" if cview["toll_is_estimate"] and cview["toll"] > 0 else "Toll Charges"
    parking_label = "Parking Charges (Estimated)" if cview["parking_is_estimate"] and cview["parking"] > 0 else "Parking Charges"
    sum_rows: list[list[Any]] = [
        [Paragraph("<b>Quotation Summary</b>", s_bold), Paragraph("<b>Amount / Coverage</b>", s_right_bold)],
        [Paragraph("Total Trip Distance", s_body), Paragraph(f"<b>{format_km_precise(cview['total_km'])} km</b>", s_right_bold)],
        [Paragraph("Applicable Base Trip Amount", s_body), Paragraph(_fmt_rs(cview["total_rental"]), s_right)],
        [Paragraph("Driver Batta", s_body), Paragraph(_fmt_rs(cview["driver_bata"]), s_right)],
        [Paragraph(toll_label, s_body), Paragraph(_fmt_rs(cview["toll"]), s_right)],
        [Paragraph(parking_label, s_body), Paragraph(_fmt_rs(cview["parking"]), s_right)],
    ]
    if cview["other"] > 0:
        sum_rows.append([Paragraph(_esc(cview["other_label"]), s_body), Paragraph(_fmt_rs(cview["other"]), s_right)])
    if cview["discount"] > 0:
        sum_rows.append([Paragraph("Discount", s_body), Paragraph(f"-{_fmt_rs(cview['discount'])}", s_right)])
    sum_rows.append([Paragraph("<b>Final Grand Total</b>", s_bold), Paragraph(f"<b>{_fmt_rs(cview['final_amount'])}</b>", s_right_bold)])

    sum_tbl = Table(sum_rows, colWidths=[content_w * 0.66, content_w * 0.34], repeatRows=1)
    sum_tbl.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), head_bg),
        ("BACKGROUND", (0, -1), (-1, -1), bg_light),
        ("BOX", (0, 0), (-1, -1), 0.7, border_col),
        ("INNERGRID", (0, 0), (-1, -1), 0.35, border_col),
        ("TOPPADDING", (0, 0), (-1, -1), 4.6),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4.6),
        ("LEFTPADDING", (0, 0), (-1, -1), 8.0),
        ("RIGHTPADDING", (0, 0), (-1, -1), 8.0),
    ]))

    banner = Table(
        [[
            Paragraph("<b>GRAND TOTAL QUOTATION</b>", ParagraphStyle("CGTL", parent=s_bold, fontSize=10.5, textColor=colors.white)),
            Paragraph(f"<b>{_fmt_rs(cview['final_amount'])}</b>", ParagraphStyle("CGTR", parent=s_bold, fontSize=13.0, textColor=colors.HexColor("#fde68a"), alignment=2)),
        ]],
        colWidths=[content_w * 0.64, content_w * 0.36],
    )
    banner.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), primary),
        ("TOPPADDING", (0, 0), (-1, -1), 8.0),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 8.0),
        ("LEFTPADDING", (0, 0), (-1, -1), 11.0),
        ("RIGHTPADDING", (0, 0), (-1, -1), 11.0),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
    ]))

    closing: list[Any] = [Paragraph("Price Summary", s_h2), sum_tbl, Spacer(1, 8), banner]
    if customer.get("notes"):
        closing.append(Spacer(1, 6))
        closing.append(Paragraph(f"<b>Trip Notes:</b> {_esc(customer.get('notes'))}", s_body))
    terms = company.get("terms") or (
        "Toll charges, parking fees, inter-state permit taxes, and GST are extra at actuals unless explicitly stated."
    )
    closing.append(Spacer(1, 6))
    closing.append(Paragraph(f"<b>Terms & Conditions:</b> {_esc(terms)}", s_small))
    if contact_parts:
        closing.append(Spacer(1, 3))
        closing.append(Paragraph(f"<b>Contact:</b> {_esc(' | '.join(contact_parts))}", s_small))

    story.append(KeepTogether(closing))
    return story


def generate_quotation_pdf(payload: dict[str, Any]) -> bytes:
    if not REPORTLAB_AVAILABLE:
        raise RuntimeError(
            "Server-side ReportLab PDF generation is not installed in this runtime. "
            "Use the client-side PDF generator instead."
        )

    logo_path = resolve_logo_path()
    if logo_path is None:
        logger.warning("Official logo asset not found; PDF will render text header only.")

    buffer = io.BytesIO()
    page_w, page_h = A4
    left_m = 28.0
    right_m = 28.0
    content_w = page_w - left_m - right_m  # 539.28 pt

    # Tight topMargin: the logo PNG has ~34% pure white top padding, so placing the
    # square slightly above page_h centers the visible ink cleanly right inside the top band.
    doc = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        rightMargin=right_m,
        leftMargin=left_m,
        topMargin=52.0 if logo_path else 28.0,
        bottomMargin=28.0,
    )

    styles = getSampleStyleSheet()
    primary = colors.HexColor("#0f2942")
    accent = colors.HexColor("#b45309")
    slate_muted = colors.HexColor("#64748b")
    border_col = colors.HexColor("#cbd5e1")
    bg_light = colors.HexColor("#f8fafc")
    head_bg = colors.HexColor("#e2e8f0")

    s_title = ParagraphStyle(
        "Title", parent=styles["Normal"], fontName="Helvetica-Bold", fontSize=15.5, leading=18.5,
        textColor=primary, alignment=1, wordWrap="LTR",
    )
    s_sub = ParagraphStyle(
        "Sub", parent=styles["Normal"], fontName="Helvetica-Bold", fontSize=8.8, leading=11.5,
        textColor=accent, alignment=1,
    )
    s_meta = ParagraphStyle(
        "Meta", parent=styles["Normal"], fontName="Helvetica", fontSize=7.7, leading=10.2,
        textColor=slate_muted, alignment=1,
    )
    s_h2 = ParagraphStyle(
        "H2", parent=styles["Normal"], fontName="Helvetica-Bold", fontSize=10.0, leading=12.8,
        textColor=primary, spaceBefore=2, spaceAfter=3.5, keepWithNext=True,
    )
    s_body = ParagraphStyle(
        "Body", parent=styles["Normal"], fontName="Helvetica", fontSize=7.9, leading=10.6,
        textColor=colors.HexColor("#1e293b"), splitLongWords=1,
    )
    s_bold = ParagraphStyle(
        "Bold", parent=styles["Normal"], fontName="Helvetica-Bold", fontSize=7.9, leading=10.6,
        textColor=primary, splitLongWords=1,
    )
    s_right = ParagraphStyle("Right", parent=s_body, alignment=2)
    s_right_bold = ParagraphStyle("RightBold", parent=s_bold, alignment=2)
    s_small = ParagraphStyle(
        "Small", parent=styles["Normal"], fontName="Helvetica", fontSize=7.2, leading=9.5,
        textColor=slate_muted, splitLongWords=1,
    )

    company = payload.get("company") or {}
    company_label = str(company.get("name") or "Rithish Tours & Travels")

    # Default to STRICT Customer-Safe PDF unless explicitly opted into admin mode (`customer_safe=False`)
    if payload.get("customer_safe", True) is not False:
        story = _build_customer_pdf_story(
            payload,
            content_w=content_w,
            primary=primary,
            accent=accent,
            border_col=border_col,
            bg_light=bg_light,
            head_bg=head_bg,
            s_title=s_title,
            s_sub=s_sub,
            s_meta=s_meta,
            s_h2=s_h2,
            s_body=s_body,
            s_bold=s_bold,
            s_small=s_small,
            s_right=s_right,
            s_right_bold=s_right_bold,
        )
        def _draw_cust_first(canvas, _doc) -> None:
            if logo_path is None:
                return
            canvas.saveState()
            try:
                box = 122.0
                canvas.drawImage(str(logo_path), (page_w - box) / 2.0, page_h - 88.0, width=box, height=box, preserveAspectRatio=True, anchor="c", mask="auto")
            except Exception as exc:
                logger.warning("Failed to draw first-page logo: %s", exc)
            canvas.restoreState()

        def _draw_cust_later(canvas, _doc) -> None:
            canvas.saveState()
            if logo_path is not None:
                try:
                    box = 60.0
                    canvas.drawImage(str(logo_path), (page_w - box) / 2.0, page_h - 46.0, width=box, height=box, preserveAspectRatio=True, anchor="c", mask="auto")
                except Exception as exc:
                    logger.warning("Failed to draw repeating header logo: %s", exc)
            canvas.setFont("Helvetica-Bold", 7.5)
            canvas.setFillColor(primary)
            canvas.drawString(left_m, page_h - 27.0, company_label.upper())
            canvas.setFont("Helvetica", 7.5)
            canvas.setFillColor(slate_muted)
            canvas.drawRightString(page_w - right_m, page_h - 27.0, f"Page {canvas.getPageNumber()}")
            canvas.setStrokeColor(border_col)
            canvas.setLineWidth(0.6)
            canvas.line(left_m, page_h - 41.0, page_w - right_m, page_h - 41.0)
            canvas.restoreState()

        doc.build(story, onFirstPage=_draw_cust_first, onLaterPages=_draw_cust_later)
        buffer.seek(0)
        return buffer.getvalue()

    customer = payload.get("customer") or {}
    details = payload.get("details") or {}
    is_multiday = bool(payload.get("is_multiday"))
    tour_type_raw = str(payload.get("tour_type") or details.get("tour_type") or "").strip().lower()
    if tour_type_raw == "local_sightseeing":
        tour_type_label = "Local Sightseeing"
    elif is_multiday or tour_type_raw == "multi_day":
        tour_type_label = "Multi-Day Tour Package"
    else:
        tour_type_label = "One-Day Trip"
    title = str(payload.get("title") or "Tour Quotation")
    vehicle_name = str(payload.get("vehicle_name") or "Tourist Vehicle")
    vehicle_type = str(payload.get("vehicle_type") or "")
    total_km = _safe_float(payload.get("total_km"))
    total_cost = _safe_float(payload.get("total_cost"))

    story: list[Any] = []

    # 1. Compact Header (logo ink ends cleanly ~y=page_h-48, title starts at page_h-52)
    story.append(Paragraph(_esc(company.get("name") or "Rithish Tours & Travels").upper(), s_title))
    story.append(Paragraph(_esc(company.get("tagline") or "Official Vehicle Distance & Tour Tariff Quotation"), s_sub))
    contact_parts = [
        p
        for p in [
            company.get("address"),
            f"Phone: {company.get('phone')}" if company.get("phone") else "",
            f"Email: {company.get('email')}" if company.get("email") else "",
            company.get("website"),
        ]
        if p
    ]
    story.append(Paragraph(_esc(" | ".join(contact_parts)), s_meta))
    story.append(HRFlowable(width="100%", thickness=1.4, color=accent, spaceBefore=4, spaceAfter=6))

    # 2. Customer, Trip & Vehicle Overview (NO seating capacity rendered!)
    veh_label = f"{vehicle_name} ({vehicle_type})" if vehicle_type else vehicle_name

    generated_str = datetime.now().strftime("%d %b %Y, %I:%M %p")
    overview_rows = [
        [
            Paragraph(f"<b>Quotation:</b> {_esc(title)}", s_body),
            Paragraph(f"<b>Generated:</b> {_esc(generated_str)}", s_body),
        ],
        [
            Paragraph(f"<b>Tour Type:</b> {_esc(tour_type_label)}", s_body),
            Paragraph(f"<b>Vehicle:</b> {_esc(veh_label)}", s_body),
        ],
        [
            Paragraph(f"<b>Customer:</b> {_esc(customer.get('name') or '-')}", s_body),
            Paragraph(f"<b>Contact:</b> {_esc(' | '.join([x for x in [customer.get('phone'), customer.get('email')] if x]) or '-')}", s_body),
        ],
        [
            Paragraph(
                f"<b>Travel Dates:</b> {_esc(customer.get('pickup_date') or '-')}"
                + (f" to {_esc(customer.get('return_date'))}" if customer.get("return_date") else "")
                + (f" ({_esc(customer.get('pickup_time'))})" if customer.get("pickup_time") else ""),
                s_body,
            ),
            Paragraph(
                f"<b>Passengers:</b> {_esc(customer.get('passengers') or '-')}  |  "
                f"<b>Total Distance:</b> {format_km_precise(total_km)} km",
                s_body,
            ),
        ],
    ]
    if customer.get("pickup_address"):
        overview_rows.append(
            [Paragraph(f"<b>Pickup Point:</b> {_esc(customer.get('pickup_address'))}", s_body), Paragraph("", s_body)]
        )
    overview_tbl = Table(overview_rows, colWidths=[content_w * 0.54, content_w * 0.46])
    ov_style = [
        ("BACKGROUND", (0, 0), (-1, -1), bg_light),
        ("BOX", (0, 0), (-1, -1), 0.7, border_col),
        ("INNERGRID", (0, 0), (-1, -1), 0.35, border_col),
        ("TOPPADDING", (0, 0), (-1, -1), 3.6),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 3.6),
        ("LEFTPADDING", (0, 0), (-1, -1), 6.0),
        ("RIGHTPADDING", (0, 0), (-1, -1), 6.0),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
    ]
    if customer.get("pickup_address"):
        ov_style.append(("SPAN", (0, -1), (1, -1)))
    overview_tbl.setStyle(TableStyle(ov_style))
    story.append(overview_tbl)
    story.append(Spacer(1, 7))

    # 3. Itinerary & Tariff Breakdown
    if not is_multiday:
        calc = details.get("calculation") or {}
        route_label = _extract_route_label({"stops": details.get("stops") or [], "includeReturn": details.get("includeReturn")})
        if route_label:
            story.append(Paragraph("Itinerary Route", s_h2))
            r_tbl = Table([[Paragraph(_esc(route_label), s_body)]], colWidths=[content_w])
            r_tbl.setStyle(TableStyle([
                ("BACKGROUND", (0, 0), (-1, -1), bg_light),
                ("BOX", (0, 0), (-1, -1), 0.5, border_col),
                ("TOPPADDING", (0, 0), (-1, -1), 4),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
                ("LEFTPADDING", (0, 0), (-1, -1), 7),
                ("RIGHTPADDING", (0, 0), (-1, -1), 7),
            ]))
            story.append(r_tbl)
            story.append(Spacer(1, 6))

        story.append(Paragraph("Tariff & Complete Expense Breakdown", s_h2))
        method_tag = _method_display_name(calc.get("tariff_method"), calc.get("method_label"))
        charges = _extract_charges(calc.get("additional_charges"))
        bata_mode = str(calc.get("driver_bata_mode") or "daily").lower()
        c_days = int(calc.get("chargeable_days") or 1)
        b_days = int(calc.get("bata_days") if calc.get("bata_days") is not None else c_days)
        b_rate = _safe_float(calc.get("driver_bata_per_day"))
        inc_km = _safe_float(calc.get("included_distance_km"))
        inc_scope = "entire trip" if str(calc.get("included_km_scope") or "per_day") == "per_trip" else "per day"
        extra_km = _safe_float(calc.get("extra_distance_km"))
        extra_rate = _safe_float(calc.get("extra_km_rate"))
        km_val = _safe_float(calc.get("total_distance_km", total_km))

        t_rows: list[list[Any]] = [
            [Paragraph("<b>Component</b>", s_bold), Paragraph("<b>Amount (INR)</b>", s_right_bold)],
            [Paragraph("Calculation Method", s_body), Paragraph(_esc(method_tag), s_right)],
            [Paragraph("Number of Days", s_body), Paragraph(f"{c_days} day(s)", s_right)],
            [Paragraph("Total Distance", s_body), Paragraph(f"{format_km_precise(km_val)} km", s_right_bold)],
        ]
        if method_tag == "KM-Based":
            km_rate = _safe_float(calc.get("km_rate"))
            lbl = f"Distance Charges ({format_km_precise(km_val)} km x Rs. {km_rate:.2f}/km)" if km_rate > 0 else "Distance Charges"
            t_rows.append([Paragraph(lbl, s_body), Paragraph(_fmt_rs(calc.get("base_rental")), s_right)])
        else:
            rent_rate = _safe_float(calc.get("day_rent_per_day"))
            lbl = f"Base Rent ({c_days} day(s) x {_fmt_rs(rent_rate)})" if rent_rate > 0 else "Base Rent"
            t_rows.append([Paragraph(lbl, s_body), Paragraph(_fmt_rs(calc.get("base_rental")), s_right)])
            if inc_km > 0:
                t_rows.append([Paragraph(f"Included KM ({inc_scope})", s_body), Paragraph(f"{format_km_precise(inc_km)} km", s_right)])
                t_rows.append([Paragraph("Extra KM", s_body), Paragraph(f"{format_km_precise(extra_km)} km", s_right)])
            if _safe_float(calc.get("extra_km_charge")) > 0 or inc_km > 0:
                elbl = f"Extra KM Charges ({format_km_precise(extra_km)} km x Rs. {extra_rate:.2f}/km)" if extra_km > 0 and extra_rate > 0 else "Extra KM Charges"
                t_rows.append([Paragraph(elbl, s_body), Paragraph(_fmt_rs(calc.get("extra_km_charge")), s_right)])
            fuel_rate = _safe_float(calc.get("fuel_cost_per_km"))
            if _safe_float(calc.get("fuel_charge")) > 0 or fuel_rate > 0:
                flbl = f"Fuel Charges ({format_km_precise(km_val)} km x Rs. {fuel_rate:.2f}/km)" if fuel_rate > 0 else "Fuel Charges"
                t_rows.append([Paragraph(flbl, s_body), Paragraph(_fmt_rs(calc.get("fuel_charge")), s_right)])

        bata_lbl = (
            "Driver Batta (Manual Total)"
            if bata_mode == "total"
            else (f"Driver Batta ({b_days} day(s) x {_fmt_rs(b_rate)})" if b_rate > 0 else f"Driver Batta ({b_days} day(s))")
        )
        t_rows.append([
            Paragraph(bata_lbl, s_body),
            Paragraph(_fmt_rs(calc.get("driver_bata_total")), s_right),
        ])
        has_any_charge = (
            charges["toll"] > 0
            or charges["parking"] > 0
            or charges["additional"] > 0
            or charges["other"] > 0
            or charges["permit"] > 0
            or len(charges["custom_expenses"]) > 0
        )
        if has_any_charge:
            if charges["toll"] > 0:
                t_rows.append([Paragraph("Toll Charges", s_body), Paragraph(_fmt_rs(charges["toll"]), s_right)])
            if charges["parking"] > 0:
                t_rows.append([Paragraph("Parking Charges", s_body), Paragraph(_fmt_rs(charges["parking"]), s_right)])
            if charges["permit"] > 0:
                t_rows.append([Paragraph("State Permit Charges", s_body), Paragraph(_fmt_rs(charges["permit"]), s_right)])
            if charges["additional"] > 0:
                t_rows.append([Paragraph("Additional Charges", s_body), Paragraph(_fmt_rs(charges["additional"]), s_right)])
            if charges["other"] > 0:
                t_rows.append([Paragraph(_esc(charges["other_label"]), s_body), Paragraph(_fmt_rs(charges["other"]), s_right)])
            for c_item in charges["custom_expenses"]:
                t_rows.append([Paragraph(_esc(c_item["label"]), s_body), Paragraph(_fmt_rs(c_item["amount"]), s_right)])
        elif _safe_float(calc.get("additional_charges_total")) > 0:
            t_rows.append([Paragraph("Additional Expenses", s_body), Paragraph(_fmt_rs(calc.get("additional_charges_total")), s_right)])
        else:
            t_rows.append([Paragraph("Toll / Parking / Additional / Other", s_body), Paragraph(_fmt_rs(0), s_right)])

        if _safe_float(calc.get("night_charge")) > 0:
            t_rows.append([Paragraph("Night Charge", s_body), Paragraph(_fmt_rs(calc.get("night_charge")), s_right)])
        if _safe_float(calc.get("discount_amount")) > 0:
            t_rows.append([Paragraph("Discount", s_body), Paragraph(f"-{_fmt_rs(calc.get('discount_amount'))}", s_right)])

        t_rows.append([Paragraph("<b>Overall Trip Total</b>", s_bold), Paragraph(f"<b>{_fmt_rs(total_cost)}</b>", s_right_bold)])

        t_tbl = Table(t_rows, colWidths=[content_w * 0.68, content_w * 0.32], repeatRows=1)
        t_tbl.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), head_bg),
            ("BACKGROUND", (0, -1), (-1, -1), bg_light),
            ("BOX", (0, 0), (-1, -1), 0.65, border_col),
            ("INNERGRID", (0, 0), (-1, -1), 0.35, border_col),
            ("TOPPADDING", (0, 0), (-1, -1), 4.0),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 4.0),
            ("LEFTPADDING", (0, 0), (-1, -1), 7.0),
            ("RIGHTPADDING", (0, 0), (-1, -1), 7.0),
        ]))
        story.append(t_tbl)
    else:
        summary = details.get("summary") or {}
        days = details.get("days") or []
        days_count = int(summary.get("days_count") or len(days) or 1)
        chargeable_days = int(summary.get("chargeable_days") or days_count)

        # Day-wise itinerary & tariff calculation cards (each wrapped in KeepTogether!)
        if days:
            story.append(Paragraph(f"Day-Wise Itinerary & Tariff Calculation ({days_count} Days)", s_h2))
            for idx, day in enumerate(days):
                story.append(
                    _build_day_card(
                        day,
                        idx,
                        content_w=content_w,
                        primary=primary,
                        accent=accent,
                        border_col=border_col,
                        bg_light=bg_light,
                        head_bg=head_bg,
                        s_body=s_body,
                        s_bold=s_bold,
                        s_small=s_small,
                        s_right=s_right,
                        s_right_bold=s_right_bold,
                    )
                )

        # Complete Combined Expense Summary Table
        exp = _collect_multiday_expense_totals(days, summary)
        sum_rows: list[list[Any]] = [
            [Paragraph("<b>Combined Expense Component</b>", s_bold), Paragraph("<b>Amount (INR)</b>", s_right_bold)],
            [Paragraph("Trip Duration", s_body), Paragraph(f"{days_count} segment(s) ({chargeable_days} chargeable day(s))", s_right)],
            [Paragraph("Total Distance", s_body), Paragraph(f"{format_km_precise(summary.get('total_coverage_km', summary.get('total_distance_km', total_km)))} km", s_right_bold)],
        ]
        if exp["included_distance_km"] > 0 or exp["extra_distance_km"] > 0:
            sum_rows.append([
                Paragraph(f"Included KM: {format_km_precise(exp['included_distance_km'])} km  |  Extra KM", s_small),
                Paragraph(f"{format_km_precise(exp['extra_distance_km'])} km", s_right),
            ])
        if exp["rent_charge_total"] > 0 and exp["distance_charge_total"] > 0:
            sum_rows.append([Paragraph("Base Rental Charges", s_body), Paragraph(_fmt_rs(exp["rent_charge_total"]), s_right)])
            sum_rows.append([Paragraph("Distance Charges (KM-Based)", s_body), Paragraph(_fmt_rs(exp["distance_charge_total"]), s_right)])
        elif exp["distance_charge_total"] > 0:
            sum_rows.append([Paragraph("Distance Charges (KM-Based)", s_body), Paragraph(_fmt_rs(exp["distance_charge_total"]), s_right)])
        else:
            sum_rows.append([Paragraph("Base Rental Charges", s_body), Paragraph(_fmt_rs(exp["base_rental"]), s_right)])
        if exp["extra_km_charge"] > 0:
            sum_rows.append([Paragraph("Extra KM Charges", s_body), Paragraph(_fmt_rs(exp["extra_km_charge"]), s_right)])
        if exp["fuel_charge"] > 0:
            sum_rows.append([Paragraph("Fuel Charges", s_body), Paragraph(_fmt_rs(exp["fuel_charge"]), s_right)])
        sum_rows.append([Paragraph("Driver Batta Total", s_body), Paragraph(_fmt_rs(exp["driver_bata_total"]), s_right)])
        sum_rows.append([Paragraph("Toll Charges", s_body), Paragraph(_fmt_rs(exp["toll"]), s_right)])
        sum_rows.append([Paragraph("Parking Charges", s_body), Paragraph(_fmt_rs(exp["parking"]), s_right)])
        if exp["permit"] > 0:
            sum_rows.append([Paragraph("State Permit Charges", s_body), Paragraph(_fmt_rs(exp["permit"]), s_right)])
        sum_rows.append([Paragraph("Additional Expenses", s_body), Paragraph(_fmt_rs(exp["additional"]), s_right)])
        sum_rows.append([Paragraph(_esc(exp["other_label"]), s_body), Paragraph(_fmt_rs(exp["other"]), s_right)])
        if exp["custom_expenses_total"] > 0:
            if len(exp["custom_expenses"]) == 1:
                sum_rows.append([Paragraph(_esc(exp["custom_expenses"][0]["label"]), s_body), Paragraph(_fmt_rs(exp["custom_expenses_total"]), s_right)])
            else:
                sum_rows.append([Paragraph(f"Custom Expenses ({len(exp['custom_expenses'])} items)", s_body), Paragraph(_fmt_rs(exp["custom_expenses_total"]), s_right)])
        if exp["unitemized_additional"] > 0:
            sum_rows.append([Paragraph("Other Applicable Charges", s_body), Paragraph(_fmt_rs(exp["unitemized_additional"]), s_right)])
        if exp["min_day_adjustment"] > 0:
            adj_label = "Minimum Billing Day Adjustment"
            if summary.get("min_day_adjustment_detail"):
                adj_label += f" ({_esc(summary['min_day_adjustment_detail'])})"
            sum_rows.append([Paragraph(adj_label, s_body), Paragraph(_fmt_rs(exp["min_day_adjustment"]), s_right)])
        if exp["night_charge"] > 0:
            sum_rows.append([Paragraph("Night Charges", s_body), Paragraph(_fmt_rs(exp["night_charge"]), s_right)])
        if exp["discount_amount"] > 0:
            sum_rows.append([Paragraph("Discount", s_body), Paragraph(f"-{_fmt_rs(exp['discount_amount'])}", s_right)])
        sum_rows.append([Paragraph("<b>Overall Trip Total</b>", s_bold), Paragraph(f"<b>{_fmt_rs(total_cost)}</b>", s_right_bold)])

    summary_flowables: list[Any] = []
    if is_multiday:
        s_tbl = Table(sum_rows, colWidths=[content_w * 0.68, content_w * 0.32], repeatRows=1)
        s_tbl.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), head_bg),
            ("BACKGROUND", (0, -1), (-1, -1), bg_light),
            ("BOX", (0, 0), (-1, -1), 0.65, border_col),
            ("INNERGRID", (0, 0), (-1, -1), 0.35, border_col),
            ("TOPPADDING", (0, 0), (-1, -1), 2.8),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 2.8),
            ("LEFTPADDING", (0, 0), (-1, -1), 7.0),
            ("RIGHTPADDING", (0, 0), (-1, -1), 7.0),
        ]))
        summary_flowables = [Paragraph("Complete Expense Breakdown Summary", s_h2), s_tbl]

    # 4. Grand Total Banner + Notes + Terms (kept together with Summary so banner NEVER orphans!)
    banner = Table(
        [[
            Paragraph("<b>GRAND TOTAL QUOTATION</b>", ParagraphStyle("GTL", parent=s_bold, fontSize=10.5, textColor=colors.white)),
            Paragraph(f"<b>{_fmt_rs(total_cost)}</b>", ParagraphStyle("GTR", parent=s_bold, fontSize=13.0, textColor=colors.HexColor("#fde68a"), alignment=2)),
        ]],
        colWidths=[content_w * 0.64, content_w * 0.36],
    )
    banner.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), primary),
        ("TOPPADDING", (0, 0), (-1, -1), 7.5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 7.5),
        ("LEFTPADDING", (0, 0), (-1, -1), 11.0),
        ("RIGHTPADDING", (0, 0), (-1, -1), 11.0),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
    ]))

    closing: list[Any] = [Spacer(1, 7), banner]
    if customer.get("notes"):
        closing.append(Spacer(1, 5))
        closing.append(Paragraph(f"<b>Trip Notes:</b> {_esc(customer.get('notes'))}", s_body))
    terms = company.get("terms") or (
        "Toll charges, parking fees, inter-state permit taxes, and GST are extra at actuals unless explicitly stated."
    )
    closing.append(Spacer(1, 5))
    closing.append(Paragraph(f"<b>Terms & Conditions:</b> {_esc(terms)}", s_small))
    if contact_parts:
        closing.append(Spacer(1, 2.5))
        closing.append(Paragraph(f"<b>Contact:</b> {_esc(' | '.join(contact_parts))}", s_small))

    if len(str(customer.get("notes") or "")) > 900:
        story.extend(summary_flowables)
        story.extend(closing)
    else:
        story.append(KeepTogether([*summary_flowables, *closing]))

    company_label = str(company.get("name") or "Rithish Tours & Travels")

    def _draw_first_page(canvas, _doc) -> None:
        if logo_path is None:
            return
        canvas.saveState()
        try:
            # Square PNG has ~34.3% blank white top padding & ~36.4% blank white bottom padding.
            # Drawing at y=page_h-88 with box=122 places the visible ink cleanly from y=page_h-8 to page_h-44
            # with zero aspect distortion and zero blank vertical void!
            box = 122.0
            canvas.drawImage(
                str(logo_path),
                (page_w - box) / 2.0,
                page_h - 88.0,
                width=box,
                height=box,
                preserveAspectRatio=True,
                anchor="c",
                mask="auto",
            )
        except Exception as exc:
            logger.warning("Failed to draw first-page logo: %s", exc)
        canvas.restoreState()

    def _draw_later_pages(canvas, _doc) -> None:
        canvas.saveState()
        if logo_path is not None:
            try:
                box = 60.0
                canvas.drawImage(
                    str(logo_path),
                    (page_w - box) / 2.0,
                    page_h - 46.0,
                    width=box,
                    height=box,
                    preserveAspectRatio=True,
                    anchor="c",
                    mask="auto",
                )
            except Exception as exc:
                logger.warning("Failed to draw repeating header logo: %s", exc)
        canvas.setFont("Helvetica-Bold", 7.5)
        canvas.setFillColor(primary)
        canvas.drawString(left_m, page_h - 27.0, company_label.upper())
        canvas.setFont("Helvetica", 7.5)
        canvas.setFillColor(slate_muted)
        canvas.drawRightString(page_w - right_m, page_h - 27.0, f"Page {canvas.getPageNumber()}")
        canvas.setStrokeColor(border_col)
        canvas.setLineWidth(0.6)
        canvas.line(left_m, page_h - 41.0, page_w - right_m, page_h - 41.0)
        canvas.restoreState()

    doc.build(story, onFirstPage=_draw_first_page, onLaterPages=_draw_later_pages)
    buffer.seek(0)
    return buffer.getvalue()


def format_whatsapp_quotation(payload: dict[str, Any]) -> str:
    """Unified WhatsApp quotation text matching frontend buildLocalWhatsAppText identically."""
    company = payload.get("company") or {}
    customer = payload.get("customer") or {}
    details = payload.get("details") or {}
    title = str(payload.get("title") or "Tour Quotation")
    vehicle_name = str(payload.get("vehicle_name") or "Tourist Vehicle")

    # Strict Customer-Safe WhatsApp message by default (`customer_safe=True`)
    if payload.get("customer_safe", True) is not False:
        cview = _extract_customer_view_data(payload)
        trip_label = _tour_type_display(payload, customer_safe=True)
        lines = [
            f"*{str(company.get('name') or 'RITHISH TOURS & TRAVELS').upper()}*",
            f"_{company.get('tagline') or 'South India Tour Packages & Tourist Vehicle Rentals'}_",
        ]
        if company.get("website"):
            lines.append(f"Website: {company['website']}")
        if company.get("phone"):
            lines.append(f"Phone: {company['phone']}")
        lines.append("------------------------")
        if cview["quotation_number"]:
            lines.append(f"*Quotation #:* {cview['quotation_number']}")
        lines.extend([
            f"*Trip Type:* {trip_label}",
            f"*Trip:* {title}",
            f"*Vehicle:* {vehicle_name}",
            f"*Duration:* {cview['duration_label']}",
        ])
        if cview["starting_location"]:
            lines.append(f"*Starting Location:* {cview['starting_location']}")
        if cview["destination_summary"]:
            lines.append(f"*Destinations:* {', '.join(cview['destination_summary'])}")
        lines.append(f"*Total KM Coverage:* {format_km_precise(cview['total_km'])} km")
        if customer.get("name"):
            lines.append(f"*Customer:* {customer['name']}")
        if customer.get("phone"):
            lines.append(f"*Phone:* {customer['phone']}")
        if customer.get("pickup_date"):
            date_line = customer["pickup_date"]
            if customer.get("return_date"):
                date_line += f" to {customer['return_date']}"
            if customer.get("pickup_time"):
                date_line += f" ({customer['pickup_time']})"
            lines.append(f"*Travel Date:* {date_line}")
        if customer.get("passengers"):
            lines.append(f"*Passengers:* {customer['passengers']}")

        toll_lbl = "Toll Charges (Est.)" if cview["toll_is_estimate"] else "Toll Charges"
        park_lbl = "Parking Charges (Est.)" if cview["parking_is_estimate"] else "Parking Charges"
        lines.extend([
            "------------------------",
            f"- Total Rental: {_fmt_inr_symbol(cview['total_rental'])}",
            f"- {toll_lbl}: {_fmt_inr_symbol(cview['toll'])}",
            f"- {park_lbl}: {_fmt_inr_symbol(cview['parking'])}",
            f"- Driver Batta: {_fmt_inr_symbol(cview['driver_bata'])}",
        ])
        if cview["other"] > 0:
            lines.append(f"- {cview['other_label']}: {_fmt_inr_symbol(cview['other'])}")
        if cview["discount"] > 0:
            lines.append(f"- Discount: -{_fmt_inr_symbol(cview['discount'])}")
        lines.extend([
            "------------------------",
            f"*FINAL TRIP AMOUNT: {_fmt_inr_symbol(cview['final_amount'])}*",
            "------------------------",
        ])
        if customer.get("notes"):
            lines.append(f"Note: {customer['notes']}")
        lines.append(f"_{company.get('terms') or 'Toll, parking, inter-state permit & GST extra at actuals.'}_")
        lines.append(f"Thank you for choosing {company.get('name') or 'Rithish Tours & Travels'}!")
        return "\n".join(lines)

    is_multiday = bool(payload.get("is_multiday"))
    tour_type_raw = str(payload.get("tour_type") or details.get("tour_type") or "").strip().lower()
    if tour_type_raw == "local_sightseeing":
        tour_type_label = "Local Sightseeing"
    elif is_multiday or tour_type_raw == "multi_day":
        tour_type_label = "Multi-Day Tour Package"
    else:
        tour_type_label = "One-Day Trip"
    total_km = _safe_float(payload.get("total_km"))
    total_cost = _safe_float(payload.get("total_cost"))

    lines = [
        f"*{str(company.get('name') or 'RITHISH TOURS & TRAVELS').upper()}*",
        f"_{company.get('tagline') or 'Official Vehicle Rental & Tour Quotation'}_",
    ]
    if company.get("website"):
        lines.append(f"Website: {company['website']}")
    if company.get("phone"):
        lines.append(f"Phone: {company['phone']}")

    lines.extend([
        "------------------------",
        f"*Trip Type:* {tour_type_label}",
        f"*Trip:* {title}",
        f"*Vehicle:* {vehicle_name}",
        f"*Total Distance:* {format_km_precise(total_km)} km",
    ])
    if customer.get("name"):
        lines.append(f"*Customer:* {customer['name']}")
    if customer.get("phone"):
        lines.append(f"*Phone:* {customer['phone']}")
    if customer.get("pickup_date"):
        date_line = customer["pickup_date"]
        if customer.get("return_date"):
            date_line += f" to {customer['return_date']}"
        if customer.get("pickup_time"):
            date_line += f" ({customer['pickup_time']})"
        lines.append(f"*Travel Date:* {date_line}")
    if customer.get("passengers"):
        lines.append(f"*Passengers:* {customer['passengers']}")

    lines.append("------------------------")

    if not is_multiday:
        calc = details.get("calculation") or {}
        if calc:
            m_tag = _method_display_name(calc.get("tariff_method"), calc.get("method_label"))
            charges = _extract_charges(calc.get("additional_charges"))
            lines.append(f"*Tariff Breakdown ({m_tag}):*")
            c_days = int(calc.get("chargeable_days") or 1)
            b_days = int(calc.get("bata_days") if calc.get("bata_days") is not None else c_days)
            lines.append(f"- Days: {c_days}")
            if m_tag == "KM-Based":
                lines.append(f"- Distance Charges: {_fmt_inr_symbol(calc.get('base_rental'))}")
            else:
                lines.append(f"- Base Rent: {_fmt_inr_symbol(calc.get('base_rental'))}")
                if _safe_float(calc.get("included_distance_km")) > 0:
                    scope_txt = "entire trip" if str(calc.get("included_km_scope") or "per_day") == "per_trip" else "per day"
                    lines.append(f"- Included KM ({scope_txt}): {format_km_precise(calc.get('included_distance_km'))} km")
                    lines.append(f"- Extra KM: {format_km_precise(calc.get('extra_distance_km'))} km")
                if _safe_float(calc.get("fuel_charge")) > 0:
                    lines.append(f"- Fuel Charges: {_fmt_inr_symbol(calc.get('fuel_charge'))}")
            if _safe_float(calc.get("extra_km_charge")) > 0:
                lines.append(f"- Extra KM Charges: {_fmt_inr_symbol(calc.get('extra_km_charge'))}")
            if str(calc.get("driver_bata_mode") or "daily").lower() == "total":
                lines.append(f"- Driver Batta (Manual Total): {_fmt_inr_symbol(calc.get('driver_bata_total'))}")
            else:
                lines.append(f"- Driver Batta ({b_days} day(s)): {_fmt_inr_symbol(calc.get('driver_bata_total'))}")
            if charges["toll"] > 0:
                lines.append(f"- Toll: {_fmt_inr_symbol(charges['toll'])}")
            if charges["parking"] > 0:
                lines.append(f"- Parking: {_fmt_inr_symbol(charges['parking'])}")
            if charges["permit"] > 0:
                lines.append(f"- Permit: {_fmt_inr_symbol(charges['permit'])}")
            if charges["additional"] > 0:
                lines.append(f"- Additional Charges: {_fmt_inr_symbol(charges['additional'])}")
            if charges["other"] > 0:
                lines.append(f"- {charges['other_label']}: {_fmt_inr_symbol(charges['other'])}")
            for c_item in charges["custom_expenses"]:
                lines.append(f"- {c_item['label']}: {_fmt_inr_symbol(c_item['amount'])}")
            if (
                charges["toll"] + charges["parking"] + charges["permit"] + charges["additional"] + charges["other"] + charges["custom_expenses_total"] == 0
                and _safe_float(calc.get("additional_charges_total")) > 0
            ):
                lines.append(f"- Additional Charges: {_fmt_inr_symbol(calc.get('additional_charges_total'))}")
            if _safe_float(calc.get("night_charge")) > 0:
                lines.append(f"- Night Charge: {_fmt_inr_symbol(calc.get('night_charge'))}")
            if _safe_float(calc.get("discount_amount")) > 0:
                lines.append(f"- Discount: -{_fmt_inr_symbol(calc.get('discount_amount'))}")
    else:
        summary = details.get("summary") or {}
        days = details.get("days") or []
        days_count = summary.get("days_count") or len(days) or 1
        chargeable_days = summary.get("chargeable_days") or days_count
        if days:
            lines.append("*Day-Wise Summary:*")
            for idx, d in enumerate(days):
                d_num = int(d.get("day_number") or idx + 1)
                m_tag = _method_display_name(d.get("tariff_method"), d.get("method_label"))
                lines.append(
                    f"- Day {d_num} ({m_tag}, {format_km_precise(d.get('total_distance_km', 0))} km): "
                    f"{_fmt_inr_symbol(d.get('final_amount'))}"
                )
            lines.append("------------------------")
        exp = _collect_multiday_expense_totals(days, summary)
        lines.append("*Combined Expense Breakdown:*")
        lines.append(f"- Duration: {days_count} segment(s) ({chargeable_days} chargeable day(s))")
        if exp["included_distance_km"] > 0 or exp["extra_distance_km"] > 0:
            lines.append(f"- Included KM: {format_km_precise(exp['included_distance_km'])} km | Extra KM: {format_km_precise(exp['extra_distance_km'])} km")
        if exp["rent_charge_total"] > 0 and exp["distance_charge_total"] > 0:
            lines.append(f"- Base Rental Charges: {_fmt_inr_symbol(exp['rent_charge_total'])}")
            lines.append(f"- Distance Charges (KM-Based): {_fmt_inr_symbol(exp['distance_charge_total'])}")
        elif exp["distance_charge_total"] > 0:
            lines.append(f"- Distance Charges (KM-Based): {_fmt_inr_symbol(exp['distance_charge_total'])}")
        else:
            lines.append(f"- Base Rental Charges: {_fmt_inr_symbol(exp['base_rental'])}")
        if exp["extra_km_charge"] > 0:
            lines.append(f"- Extra KM Charges: {_fmt_inr_symbol(exp['extra_km_charge'])}")
        if exp["fuel_charge"] > 0:
            lines.append(f"- Fuel Charges: {_fmt_inr_symbol(exp['fuel_charge'])}")
        lines.append(f"- Driver Batta Total: {_fmt_inr_symbol(exp['driver_bata_total'])}")
        if exp["toll"] > 0:
            lines.append(f"- Toll: {_fmt_inr_symbol(exp['toll'])}")
        if exp["parking"] > 0:
            lines.append(f"- Parking: {_fmt_inr_symbol(exp['parking'])}")
        if exp["permit"] > 0:
            lines.append(f"- Permit: {_fmt_inr_symbol(exp['permit'])}")
        if exp["additional"] > 0:
            lines.append(f"- Additional Charges: {_fmt_inr_symbol(exp['additional'])}")
        if exp["other"] > 0:
            lines.append(f"- {exp['other_label']}: {_fmt_inr_symbol(exp['other'])}")
        for c_item in exp["custom_expenses"]:
            lines.append(f"- {c_item['label']}: {_fmt_inr_symbol(c_item['amount'])}")
        if exp["unitemized_additional"] > 0:
            lines.append(f"- Additional Charges: {_fmt_inr_symbol(exp['unitemized_additional'])}")
        if exp["min_day_adjustment"] > 0:
            lines.append(f"- Min Billing Day Adjustment: {_fmt_inr_symbol(exp['min_day_adjustment'])}")
        if exp["night_charge"] > 0:
            lines.append(f"- Night Charges: {_fmt_inr_symbol(exp['night_charge'])}")
        if exp["discount_amount"] > 0:
            lines.append(f"- Discount: -{_fmt_inr_symbol(exp['discount_amount'])}")

    lines.extend([
        "------------------------",
        f"*GRAND TOTAL: {_fmt_inr_symbol(total_cost)}*",
        "------------------------",
    ])
    if customer.get("notes"):
        lines.append(f"Note: {customer['notes']}")
    lines.append(f"_{company.get('terms') or 'Toll, parking, inter-state permit & GST extra at actuals.'}_")
    lines.append(f"Thank you for choosing {company.get('name') or 'Rithish Tours & Travels'}!")
    return "\n".join(lines)


__all__ = ["REPORTLAB_AVAILABLE", "format_whatsapp_quotation", "generate_quotation_pdf", "resolve_logo_path", "sanitize_filename"]
