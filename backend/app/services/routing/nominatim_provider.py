"""Nominatim geocoding provider (explicit search ONLY — strictly respects OSM usage policy)."""

from __future__ import annotations

import logging
import httpx

from .base import GeoResult, GeocodingProvider
from .throttle import AsyncHostThrottler

logger = logging.getLogger(__name__)


class NominatimGeocodingProvider(GeocodingProvider):
    """
    OpenStreetMap Nominatim provider.
    Policy compliance:
      - NEVER called for search-as-you-type autocomplete; only explicit search actions.
      - Enforces >= 1.1s minimum interval globally via AsyncHostThrottler.
      - Always sends identifying User-Agent header.
      - Always cached via TTLCache in RoutingService.
    """

    provider_name = "nominatim"

    def __init__(
        self,
        base_url: str,
        user_agent: str,
        timeout_seconds: float = 8.0,
        throttler: AsyncHostThrottler | None = None,
    ) -> None:
        self.base_url = base_url.rstrip("/")
        self.user_agent = user_agent
        self.timeout_seconds = timeout_seconds
        self.throttler = throttler or AsyncHostThrottler(1.1)

    async def search(self, query: str, limit: int = 8) -> list[GeoResult]:
        q = (query or "").strip()
        if not q:
            return []

        await self.throttler.wait("nominatim")

        url = f"{self.base_url}/search"
        params = {
            "q": q,
            "format": "jsonv2",
            "countrycodes": "in",
            "addressdetails": 1,
            "limit": min(max(1, limit), 10),
        }
        headers = {
            "User-Agent": self.user_agent,
            "Accept": "application/json",
            "Accept-Language": "en",
        }

        try:
            async with httpx.AsyncClient(timeout=self.timeout_seconds) as client:
                resp = await client.get(url, params=params, headers=headers)
            if resp.status_code != 200:
                logger.warning("Nominatim returned HTTP %s for query '%s'", resp.status_code, q)
                return []
            payload = resp.json()
            if not isinstance(payload, list):
                return []
            results: list[GeoResult] = []
            for item in payload:
                try:
                    lat = float(item["lat"])
                    lng = float(item["lon"])
                except (KeyError, ValueError, TypeError):
                    continue
                addr = item.get("address") or {}
                name = (
                    item.get("name")
                    or addr.get("city")
                    or addr.get("town")
                    or addr.get("village")
                    or addr.get("suburb")
                    or q
                )
                state = addr.get("state") or "India"
                results.append(
                    GeoResult(
                        display_name=item.get("display_name") or f"{name}, {state}, India",
                        name=str(name),
                        state=str(state),
                        lat=lat,
                        lng=lng,
                        source="NOMINATIM",
                        category=str(item.get("type") or "").replace("_", " ").title(),
                    )
                )
            return results
        except httpx.TimeoutException:
            logger.warning("Nominatim timed out for query '%s'", q)
            return []
        except Exception as exc:
            logger.warning("Nominatim search failed for '%s': %s", q, exc)
            return []
