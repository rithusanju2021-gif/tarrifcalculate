"""Routing, geocoding & optional stop optimization REST endpoints (v3.1)."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query

from app.api.dependencies import routing_service_dep
from app.core.distance_engine.service import RoutingService
from app.schemas.requests import LegRequest, MultiRouteRequest, OptimizeRouteRequest

router = APIRouter(prefix="/routing", tags=["Routing"])


@router.get("/geocode")
@router.get("/geocode/")
async def geocode(
    q: str = Query(default="", max_length=160),
    mode: str = Query(default="autocomplete", pattern="^(autocomplete|search)$"),
    limit: int = Query(default=10, ge=1, le=20),
    service: RoutingService = Depends(routing_service_dep),
) -> dict:
    return await service.geocode(query=q, mode=mode, limit=limit)


@router.post("/leg")
@router.post("/leg/")
async def route_leg(
    payload: LegRequest,
    service: RoutingService = Depends(routing_service_dep),
) -> dict:
    leg = await service.get_leg(
        lat1=payload.lat1,
        lng1=payload.lng1,
        lat2=payload.lat2,
        lng2=payload.lng2,
        origin_name=payload.origin_name,
        dest_name=payload.dest_name,
        alternatives=payload.alternatives,
    )
    if not leg.success:
        raise HTTPException(
            status_code=503,
            detail={
                "error_code": "ROUTING_UNAVAILABLE",
                "message": leg.error or "Road routing service unavailable. Please enter manual distance.",
                "origin_name": leg.origin,
                "dest_name": leg.destination,
            },
        )
    return leg.to_dict()


@router.post("/multi")
@router.post("/multi/")
async def multi_route(
    payload: MultiRouteRequest,
    service: RoutingService = Depends(routing_service_dep),
) -> dict:
    stops_dicts = [s.model_dump() for s in payload.stops]
    return await service.calculate_multi_route(
        stops=stops_dicts,
        include_return=payload.include_return,
        manual_overrides=payload.manual_overrides,
    )


@router.post("/optimize")
@router.post("/optimize/")
async def optimize_route(
    payload: OptimizeRouteRequest,
    service: RoutingService = Depends(routing_service_dep),
) -> dict:
    """Suggests an optimized visiting order via OSRM table service (never alters input automatically)."""
    stops_dicts = [s.model_dump() for s in payload.stops]
    return await service.suggest_optimized_order(
        stops=stops_dicts,
        include_return=payload.include_return,
    )
