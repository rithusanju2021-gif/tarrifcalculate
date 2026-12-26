"""OSRM driving route & table provider (v3.1) — strict road distances only.

Upgrades:
  - AUD-016: Accepts reusable httpx.AsyncClient for TLS connection pooling.
  - AUD-018: Adds single bounded retry on transient TimeoutException / ConnectError
             in both get_driving_leg() and get_distance_matrix().
  - Never substitutes straight-line / Haversine distance on failure.
"""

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
        user_agent: str = "RithishToursTariffCalculator/3.1",
        throttler: AsyncHostThrottler | None = None,
        client: httpx.AsyncClient | None = None,
    ) -> None:
        self.base_url = base_url.rstrip("/")
        self.timeout_seconds = timeout_seconds
        self.user_agent = user_agent
        self.throttler = throttler or AsyncHostThrottler(1.1)
        self._client = client

    async def _get(self, url: str, params: dict, headers: dict, timeout: httpx.Timeout) -> httpx.Response:
        if self._client is not None:
            return await self._client.get(url, params=params, headers=headers, timeout=timeout)
        async with httpx.AsyncClient(timeout=timeout) as client:
            return await client.get(url, params=params, headers=headers)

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
                resp = await self._get(url, params=params, headers=headers, timeout=timeout)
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
            except (httpx.TimeoutException, httpx.ConnectError) as exc:
                last_error = (
                    "Routing service timed out. Please retry or enter manual road distance."
                    if isinstance(exc, httpx.TimeoutException)
                    else "Unable to reach road routing service. Please retry or enter manual distance."
                )
                logger.warning("OSRM transient error (attempt %d) for %s -> %s: %s", attempt + 1, origin_name, dest_name, exc)
                if attempt == 0:
                    await asyncio.sleep(0.35)
                    continue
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

        for attempt in range(2):
            await self.throttler.wait("osrm")
            try:
                resp = await self._get(url, params=params, headers=headers, timeout=timeout)
                if resp.status_code in (502, 503, 504) and attempt == 0:
                    await asyncio.sleep(0.35)
                    continue
                if resp.status_code != 200:
                    logger.warning("OSRM table returned HTTP %s", resp.status_code)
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
            except (httpx.TimeoutException, httpx.ConnectError) as exc:
                logger.warning("OSRM table transient error (attempt %d): %s", attempt + 1, exc)
                if attempt == 0:
                    await asyncio.sleep(0.35)
                    continue
                return None
            except Exception as exc:
                logger.warning("OSRM table request failed: %s", exc)
                return None
        return None
