"""Domain models (stateless application — no ORM / permanent database required)."""

from app.core.distance_engine.base import GeoResult, LegResult

__all__ = ["GeoResult", "LegResult"]
