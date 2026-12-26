"""Dependency injection helpers for FastAPI routes (easy test overriding)."""

from app.core.distance_engine.service import RoutingService, get_routing_service


def routing_service_dep() -> RoutingService:
    return get_routing_service()
