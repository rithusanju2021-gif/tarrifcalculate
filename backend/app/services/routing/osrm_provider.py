"""OSRM driving route & table provider (v3.0) — strict road distances only."""

from __future__ import annotations

import asyncio
import logging
from typing import Any
import httpx

from .base import LegResult, RoutingProvider
from .throttle import AsyncHostThrottler

logger = logging.getLogger(__name__)


class OSRMRoutingProvider(RoutingProvider):
    provider_name = "osrm"

    def __init__(
        self,
        base_url: str,
        timeout_seconds: float = 8.0,
        user_agent: str = "RithishToursTariffCalculator/3.0",
        throttler: AsyncHostThrottler | None = None,
    ) -> None:
        self.base_url = base_url.rstrip("/")
        self.timeout_seconds = timeout_seconds
        self.user_agent = user_agent
        self.throttler = throttler or AsyncHostThrottler(1.1)

    async def get_driving_leg(
        self,
        lat1: float,
        lng1: float,
        lat2: float,
        lng2: float,
        origin_name: str = "",
        dest_name: str = "",
        alternatives: bool = False,
    ) -> LegResult:
        if abs(lat1 - lat2) < 0.0001 and abs(lng1 - lng2) < 0.0001:
            return LegResult(
                origin=origin_name,
                destination=dest_name,
                from_lat=lat1,
                from_lng=lng1,
                to_lat=lat2,
                to_lng=lng2,
                distance_km=0.0,
                duration_min=0.0,
                source="LIVE",
                success=True,
                alternatives=[],
            )

        url = f"{self.base_url}/route/v1/driving/{lng1:.6f},{lat1:.6f};{lng2:.6f},{lat2:.6f}"
        params = {"overview": "false", "alternatives": "true" if alternatives else "false"}
        headers = {"User-Agent": self.user_agent, "Accept": "application/json"}
        timeout = httpx.Timeout(connect=5.0, read=self.timeout_seconds, write=5.0, pool=5.0)

        last_error = "Routing service did not return a valid road route."
        for attempt in range(2):
            await self.throttler.wait("osrm")
            try:
                async with httpx.AsyncClient(timeout=timeout) as client:
                    resp = await client.get(url, params=params, headers=headers)
                if resp.status_code == 200:
                    data = resp.json()
                    if data.get("code") == "Ok" and data.get("routes"):
                        routes = data["routes"]
                        primary = routes[0]
                        alt_list = [
                            {
                                "distance_km": round(float(r.get("distance", 0.0)) / 1000.0, 2),
                                "duration_min": round(float(r.get("duration", 0.0)) / 60.0, 1),
                            }
                            for r in routes[1:3]
                        ]
                        return LegResult(
                            origin=origin_name,
                            destination=dest_name,
                            from_lat=lat1,
                            from_lng=lng1,
                            to_lat=lat2,
                            to_lng=lng2,
                            distance_km=round(float(primary.get("distance", 0.0)) / 1000.0, 2),
                            duration_min=round(float(primary.get("duration", 0.0)) / 60.0, 1),
                            source="LIVE",
                            success=True,
                            alternatives=alt_list,
                        )
                    last_error = f"OSRM could not find a drivable route ({data.get('code', 'NO_ROUTE')})."
                    break
                if resp.status_code == 429:
                    last_error = "Routing service rate limit reached (HTTP 429). Wait briefly or enter manual distance."
                    break
                if resp.status_code in (502, 503, 504) and attempt == 0:
                    last_error = f"Routing service temporarily unavailable (HTTP {resp.status_code})."
                    await asyncio.sleep(0.35)
                    continue
                last_error = f"Routing service returned HTTP {resp.status_code}."
                break
            except httpx.TimeoutException:
                last_error = "Routing service timed out. Please retry or enter manual road distance."
                logger.warning("OSRM timeout for %s -> %s", origin_name, dest_name)
                break
            except Exception as exc:
                last_error = "Unable to connect to road routing service. Please retry or enter manual distance."
                logger.warning("OSRM request failed for %s -> %s: %s", origin_name, dest_name, exc)
                break

        return LegResult(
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
            error=last_error,
        )

    async def get_distance_matrix(
        self,
        coordinates: list[tuple[float, float]],
    ) -> dict[str, Any] | None:
        """Query OSRM /table/v1/driving/ for an NxN real road distance & duration matrix."""
        if len(coordinates) < 3 or len(coordinates) > 15:
            return None

        coords_str = ";".join(f"{lng:.6f},{lat:.6f}" for lat, lng in coordinates)
        url = f"{self.base_url}/table/v1/driving/{coords_str}"
        params = {"annotations": "distance,duration"}
        headers = {"User-Agent": self.user_agent, "Accept": "application/json"}
        timeout = httpx.Timeout(connect=5.0, read=self.timeout_seconds, write=5.0, pool=5.0)

        await self.throttler.wait("osrm")
        try:
            async with httpx.AsyncClient(timeout=timeout) as client:
                resp = await client.get(url, params=params, headers=headers)
            if resp.status_code != 200:
                return None
            data = resp.json()
            if data.get("code") != "Ok" or not data.get("distances"):
                return None
            distances_km = [
                [round(float(cell) / 1000.0, 2) if cell is not None else None for cell in row]
                for row in data["distances"]
            ]
            durations_min = [
                [round(float(cell) / 60.0, 1) if cell is not None else None for cell in row]
                for row in (data.get("durations") or [])
            ]
            return {"distances_km": distances_km, "durations_min": durations_min}
        except Exception as exc:
            logger.warning("OSRM table request failed: %s", exc)
            return None
