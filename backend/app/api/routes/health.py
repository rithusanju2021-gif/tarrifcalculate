"""Health-check endpoint for uptime monitors, Cloudflare Workers & frontend status pill."""

from datetime import datetime, timezone
from fastapi import APIRouter, Depends

from app.api.dependencies import routing_service_dep
from app.config import get_settings
from app.core.distance_engine.service import RoutingService
from app.services.quotation_service import REPORTLAB_AVAILABLE

router = APIRouter(tags=["Health"])


@router.get("/health")
@router.get("/health/")
async def health_check(routing: RoutingService = Depends(routing_service_dep)) -> dict:
    settings = get_settings()
    return {
        "status": "online",
        "service": settings.app_name,
        "version": settings.app_version,
        "environment": settings.app_env,
        "database": "none (stateless)",
        "routing_provider": routing.routing_provider.provider_name,
        "routing_status": "configured",
        "geocoding_provider": routing.geocoding_provider.provider_name,
        "server_pdf_available": REPORTLAB_AVAILABLE,
        "cache": routing.cache_stats(),
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }
