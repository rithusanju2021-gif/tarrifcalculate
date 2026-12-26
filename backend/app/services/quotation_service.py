"""Quotation PDF & WhatsApp formatter service (v3.1).

Upgrades:
  - AUD-003: Multi-day PDF & WhatsApp now render complete package breakdown
             (base_rental, extra_km_charge, fuel_charge, driver_bata_total,
             min_day_adjustment, and package additional charges).
  - AUD-004: Standardized 2-decimal KM formatting across PDF & WhatsApp
             matching the tariff engine formulas identically.
  - AUD-021: Unified One-Day & Multi-Day WhatsApp template matching frontend fallback.
  - Cloudflare Python Worker safety: Detects optional `reportlab` availability cleanly
             instead of crashing on import if omitted in Wasm/Workers runtime.
"""

from __future__ import annotations

from datetime import datetime
import io
from typing import Any
from xml.sax.saxutils import escape

from app.utils.formatting import format_indian_currency, format_km_precise, sanitize_filename

try:
    from reportlab.lib import colors
    from reportlab.lib.pagesizes import A4
    from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
    from reportlab.platypus import HRFlowable, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

    REPORTLAB_AVAILABLE = True
except ImportError:
    REPORTLAB_AVAILABLE = False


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


def generate_quotation_pdf(payload: dict[str, Any]) -> bytes:
    if not REPORTLAB_AVAILABLE:
        raise RuntimeError(
            "Server-side ReportLab PDF generation is not installed in this runtime. "
            "Use the client-side PDF generator instead."
        )

    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        rightMargin=30,
        leftMargin=30,
        topMargin=30,
        bottomMargin=30,
    )

    styles = getSampleStyleSheet()
    primary = colors.HexColor("#0f2942")
    accent = colors.HexColor("#b45309")
    slate_muted = colors.HexColor("#64748b")
    border_col = colors.HexColor("#cbd5e1")
    bg_light = colors.HexColor("#f8fafc")
    head_bg = colors.HexColor("#e2e8f0")

    s_title = ParagraphStyle(
        "Title", parent=styles["Normal"], fontName="Helvetica-Bold", fontSize=18, leading=22, textColor=primary, alignment=1, wordWrap="LTR"
    )
    s_sub = ParagraphStyle(
        "Sub", parent=styles["Normal"], fontName="Helvetica-Bold", fontSize=10, leading=13, textColor=accent, alignment=1
    )
    s_meta = ParagraphStyle(
        "Meta", parent=styles["Normal"], fontName="Helvetica", fontSize=8.2, leading=11, textColor=slate_muted, alignment=1
    )
    s_h2 = ParagraphStyle(
        "H2", parent=styles["Normal"], fontName="Helvetica-Bold", fontSize=11, leading=14, textColor=primary, spaceAfter=4
    )
    s_body = ParagraphStyle(
        "Body", parent=styles["Normal"], fontName="Helvetica", fontSize=8.3, leading=11.4, textColor=colors.HexColor("#1e293b"), splitLongWords=1
    )
    s_bold = ParagraphStyle(
        "Bold", parent=styles["Normal"], fontName="Helvetica-Bold", fontSize=8.3, leading=11.4, textColor=primary, splitLongWords=1
    )
    s_small = ParagraphStyle(
        "Small", parent=styles["Normal"], fontName="Helvetica", fontSize=7.5, leading=10, textColor=slate_muted, splitLongWords=1
    )

    company = payload.get("company") or {}
    customer = payload.get("customer") or {}
    details = payload.get("details") or {}
    is_multiday = bool(payload.get("is_multiday"))
    title = payload.get("title") or "Tour Quotation"
    vehicle_name = payload.get("vehicle_name") or "Tourist Vehicle"
    vehicle_type = payload.get("vehicle_type") or ""
    seating = payload.get("seating_capacity")
    total_km = _safe_float(payload.get("total_km"))
    total_cost = _safe_float(payload.get("total_cost"))

    story: list[Any] = []

    # 1. Brand Header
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
    story.append(Spacer(1, 7))
    story.append(HRFlowable(width="100%", thickness=1.5, color=accent, spaceBefore=2, spaceAfter=10))

    # 2. Trip & Customer Overview
    veh_label = vehicle_name
    if vehicle_type or seating:
        meta_bits = [b for b in [vehicle_type, f"{seating} Seater" if seating else ""] if b]
        veh_label = f"{vehicle_name} ({', '.join(meta_bits)})"

    generated_str = datetime.now().strftime("%d %b %Y, %I:%M %p")
    overview_rows = [
        [
            Paragraph(f"<b>Trip / Package:</b> {_esc(title)}", s_body),
            Paragraph(f"<b>Generated:</b> {_esc(generated_str)}", s_body),
        ],
        [
            Paragraph(f"<b>Tour Type:</b> {'Multi-Day Tour Package' if is_multiday else 'One-Day Trip'}", s_body),
            Paragraph(f"<b>Vehicle:</b> {_esc(veh_label)}", s_body),
        ],
        [
            Paragraph(f"<b>Customer:</b> {_esc(customer.get('name') or '—')}", s_body),
            Paragraph(f"<b>Phone / Email:</b> {_esc(' | '.join([x for x in [customer.get('phone'), customer.get('email')] if x]) or '—')}", s_body),
        ],
        [
            Paragraph(
                f"<b>Travel Dates:</b> {_esc(customer.get('pickup_date') or '—')}"
                + (f" to {_esc(customer.get('return_date'))}" if customer.get("return_date") else "")
                + (f" ({_esc(customer.get('pickup_time'))})" if customer.get("pickup_time") else ""),
                s_body,
            ),
            Paragraph(
                f"<b>Passengers:</b> {_esc(customer.get('passengers') or '—')} | "
                f"<b>Total Distance:</b> {format_km_precise(total_km)} km",
                s_body,
            ),
        ],
    ]
    if customer.get("pickup_address"):
        overview_rows.append(
            [Paragraph(f"<b>Pickup Point:</b> {_esc(customer.get('pickup_address'))}", s_body), Paragraph("", s_body)]
        )
    overview_tbl = Table(overview_rows, colWidths=[275, 260])
    t_style = [
        ("BACKGROUND", (0, 0), (-1, -1), bg_light),
        ("BOX", (0, 0), (-1, -1), 0.75, border_col),
        ("INNERGRID", (0, 0), (-1, -1), 0.4, border_col),
        ("TOPPADDING", (0, 0), (-1, -1), 5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
        ("LEFTPADDING", (0, 0), (-1, -1), 7),
        ("RIGHTPADDING", (0, 0), (-1, -1), 7),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
    ]
    if customer.get("pickup_address"):
        t_style.append(("SPAN", (0, -1), (1, -1)))
    overview_tbl.setStyle(TableStyle(t_style))
    story.append(overview_tbl)
    story.append(Spacer(1, 11))

    # 3. Itinerary / Route Legs
    if not is_multiday:
        legs = details.get("legs") or []
        seq = details.get("route_sequence")
        if seq:
            story.append(Paragraph(f"<b>Route Sequence:</b> {_esc(seq)}", s_body))
            story.append(Spacer(1, 6))

        story.append(Paragraph("Route Legs & Road Distance Breakdown", s_h2))
        leg_rows = [[
            Paragraph("<b>#</b>", s_bold),
            Paragraph("<b>From</b>", s_bold),
            Paragraph("<b>To</b>", s_bold),
            Paragraph("<b>Distance</b>", s_bold),
            Paragraph("<b>Est. Time</b>", s_bold),
            Paragraph("<b>Source</b>", s_bold),
        ]]
        for idx, leg in enumerate(legs, 1):
            leg_rows.append([
                Paragraph(str(idx), s_body),
                Paragraph(_esc(leg.get("from")), s_body),
                Paragraph(_esc(leg.get("to")), s_body),
                Paragraph(f"{format_km_precise(leg.get('distance_km'))} km", s_body),
                Paragraph(f"~{_safe_float(leg.get('duration_min')):.0f} min", s_body),
                Paragraph(_esc(leg.get("source") or "LIVE"), s_bold),
            ])
        if not legs:
            leg_rows.append([Paragraph("—", s_body), Paragraph("No route legs recorded", s_body), "", "", "", ""])
        leg_tbl = Table(leg_rows, colWidths=[24, 157, 157, 72, 60, 65], repeatRows=1)
        leg_tbl.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), head_bg),
            ("BOX", (0, 0), (-1, -1), 0.6, border_col),
            ("INNERGRID", (0, 0), (-1, -1), 0.4, border_col),
            ("TOPPADDING", (0, 0), (-1, -1), 4.5),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 4.5),
            ("LEFTPADDING", (0, 0), (-1, -1), 5),
            ("RIGHTPADDING", (0, 0), (-1, -1), 5),
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ]))
        story.append(leg_tbl)
        story.append(Spacer(1, 11))

        calc = details.get("calculation") or {}
        story.append(Paragraph("Tariff Calculation Breakdown", s_h2))
        t_rows = [
            [Paragraph("<b>Component</b>", s_bold), Paragraph("<b>Value</b>", s_bold)],
            [Paragraph("Calculation Method", s_body), Paragraph(_esc(calc.get("method_label") or "Day-Rent Method"), s_body)],
            [Paragraph("Chargeable Days (Min Days)", s_body), Paragraph(f"{calc.get('chargeable_days', 1)} day(s) (min {calc.get('min_billing_days', 1)})", s_body)],
            [Paragraph("Total Distance", s_body), Paragraph(f"{format_km_precise(calc.get('total_distance_km', total_km))} km", s_body)],
            [Paragraph("Included / Min Billable Distance", s_body), Paragraph(f"{format_km_precise(calc.get('included_distance_km'))} km", s_body)],
            [Paragraph("Extra Distance", s_body), Paragraph(f"{format_km_precise(calc.get('extra_distance_km'))} km", s_body)],
            [Paragraph("Base Rental / KM Charge", s_body), Paragraph(_fmt_rs(calc.get("base_rental")), s_body)],
            [Paragraph("Extra KM Charges", s_body), Paragraph(_fmt_rs(calc.get("extra_km_charge")), s_body)],
        ]
        if _safe_float(calc.get("fuel_charge")) > 0:
            t_rows.append([Paragraph("Fuel Charge (Legacy Method 1)", s_body), Paragraph(_fmt_rs(calc.get("fuel_charge")), s_body)])
        t_rows.append([Paragraph("Driver Bata", s_body), Paragraph(_fmt_rs(calc.get("driver_bata_total")), s_body)])
        if _safe_float(calc.get("additional_charges_total")) > 0:
            t_rows.append([Paragraph("Additional Charges (Toll / Parking / Permit / Other)", s_body), Paragraph(_fmt_rs(calc.get("additional_charges_total")), s_body)])
        if _safe_float(calc.get("night_charge")) > 0:
            t_rows.append([Paragraph("Night Charge", s_body), Paragraph(_fmt_rs(calc.get("night_charge")), s_body)])
        if _safe_float(calc.get("discount_amount")) > 0:
            t_rows.append([Paragraph("Discount", s_body), Paragraph(f"-{_fmt_rs(calc.get('discount_amount'))}", s_body)])
        t_rows.append([Paragraph("<b>Final Estimated Amount</b>", s_bold), Paragraph(f"<b>{_fmt_rs(total_cost)}</b>", s_bold)])

        t_tbl = Table(t_rows, colWidths=[315, 220], repeatRows=1)
        t_tbl.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), head_bg),
            ("BACKGROUND", (0, -1), (-1, -1), bg_light),
            ("BOX", (0, 0), (-1, -1), 0.6, border_col),
            ("INNERGRID", (0, 0), (-1, -1), 0.4, border_col),
            ("TOPPADDING", (0, 0), (-1, -1), 4.5),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 4.5),
            ("LEFTPADDING", (0, 0), (-1, -1), 7),
            ("RIGHTPADDING", (0, 0), (-1, -1), 7),
        ]))
        story.append(t_tbl)

        exp_lines = calc.get("explanation_lines") or []
        if exp_lines:
            story.append(Spacer(1, 8))
            story.append(Paragraph("Calculation Explanation", s_h2))
            exp_text = "<br/>".join(_esc(str(ln)) for ln in exp_lines)
            exp_tbl = Table([[Paragraph(exp_text, s_small)]], colWidths=[535])
            exp_tbl.setStyle(TableStyle([
                ("BACKGROUND", (0, 0), (-1, -1), bg_light),
                ("BOX", (0, 0), (-1, -1), 0.5, border_col),
                ("TOPPADDING", (0, 0), (-1, -1), 6),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
                ("LEFTPADDING", (0, 0), (-1, -1), 8),
                ("RIGHTPADDING", (0, 0), (-1, -1), 8),
            ]))
            story.append(exp_tbl)
    else:
        days = details.get("days") or []
        story.append(Paragraph("Day-Wise Tour Itinerary & Rental Summary", s_h2))
        d_rows = [[
            Paragraph("<b>Day</b>", s_bold),
            Paragraph("<b>Route / Stops</b>", s_bold),
            Paragraph("<b>Halt</b>", s_bold),
            Paragraph("<b>KM</b>", s_bold),
            Paragraph("<b>Method</b>", s_bold),
            Paragraph("<b>Day Total</b>", s_bold),
        ]]
        for idx, day in enumerate(days, 1):
            stops_list = [s.get("name", "") for s in (day.get("stops") or []) if isinstance(s, dict) and s.get("name")]
            route_str = " -> ".join(stops_list) if stops_list else (day.get("title") or f"Day {idx}")
            method_short = "Day-Rent" if day.get("tariff_method") == "day_rent" else ("Per-KM" if day.get("tariff_method") == "per_km" else "Legacy")
            d_rows.append([
                Paragraph(f"Day {day.get('day_number', idx)}", s_bold),
                Paragraph(_esc(route_str), s_body),
                Paragraph(_esc(day.get("overnight_halt") or "—"), s_body),
                Paragraph(format_km_precise(day.get("total_distance_km", day.get("actual_km"))), s_body),
                Paragraph(method_short, s_body),
                Paragraph(_fmt_rs(day.get("final_amount", day.get("total_cost"))), s_bold),
            ])
        d_tbl = Table(d_rows, colWidths=[40, 204, 76, 58, 60, 97], repeatRows=1)
        d_tbl.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), head_bg),
            ("BOX", (0, 0), (-1, -1), 0.6, border_col),
            ("INNERGRID", (0, 0), (-1, -1), 0.4, border_col),
            ("TOPPADDING", (0, 0), (-1, -1), 4.5),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 4.5),
            ("LEFTPADDING", (0, 0), (-1, -1), 5),
            ("RIGHTPADDING", (0, 0), (-1, -1), 5),
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ]))
        story.append(d_tbl)
        story.append(Spacer(1, 10))

        summary = details.get("summary") or {}
        if summary:
            story.append(Paragraph("Package Tariff Totals", s_h2))
            sum_rows = [
                [Paragraph("Total Travel Days / Chargeable Days", s_body), Paragraph(f"{summary.get('days_count', len(days))} / {summary.get('chargeable_days', len(days))} day(s)", s_body)],
                [Paragraph("Total / Included / Extra Distance", s_body), Paragraph(
                    f"{format_km_precise(summary.get('total_distance_km', total_km))} km / "
                    f"{format_km_precise(summary.get('included_distance_km'))} km / "
                    f"{format_km_precise(summary.get('extra_distance_km'))} km",
                    s_body,
                )],
                [Paragraph("Base Rental Total", s_body), Paragraph(_fmt_rs(summary.get("base_rental")), s_body)],
                [Paragraph("Extra KM Charges Total", s_body), Paragraph(_fmt_rs(summary.get("extra_km_charge")), s_body)],
            ]
            if _safe_float(summary.get("fuel_charge")) > 0:
                sum_rows.append([Paragraph("Fuel Charges Total (Legacy Method 1)", s_body), Paragraph(_fmt_rs(summary.get("fuel_charge")), s_body)])
            sum_rows.append([Paragraph("Driver Bata Total", s_body), Paragraph(_fmt_rs(summary.get("driver_bata_total")), s_body)])
            if _safe_float(summary.get("min_day_adjustment")) > 0:
                adj_label = "Minimum Billing Day Adjustment"
                if summary.get("min_day_adjustment_detail"):
                    adj_label += f" ({_esc(summary['min_day_adjustment_detail'])})"
                sum_rows.append([Paragraph(adj_label, s_body), Paragraph(_fmt_rs(summary.get("min_day_adjustment")), s_body)])
            if _safe_float(summary.get("additional_charges_total")) > 0:
                sum_rows.append([Paragraph("Package Additional Charges", s_body), Paragraph(_fmt_rs(summary.get("additional_charges_total")), s_body)])
            if _safe_float(summary.get("night_charge")) > 0:
                sum_rows.append([Paragraph("Night Charges", s_body), Paragraph(_fmt_rs(summary.get("night_charge")), s_body)])
            if _safe_float(summary.get("discount_amount")) > 0:
                sum_rows.append([Paragraph("Discount", s_body), Paragraph(f"-{_fmt_rs(summary.get('discount_amount'))}", s_body)])

            s_tbl = Table(sum_rows, colWidths=[315, 220])
            s_tbl.setStyle(TableStyle([
                ("BACKGROUND", (0, 0), (-1, -1), bg_light),
                ("BOX", (0, 0), (-1, -1), 0.6, border_col),
                ("INNERGRID", (0, 0), (-1, -1), 0.4, border_col),
                ("TOPPADDING", (0, 0), (-1, -1), 4),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
                ("LEFTPADDING", (0, 0), (-1, -1), 7),
                ("RIGHTPADDING", (0, 0), (-1, -1), 7),
            ]))
            story.append(s_tbl)

    # 4. Grand Total Banner
    story.append(Spacer(1, 12))
    banner = Table(
        [[
            Paragraph("<b>GRAND TOTAL QUOTATION</b>", ParagraphStyle("GTL", parent=s_bold, fontSize=11, textColor=colors.white)),
            Paragraph(f"<b>{_fmt_rs(total_cost)}</b>", ParagraphStyle("GTR", parent=s_bold, fontSize=13.5, textColor=colors.HexColor("#fde68a"), alignment=2)),
        ]],
        colWidths=[315, 220],
    )
    banner.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), primary),
        ("TOPPADDING", (0, 0), (-1, -1), 9),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 9),
        ("LEFTPADDING", (0, 0), (-1, -1), 12),
        ("RIGHTPADDING", (0, 0), (-1, -1), 12),
    ]))
    story.append(banner)

    if customer.get("notes"):
        story.append(Spacer(1, 8))
        story.append(Paragraph(f"<b>Trip Notes:</b> {_esc(customer.get('notes'))}", s_body))

    story.append(Spacer(1, 10))
    terms = company.get("terms") or (
        "Toll charges, parking fees, inter-state permit taxes, and GST are extra at actuals unless explicitly stated."
    )
    story.append(Paragraph(f"<b>Terms & Conditions:</b> {_esc(terms)}", s_small))

    doc.build(story)
    buffer.seek(0)
    return buffer.getvalue()


