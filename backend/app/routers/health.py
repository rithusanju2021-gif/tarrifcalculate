"""Health-check endpoint for Render / uptime monitoring / frontend status pill."""

from datetime import datetime, timezone
from fastapi import APIRouter

from app.config import get_settings
from app.services.routing.service import get_routing_service

router = APIRouter(tags=["Health"])


@router.get("/health")
@router.get("/health/")
async def health_check() -> dict:
    settings = get_settings()
    routing = get_routing_service()
    return {
        "status": "online",
        "service": settings.app_name,
        "version": settings.app_version,
        "environment": settings.app_env,
        "database": "none (stateless)",
        "routing_provider": routing.routing_provider.provider_name,
        "routing_status": "configured",
        "geocoding_provider": routing.geocoding_provider.provider_name,
        "cache": routing.cache_stats(),
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }
