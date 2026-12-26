"""Quotation PDF & WhatsApp export endpoints."""

from fastapi import APIRouter
from fastapi.responses import Response

from app.schemas import ExportQuotationRequest
from app.services.exports import format_whatsapp_quotation, generate_quotation_pdf, sanitize_filename

router = APIRouter(prefix="/exports", tags=["Exports"])


@router.post("/pdf")
@router.post("/pdf/")
async def export_pdf(payload: ExportQuotationRequest) -> Response:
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
