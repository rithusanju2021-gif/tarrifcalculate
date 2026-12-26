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
    from reportlab.platypus import HRFlowable, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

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
    doc = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        rightMargin=30,
        leftMargin=30,
        topMargin=56 if logo_path else 30,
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

    # 1. Brand Header (official logo drawn cleanly on Page 1 & repeated on Pages 2+)
    if logo_path is not None:
        story.append(Spacer(1, 44))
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
                f"<b>Total Coverage KM:</b> {format_km_precise(total_km)} km",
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

    # 3. Clean Customer-Facing Tariff Breakdown (NO individual leg/route/sightseeing KM or API internals)
    if not is_multiday:
        calc = details.get("calculation") or {}
        story.append(Paragraph("Rental & Tariff Breakdown", s_h2))
        t_rows = [
            [Paragraph("<b>Component</b>", s_bold), Paragraph("<b>Value</b>", s_bold)],
            [Paragraph("Calculation Method", s_body), Paragraph(_esc(calc.get("method_label") or "Day-Rent Method"), s_body)],
            [Paragraph("Duration / Chargeable Days", s_body), Paragraph(f"{calc.get('chargeable_days', 1)} day(s) (min {calc.get('min_billing_days', 1)})", s_body)],
            [Paragraph("Total Coverage KM", s_body), Paragraph(f"{format_km_precise(calc.get('total_distance_km', total_km))} km", s_bold)],
        ]
        if _safe_float(calc.get("included_distance_km")) > 0:
            t_rows.append([Paragraph("Included / Min Billable KM", s_body), Paragraph(f"{format_km_precise(calc.get('included_distance_km'))} km", s_body)])
        if _safe_float(calc.get("extra_distance_km")) > 0:
            t_rows.append([Paragraph("Extra KM", s_body), Paragraph(f"{format_km_precise(calc.get('extra_distance_km'))} km", s_body)])
        t_rows.append([Paragraph("Base Rental / KM Charge", s_body), Paragraph(_fmt_rs(calc.get("base_rental")), s_body)])
        if _safe_float(calc.get("extra_km_charge")) > 0:
            t_rows.append([Paragraph("Extra KM Charges", s_body), Paragraph(_fmt_rs(calc.get("extra_km_charge")), s_body)])
        if _safe_float(calc.get("fuel_charge")) > 0:
            t_rows.append([Paragraph("Fuel Charge", s_body), Paragraph(_fmt_rs(calc.get("fuel_charge")), s_body)])
        t_rows.append([Paragraph("Driver Bata", s_body), Paragraph(_fmt_rs(calc.get("driver_bata_total")), s_body)])
        if _safe_float(calc.get("additional_charges_total")) > 0:
            t_rows.append([Paragraph("Other Applicable Charges", s_body), Paragraph(_fmt_rs(calc.get("additional_charges_total")), s_body)])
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
            ("TOPPADDING", (0, 0), (-1, -1), 5),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
            ("LEFTPADDING", (0, 0), (-1, -1), 7),
            ("RIGHTPADDING", (0, 0), (-1, -1), 7),
        ]))
        story.append(t_tbl)
    else:
        summary = details.get("summary") or {}
        days_count = summary.get("days_count") or len(details.get("days") or []) or 1
        chargeable_days = summary.get("chargeable_days") or days_count
        story.append(Paragraph("Package Rental & Tariff Breakdown", s_h2))
        sum_rows = [
            [Paragraph("<b>Component</b>", s_bold), Paragraph("<b>Value</b>", s_bold)],
            [Paragraph("Trip Duration", s_body), Paragraph(f"{days_count} day(s) ({chargeable_days} chargeable day(s))", s_body)],
            [Paragraph("Total Coverage KM", s_body), Paragraph(f"{format_km_precise(summary.get('total_coverage_km', summary.get('total_distance_km', total_km)))} km", s_bold)],
        ]
        if _safe_float(summary.get("included_distance_km")) > 0:
            sum_rows.append([Paragraph("Included / Min Billable KM", s_body), Paragraph(f"{format_km_precise(summary.get('included_distance_km'))} km", s_body)])
        if _safe_float(summary.get("extra_distance_km")) > 0:
            sum_rows.append([Paragraph("Extra KM", s_body), Paragraph(f"{format_km_precise(summary.get('extra_distance_km'))} km", s_body)])
        sum_rows.append([Paragraph("Base Rental Total", s_body), Paragraph(_fmt_rs(summary.get("base_rental")), s_body)])
        if _safe_float(summary.get("extra_km_charge")) > 0:
            sum_rows.append([Paragraph("Extra KM Charges", s_body), Paragraph(_fmt_rs(summary.get("extra_km_charge")), s_body)])
        if _safe_float(summary.get("fuel_charge")) > 0:
            sum_rows.append([Paragraph("Fuel Charges", s_body), Paragraph(_fmt_rs(summary.get("fuel_charge")), s_body)])
        sum_rows.append([Paragraph("Driver Bata Total", s_body), Paragraph(_fmt_rs(summary.get("driver_bata_total")), s_body)])
        if _safe_float(summary.get("min_day_adjustment")) > 0:
            adj_label = "Minimum Billing Day Adjustment"
            if summary.get("min_day_adjustment_detail"):
                adj_label += f" ({_esc(summary['min_day_adjustment_detail'])})"
            sum_rows.append([Paragraph(adj_label, s_body), Paragraph(_fmt_rs(summary.get("min_day_adjustment")), s_body)])
        if _safe_float(summary.get("additional_charges_total")) > 0:
            sum_rows.append([Paragraph("Other Applicable Charges", s_body), Paragraph(_fmt_rs(summary.get("additional_charges_total")), s_body)])
        if _safe_float(summary.get("night_charge")) > 0:
            sum_rows.append([Paragraph("Night Charges", s_body), Paragraph(_fmt_rs(summary.get("night_charge")), s_body)])
        if _safe_float(summary.get("discount_amount")) > 0:
            sum_rows.append([Paragraph("Discount", s_body), Paragraph(f"-{_fmt_rs(summary.get('discount_amount'))}", s_body)])
        sum_rows.append([Paragraph("<b>Final Estimated Amount</b>", s_bold), Paragraph(f"<b>{_fmt_rs(total_cost)}</b>", s_bold)])

        s_tbl = Table(sum_rows, colWidths=[315, 220], repeatRows=1)
        s_tbl.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), head_bg),
            ("BACKGROUND", (0, -1), (-1, -1), bg_light),
            ("BOX", (0, 0), (-1, -1), 0.6, border_col),
            ("INNERGRID", (0, 0), (-1, -1), 0.4, border_col),
            ("TOPPADDING", (0, 0), (-1, -1), 5),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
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

    company_label = str(company.get("name") or "Rithish Tours & Travels")

    def _draw_first_page(canvas, _doc) -> None:
        if logo_path is None:
            return
        canvas.saveState()
        try:
            box = 138.0
            canvas.drawImage(
                str(logo_path),
                (page_w - box) / 2.0,
                page_h - box,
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
                box = 48.0
                canvas.drawImage(
                    str(logo_path),
                    30.0,
                    page_h - box - 2.0,
                    width=box,
                    height=box,
                    preserveAspectRatio=True,
                    anchor="w",
                    mask="auto",
                )
            except Exception as exc:
                logger.warning("Failed to draw repeating header logo: %s", exc)
        canvas.setFont("Helvetica", 8)
        canvas.setFillColor(slate_muted)
        canvas.drawRightString(page_w - 30.0, page_h - 29.0, f"{company_label} — Page {canvas.getPageNumber()}")
        canvas.setStrokeColor(border_col)
        canvas.setLineWidth(0.6)
        canvas.line(30.0, page_h - 46.0, page_w - 30.0, page_h - 46.0)
        canvas.restoreState()

    doc.build(story, onFirstPage=_draw_first_page, onLaterPages=_draw_later_pages)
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
        f"*Trip Type:* {'Multi-Day Tour Package' if is_multiday else 'One-Day Trip'}",
        f"*Trip:* {title}",
        f"*Vehicle:* {vehicle_name}",
        f"*Total Coverage KM:* {format_km_precise(total_km)} km",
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
            lines.append(f"*Rental Breakdown ({calc.get('method_label', 'Day-Rent Method')}):*")
            lines.append(f"- Chargeable Days: {calc.get('chargeable_days', 1)}")
            if _safe_float(calc.get("included_distance_km")) > 0:
                lines.append(f"- Included / Min KM: {format_km_precise(calc.get('included_distance_km'))} km")
            if _safe_float(calc.get("extra_distance_km")) > 0:
                lines.append(f"- Extra KM: {format_km_precise(calc.get('extra_distance_km'))} km")
            lines.append(f"- Base Rental / KM Charge: {_fmt_inr_symbol(calc.get('base_rental'))}")
            if _safe_float(calc.get("extra_km_charge")) > 0:
                lines.append(f"- Extra KM Charge: {_fmt_inr_symbol(calc.get('extra_km_charge'))}")
            if _safe_float(calc.get("fuel_charge")) > 0:
                lines.append(f"- Fuel Charge: {_fmt_inr_symbol(calc.get('fuel_charge'))}")
            lines.append(f"- Driver Bata: {_fmt_inr_symbol(calc.get('driver_bata_total'))}")
            if _safe_float(calc.get("additional_charges_total")) > 0:
                lines.append(f"- Other Applicable Charges: {_fmt_inr_symbol(calc.get('additional_charges_total'))}")
            if _safe_float(calc.get("night_charge")) > 0:
                lines.append(f"- Night Charge: {_fmt_inr_symbol(calc.get('night_charge'))}")
            if _safe_float(calc.get("discount_amount")) > 0:
                lines.append(f"- Discount: -{_fmt_inr_symbol(calc.get('discount_amount'))}")
    else:
        summary = details.get("summary") or {}
        days_count = summary.get("days_count") or len(details.get("days") or []) or 1
        chargeable_days = summary.get("chargeable_days") or days_count
        lines.append("*Rental Breakdown:*")
        lines.append(f"- Duration: {days_count} day(s) ({chargeable_days} chargeable)")
        if _safe_float(summary.get("included_distance_km")) > 0:
            lines.append(f"- Included / Min KM: {format_km_precise(summary.get('included_distance_km'))} km")
        if _safe_float(summary.get("extra_distance_km")) > 0:
            lines.append(f"- Extra KM: {format_km_precise(summary.get('extra_distance_km'))} km")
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
            lines.append(f"- Other Applicable Charges: {_fmt_inr_symbol(summary.get('additional_charges_total'))}")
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