def format_whatsapp_quotation(payload: dict[str, Any]) -> str:
    """Unified WhatsApp quotation text with exact 2-decimal KM & full multi-day breakdown."""
    company = payload.get("company") or {}
    customer = payload.get("customer") or {}
    details = payload.get("details") or {}
    is_multiday = bool(payload.get("is_multiday"))
    title = str(payload.get("title") or "Tour Quotation")
    vehicle_name = str(payload.get("vehicle_name") or "Tourist Vehicle")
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
        legs = details.get("legs") or []
        if legs:
            lines.append("*Route Breakdown:*")
            for idx, leg in enumerate(legs, 1):
                lines.append(
                    f"  {idx}. {leg.get('from')} -> {leg.get('to')} "
                    f"({format_km_precise(leg.get('distance_km'))} km, ~{_safe_float(leg.get('duration_min')):.0f} min)"
                )
            lines.append("")
        calc = details.get("calculation") or {}
        if calc:
            lines.append(f"*Tariff Method:* {calc.get('method_label', 'Day-Rent Method')}")
            lines.append(f"- Chargeable Days: {calc.get('chargeable_days', 1)}")
            lines.append(f"- Included / Min KM: {format_km_precise(calc.get('included_distance_km'))} km")
            lines.append(f"- Extra KM: {format_km_precise(calc.get('extra_distance_km'))} km")
            lines.append(f"- Base Rental / KM Charge: {_fmt_inr_symbol(calc.get('base_rental'))}")
            if _safe_float(calc.get("extra_km_charge")) > 0:
                lines.append(f"- Extra KM Charge: {_fmt_inr_symbol(calc.get('extra_km_charge'))}")
            if _safe_float(calc.get("fuel_charge")) > 0:
                lines.append(f"- Fuel Charge: {_fmt_inr_symbol(calc.get('fuel_charge'))}")
            lines.append(f"- Driver Bata: {_fmt_inr_symbol(calc.get('driver_bata_total'))}")
            if _safe_float(calc.get("additional_charges_total")) > 0:
                lines.append(f"- Additional Charges: {_fmt_inr_symbol(calc.get('additional_charges_total'))}")
            if _safe_float(calc.get("night_charge")) > 0:
                lines.append(f"- Night Charge: {_fmt_inr_symbol(calc.get('night_charge'))}")
            if _safe_float(calc.get("discount_amount")) > 0:
                lines.append(f"- Discount: -{_fmt_inr_symbol(calc.get('discount_amount'))}")
            if calc.get("formula"):
                lines.append(f"_Formula: {str(calc['formula']).replace('Rs. ', '₹')}_")
    else:
        days = details.get("days") or []
        lines.append("*Day-Wise Itinerary:*")
        for idx, day in enumerate(days, 1):
            stops_list = [s.get("name", "") for s in (day.get("stops") or []) if isinstance(s, dict) and s.get("name")]
            route = " -> ".join(stops_list) if stops_list else (day.get("title") or f"Day {idx}")
            halt = f" | Halt: {day.get('overnight_halt')}" if day.get("overnight_halt") else ""
            lines.append(f"*Day {day.get('day_number', idx)}:* {route}{halt}")
            lines.append(
                f"   {format_km_precise(day.get('total_distance_km', day.get('actual_km')))} km | "
                f"{_fmt_inr_symbol(day.get('final_amount', day.get('total_cost')))}"
            )

        summary = details.get("summary") or {}
        if summary:
            lines.append("")
            lines.append("*Package Summary:*")
            lines.append(f"- Chargeable Days: {summary.get('chargeable_days', len(days))} (travel: {summary.get('days_count', len(days))})")
            lines.append(f"- Base Rental Total: {_fmt_inr_symbol(summary.get('base_rental'))}")
            if _safe_float(summary.get("extra_km_charge")) > 0:
                lines.append(f"- Extra KM Charges: {_fmt_inr_symbol(summary.get('extra_km_charge'))}")
            if _safe_float(summary.get("fuel_charge")) > 0:
                lines.append(f"- Fuel Charges: {_fmt_inr_symbol(summary.get('fuel_charge'))}")
            lines.append(f"- Driver Bata Total: {_fmt_inr_symbol(summary.get('driver_bata_total'))}")
            if _safe_float(summary.get("min_day_adjustment")) > 0:
                lines.append(f"- Min Billing Day Adjustment: {_fmt_inr_symbol(summary.get('min_day_adjustment'))}")
            if _safe_float(summary.get("night_charge")) > 0:
                lines.append(f"- Night Charges: {_fmt_inr_symbol(summary.get('night_charge'))}")
            if _safe_float(summary.get("additional_charges_total")) > 0:
                lines.append(f"- Package Additional Charges: {_fmt_inr_symbol(summary.get('additional_charges_total'))}")
            if _safe_float(summary.get("discount_amount")) > 0:
                lines.append(f"- Discount: -{_fmt_inr_symbol(summary.get('discount_amount'))}")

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


__all__ = ["REPORTLAB_AVAILABLE", "format_whatsapp_quotation", "generate_quotation_pdf", "sanitize_filename"]
