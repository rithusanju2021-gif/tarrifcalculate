"""RoutingService facade (v3.1) with provider abstraction, dedup, caching, and stop optimization.

Upgrades:
  - AUD-016: Shared AsyncClient lifecycle helper (`close()`).
  - AUD-019: 2-opt refinement now runs for one-way routes too (fixing start index 0 & end index n-1).
  - AUD-022: geocode() strictly honors requested `limit` (`combined[:limit]`).
"""

from __future__ import annotations

import asyncio
from datetime import datetime, timezone
from typing import Any
import httpx

from app.config import Settings, get_settings
from app.core.location_engine.destinations import search_local_destinations
from .base import GeoResult, GeocodingProvider, LegResult, RoutingProvider
from .cache import TTLCache
from .osrm_provider import OSRMRoutingProvider
from .throttle import AsyncHostThrottler


def _round_coord(val: float) -> str:
    return f"{float(val):.4f}"


def _path_distance_km(order: list[int], matrix: list[list[float | None]], include_return: bool) -> float | None:
    total = 0.0
    for i in range(len(order) - 1):
        d = matrix[order[i]][order[i + 1]]
        if d is None:
            return None
        total += d
    if include_return and len(order) >= 2:
        d = matrix[order[-1]][order[0]]
        if d is None:
            return None
        total += d
    return round(total, 2)


def _two_opt(order: list[int], matrix: list[list[float | None]], include_return: bool, start_i: int, end_j_exclusive: int) -> list[int]:
    best = list(order)
    best_dist = _path_distance_km(best, matrix, include_return=include_return)
    if best_dist is None:
        return best
    improved = True
    while improved:
        improved = False
        for i in range(start_i, end_j_exclusive - 1):
            for j in range(i + 1, end_j_exclusive):
                cand = best[:i] + list(reversed(best[i : j + 1])) + best[j + 1 :]
                cand_dist = _path_distance_km(cand, matrix, include_return=include_return)
                if cand_dist is not None and cand_dist + 0.01 < best_dist:
                    best = cand
                    best_dist = cand_dist
                    improved = True
    return best


def solve_stop_order(matrix: list[list[float | None]], include_return: bool = True) -> list[int] | None:
    """Nearest-Neighbor + 2-opt heuristic over a REAL road-distance matrix.
      - Round-trip (include_return=True): fixes start index 0, optimizes 1..n-1.
      - One-way (include_return=False): fixes start index 0 AND final destination n-1, optimizes 1..n-2.
    """
    n = len(matrix)
    if n < 3:
        return list(range(n))

    if include_return:
        unvisited = set(range(1, n))
        order = [0]
        while unvisited:
            curr = order[-1]
            candidates = [(matrix[curr][nxt], nxt) for nxt in unvisited if matrix[curr][nxt] is not None]
            if not candidates:
                return None
            _, best_next = min(candidates, key=lambda x: x[0])
            order.append(best_next)
            unvisited.remove(best_next)
        return _two_opt(order, matrix, include_return=True, start_i=1, end_j_exclusive=n)

    if n <= 3:
        return list(range(n))
    end_idx = n - 1
    unvisited = set(range(1, end_idx))
    order = [0]
    while unvisited:
        curr = order[-1]
        candidates = [(matrix[curr][nxt], nxt) for nxt in unvisited if matrix[curr][nxt] is not None]
        if not candidates:
            return None
        _, best_next = min(candidates, key=lambda x: x[0])
        order.append(best_next)
        unvisited.remove(best_next)
    order.append(end_idx)
    return _two_opt(order, matrix, include_return=False, start_i=1, end_j_exclusive=end_idx)


class RoutingService:
    def __init__(
        self,
        settings: Settings | None = None,
        routing_provider: RoutingProvider | None = None,
        geocoding_provider: GeocodingProvider | None = None,
    ) -> None:
        self.settings = settings or get_settings()
        self.throttler = AsyncHostThrottler(self.settings.upstream_min_interval_seconds)
        self.route_cache = TTLCache(
            ttl_seconds=self.settings.cache_ttl_seconds,
            max_entries=self.settings.cache_max_entries,
        )
        self.geo_cache = TTLCache(
            ttl_seconds=self.settings.cache_ttl_seconds,
            max_entries=self.settings.cache_max_entries,
        )
        self._inflight_legs: dict[str, asyncio.Task[LegResult]] = {}
        self._shared_client: httpx.AsyncClient | None = None

        if routing_provider is None or geocoding_provider is None:
            self._shared_client = httpx.AsyncClient(
                timeout=httpx.Timeout(connect=5.0, read=self.settings.upstream_timeout_seconds, write=5.0, pool=5.0)
            )
        self.routing_provider = routing_provider or self._build_routing_provider()
        self.geocoding_provider = geocoding_provider or self._build_geocoding_provider()

    def _build_routing_provider(self) -> RoutingProvider:
        return OSRMRoutingProvider(
            base_url=self.settings.osrm_base_url,
            timeout_seconds=self.settings.upstream_timeout_seconds,
            user_agent=self.settings.nominatim_user_agent,
            throttler=self.throttler,
            client=self._shared_client,
        )

    def _build_geocoding_provider(self) -> GeocodingProvider:
        from app.core.location_engine.nominatim_provider import NominatimGeocodingProvider

        return NominatimGeocodingProvider(
            base_url=self.settings.nominatim_base_url,
            user_agent=self.settings.nominatim_user_agent,
            timeout_seconds=self.settings.upstream_timeout_seconds,
            throttler=self.throttler,
            client=self._shared_client,
        )

    async def close(self) -> None:
        if self._shared_client is not None:
            await self._shared_client.aclose()
            self._shared_client = None

    async def geocode(self, query: str, mode: str = "autocomplete", limit: int = 10) -> dict[str, Any]:
        q = (query or "").strip()
        effective_limit = min(max(1, int(limit)), 20)
        local_matches = search_local_destinations(q, limit=effective_limit)
        if not q or mode != "search":
            return {
                "query": q,
                "mode": "autocomplete",
                "provider": "local_catalog",
                "results": local_matches,
                "nominatim_called": False,
            }

        cache_key = f"geo:{q.lower()}:{effective_limit}"
        cached = self.geo_cache.get(cache_key)
        if cached is not None:
            return {
                "query": q,
                "mode": "search",
                "provider": self.geocoding_provider.provider_name,
                "results": cached,
                "nominatim_called": False,
                "cached": True,
            }

        remote_results: list[GeoResult] = await self.geocoding_provider.search(q, limit=effective_limit)
        combined: list[dict[str, Any]] = list(local_matches)
        for item in remote_results:
            is_dup = any(
                (r["name"].strip().lower() == item.name.strip().lower() and r.get("state", "").lower() == item.state.lower())
                or (abs(r["lat"] - item.lat) < 0.01 and abs(r["lng"] - item.lng) < 0.01)
                for r in combined
            )
            if not is_dup:
                combined.append(item.to_dict())

        combined = combined[:effective_limit]
        if remote_results:
            self.geo_cache.set(cache_key, combined)

        return {
            "query": q,
            "mode": "search",
            "provider": self.geocoding_provider.provider_name,
            "results": combined,
            "nominatim_called": True,
            "cached": False,
        }

    async def get_leg(
        self,
        lat1: float,
        lng1: float,
        lat2: float,
        lng2: float,
        origin_name: str = "",
        dest_name: str = "",
        alternatives: bool = False,
    ) -> LegResult:
        cache_key = f"route:{_round_coord(lat1)},{_round_coord(lng1)}->{_round_coord(lat2)},{_round_coord(lng2)}:alt={int(alternatives)}"
        cached = self.route_cache.get(cache_key)
        if cached is not None:
            return LegResult(
                origin=origin_name or cached["origin"],
                destination=dest_name or cached["destination"],
                from_lat=lat1,
                from_lng=lng1,
                to_lat=lat2,
                to_lng=lng2,
                distance_km=cached["distance_km"],
                duration_min=cached["duration_min"],
                source="CACHED",
                success=True,
                alternatives=cached.get("alternatives", []),
            )

        existing_task = self._inflight_legs.get(cache_key)
        if existing_task is not None and not existing_task.done():
            res = await existing_task
            return LegResult(
                origin=origin_name or res.origin,
                destination=dest_name or res.destination,
                from_lat=lat1,
                from_lng=lng1,
                to_lat=lat2,
                to_lng=lng2,
                distance_km=res.distance_km,
                duration_min=res.duration_min,
                source="CACHED" if res.success else res.source,
                success=res.success,
                error=res.error,
                alternatives=res.alternatives,
            )

        async def _fetch() -> LegResult:
            leg = await self.routing_provider.get_driving_leg(
                lat1, lng1, lat2, lng2, origin_name=origin_name, dest_name=dest_name, alternatives=alternatives
            )
            if leg.success:
                self.route_cache.set(
                    cache_key,
                    {
                        "origin": leg.origin,
                        "destination": leg.destination,
                        "distance_km": leg.distance_km,
                        "duration_min": leg.duration_min,
                        "alternatives": leg.alternatives,
                    },
                )
            return leg

        task = asyncio.create_task(_fetch())
        self._inflight_legs[cache_key] = task
        try:
            return await task
        finally:
            self._inflight_legs.pop(cache_key, None)

    async def calculate_multi_route(
        self,
        stops: list[dict[str, Any]],
        include_return: bool = False,
        manual_overrides: dict[str, float] | None = None,
    ) -> dict[str, Any]:
        overrides = manual_overrides or {}
        pairs: list[tuple[dict[str, Any], dict[str, Any], int]] = []
        for idx in range(len(stops) - 1):
            pairs.append((stops[idx], stops[idx + 1], idx))
        if include_return and len(stops) >= 2:
            pairs.append((stops[-1], stops[0], len(stops) - 1))

        legs: list[dict[str, Any]] = []
        total_km = 0.0
        total_duration_min = 0.0
        failed_legs = 0
        sources_seen: set[str] = set()

        for from_stop, to_stop, leg_index in pairs:
            origin_name = from_stop.get("name", "Stop")
            dest_name = to_stop.get("name", "Stop")
            leg_key = f"{from_stop.get('id') or origin_name}::{to_stop.get('id') or dest_name}"
            now_iso = datetime.now(timezone.utc).isoformat()

            if leg_key in overrides:
                km = round(float(overrides[leg_key]), 2)
                dur = round(km * 1.5, 1)
                leg_dict = LegResult(
                    origin=origin_name,
                    destination=dest_name,
                    from_lat=from_stop.get("lat"),
                    from_lng=from_stop.get("lng"),
                    to_lat=to_stop.get("lat"),
                    to_lng=to_stop.get("lng"),
                    distance_km=km,
                    duration_min=dur,
                    source="MANUAL",
                    success=True,
                    calculation_status="MANUAL",
                    last_updated=now_iso,
                ).to_dict()
                leg_dict["leg_key"] = leg_key
                leg_dict["leg_index"] = leg_index
                legs.append(leg_dict)
                total_km += km
                total_duration_min += dur
                sources_seen.add("MANUAL")
                continue

            lat1, lng1 = from_stop.get("lat"), from_stop.get("lng")
            lat2, lng2 = to_stop.get("lat"), to_stop.get("lng")
            if lat1 is None or lng1 is None or lat2 is None or lng2 is None:
                leg_dict = LegResult(
                    origin=origin_name,
                    destination=dest_name,
                    from_lat=lat1,
                    from_lng=lng1,
                    to_lat=lat2,
                    to_lng=lng2,
                    distance_km=0.0,
                    duration_min=0.0,
                    source="UNAVAILABLE",
                    success=False,
                    error="Missing coordinates. Enter manual road distance or select a mapped location.",
                    calculation_status="UNAVAILABLE",
                    last_updated=now_iso,
                ).to_dict()
                leg_dict["leg_key"] = leg_key
                leg_dict["leg_index"] = leg_index
                legs.append(leg_dict)
                failed_legs += 1
                sources_seen.add("UNAVAILABLE")
                continue

            res = await self.get_leg(lat1, lng1, lat2, lng2, origin_name=origin_name, dest_name=dest_name)
            res.last_updated = now_iso
            res.calculation_status = "CALCULATED" if res.success else "UNAVAILABLE"
            leg_dict = res.to_dict()
            leg_dict["leg_key"] = leg_key
            leg_dict["leg_index"] = leg_index
            legs.append(leg_dict)
            if res.success:
                total_km += res.distance_km
                total_duration_min += res.duration_min
            else:
                failed_legs += 1
            sources_seen.add(res.source)

        if failed_legs == len(legs) and legs:
            overall_source = "UNAVAILABLE"
        elif failed_legs > 0:
            overall_source = "PARTIAL"
        elif len(sources_seen) == 1:
            overall_source = next(iter(sources_seen))
        else:
            overall_source = "MIXED"

        return {
            "legs": legs,
            "total_km": round(total_km, 2),
            "total_duration_min": round(total_duration_min, 1),
            "source": overall_source,
            "has_error": failed_legs > 0,
            "all_succeeded": failed_legs == 0 and len(legs) > 0,
            "failed_legs_count": failed_legs,
            "legs_count": len(legs),
            "provider": self.routing_provider.provider_name,
        }

    async def suggest_optimized_order(
        self,
        stops: list[dict[str, Any]],
        include_return: bool = True,
    ) -> dict[str, Any]:
        if len(stops) < 3:
            return {
                "available": False,
                "reason": "At least 3 stops with valid coordinates are required to suggest an optimized order.",
            }
        coords: list[tuple[float, float]] = []
        for s in stops:
            if s.get("lat") is None or s.get("lng") is None:
                return {
                    "available": False,
                    "reason": f"Stop '{s.get('name', 'Stop')}' is missing coordinates. Optimization requires coordinates for every stop.",
                }
            coords.append((float(s["lat"]), float(s["lng"])))

        matrix_data = await self.routing_provider.get_distance_matrix(coords)
        if not matrix_data or not matrix_data.get("distances_km"):
            return {
                "available": False,
                "reason": "OSRM table service is currently unavailable. Your entered stop order is preserved.",
            }

        dist_matrix = matrix_data["distances_km"]
        original_order = list(range(len(stops)))
        original_km = _path_distance_km(original_order, dist_matrix, include_return)
        suggested_order = solve_stop_order(dist_matrix, include_return)
        if suggested_order is None or original_km is None:
            return {
                "available": False,
                "reason": "Could not build a complete road matrix for these stops. Your entered order is preserved.",
            }
        suggested_km = _path_distance_km(suggested_order, dist_matrix, include_return)
        if suggested_km is None:
            return {"available": False, "reason": "Incomplete road matrix returned."}

        saved_km = round(max(0.0, original_km - suggested_km), 2)
        return {
            "available": True,
            "is_already_optimal": suggested_order == original_order or saved_km < 0.5,
            "original_km": original_km,
            "suggested_km": suggested_km,
            "saved_km": saved_km,
            "suggested_stops": [stops[i] for i in suggested_order],
            "suggested_indices": suggested_order,
            "provider": f"{self.routing_provider.provider_name}_table",
        }

    def cache_stats(self) -> dict[str, Any]:
        return {
            "routes": self.route_cache.stats(),
            "geocoding": self.geo_cache.stats(),
        }


_routing_service_instance: RoutingService | None = None


def get_routing_service() -> RoutingService:
    global _routing_service_instance
    if _routing_service_instance is None:
        _routing_service_instance = RoutingService(get_settings())
    return _routing_service_instance
