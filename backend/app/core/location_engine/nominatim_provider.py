"""Nominatim geocoding provider (explicit search ONLY — strictly respects OSM usage policy).

v3.1 fix (AUD-020): Extracts district (state_district / county / city_district) for disambiguation.
v3.1 perf (AUD-016): Supports reusable httpx.AsyncClient injection for connection pooling.
"""

from __future__ import annotations

import logging
import httpx

from app.core.distance_engine.base import GeoResult, GeocodingProvider
from app.core.distance_engine.throttle import AsyncHostThrottler

logger = logging.getLogger(__name__)


class NominatimGeocodingProvider(GeocodingProvider):
    provider_name = "nominatim"

    def __init__(
        self,
        base_url: str,
        user_agent: str,
        timeout_seconds: float = 8.0,
        throttler: AsyncHostThrottler | None = None,
        client: httpx.AsyncClient | None = None,
    ) -> None:
        self.base_url = base_url.rstrip("/")
        self.user_agent = user_agent
        self.timeout_seconds = timeout_seconds
        self.throttler = throttler or AsyncHostThrottler(1.1)
        self._client = client

    async def _get(self, url: str, params: dict, headers: dict) -> httpx.Response:
        if self._client is not None:
            return await self._client.get(url, params=params, headers=headers, timeout=self.timeout_seconds)
        async with httpx.AsyncClient(timeout=self.timeout_seconds) as client:
            return await client.get(url, params=params, headers=headers)

    async def search(self, query: str, limit: int = 8, country_codes: str | None = None) -> list[GeoResult]:
        q = (query or "").strip()
        if not q:
            return []

        await self.throttler.wait("nominatim")

        url = f"{self.base_url}/search"
        params = {
            "q": q,
            "format": "jsonv2",
            "addressdetails": 1,
            "limit": min(max(1, limit), 10),
        }
        if country_codes:
            params["countrycodes"] = country_codes
        headers = {
            "User-Agent": self.user_agent,
            "Accept": "application/json",
            "Accept-Language": "en",
        }

        try:
            resp = await self._get(url, params=params, headers=headers)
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
                district = (
                    addr.get("state_district")
                    or addr.get("county")
                    or addr.get("city_district")
                    or addr.get("district")
                    or ""
                )
                country = addr.get("country") or ""
                state = addr.get("state") or addr.get("region") or ""
                place_id = str(item.get("place_id") or "")
                fallback_display = ", ".join(p for p in [str(name), str(state), str(country)] if p)
                results.append(
                    GeoResult(
                        display_name=item.get("display_name") or fallback_display or str(name),
                        name=str(name),
                        district=str(district),
                        state=str(state),
                        country=str(country),
                        place_id=place_id,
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
