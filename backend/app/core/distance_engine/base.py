"""Abstract interfaces & normalized result models for routing and geocoding (v3.0)."""

from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import asdict, dataclass, field
from typing import Any


@dataclass
class GeoResult:
    display_name: str
    name: str
    state: str
    lat: float
    lng: float
    source: str
    district: str = ""
    category: str = ""
    place_id: str = ""
    country: str = ""

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass
class LegResult:
    origin: str
    destination: str
    from_lat: float | None
    from_lng: float | None
    to_lat: float | None
    to_lng: float | None
    distance_km: float
    duration_min: float
    source: str  # LIVE | CACHED | MANUAL | UNAVAILABLE
    success: bool
    error: str = ""
    alternatives: list[dict[str, float]] = field(default_factory=list)
    calculation_status: str = ""
    last_updated: str = ""

    def to_dict(self) -> dict[str, Any]:
        status = self.calculation_status or (
            "MANUAL" if self.source == "MANUAL" else ("CALCULATED" if self.success else "UNAVAILABLE")
        )
        return {
            "from": self.origin,
            "to": self.destination,
            "from_lat": self.from_lat,
            "from_lng": self.from_lng,
            "to_lat": self.to_lat,
            "to_lng": self.to_lng,
            "distance_km": self.distance_km,
            "duration_min": self.duration_min,
            "source": self.source,
            "success": self.success,
            "error": self.error,
            "alternatives": self.alternatives,
            "calculation_status": status,
            "last_updated": self.last_updated,
        }


class GeocodingProvider(ABC):
    provider_name: str = "base"

    @abstractmethod
    async def search(self, query: str, limit: int = 8) -> list[GeoResult]:
        """Search locations matching query."""


class RoutingProvider(ABC):
    provider_name: str = "base"

    @abstractmethod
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
        """Return real road driving distance & duration between two coordinates.
        Implementations MUST NEVER substitute straight-line distance as road distance.
        """

    async def get_distance_matrix(
        self,
        coordinates: list[tuple[float, float]],
    ) -> dict[str, Any] | None:
        """Optional road-distance & duration matrix (e.g. OSRM /table/v1/driving).
        Returns {"distances_km": [[...]], "durations_min": [[...]]} or None if unsupported/unavailable.
        """
        return None
