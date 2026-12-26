"""Quotation PDF & WhatsApp export REST endpoints (graceful fallback when reportlab is absent)."""

from fastapi import APIRouter, HTTPException
from fastapi.responses import Response

from app.schemas.requests import ExportQuotationRequest
from app.services.quotation_service import (
    REPORTLAB_AVAILABLE,
    format_whatsapp_quotation,
    generate_quotation_pdf,
    sanitize_filename,
)

router = APIRouter(prefix="/exports", tags=["Exports"])


@router.post("/pdf")
@router.post("/pdf/")
async def export_pdf(payload: ExportQuotationRequest) -> Response:
    if not REPORTLAB_AVAILABLE:
        raise HTTPException(
            status_code=501,
            detail={
                "error_code": "SERVER_PDF_UNAVAILABLE",
                "message": "Server-side ReportLab PDF generation is disabled in this runtime (use client-side PDF export).",
            },
        )
    pdf_bytes = generate_quotation_pdf(payload.model_dump())
    filename = sanitize_filename(payload.title, fallback="Tour_Quotation")
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="RTT_{filename}.pdf"',
            "X-Content-Type-Options": "nosniff",
        },
    )


@router.post("/whatsapp")
@router.post("/whatsapp/")
async def export_whatsapp(payload: ExportQuotationRequest) -> dict:
    text = format_whatsapp_quotation(payload.model_dump())
    return {"text": text}
