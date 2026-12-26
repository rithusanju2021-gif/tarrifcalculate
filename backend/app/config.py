"""Environment-driven application configuration."""

from functools import lru_cache
import os
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")


def _parse_csv(raw: str) -> list[str]:
    return [item.strip().rstrip("/") for item in raw.split(",") if item.strip()]


class Settings:
    def __init__(self) -> None:
        self.app_name: str = "Rithish Tours & Travels — Vehicle Distance & Tour Tariff Calculator API"
        self.app_env: str = os.environ.get("APP_ENV", "development").strip().lower()
        self.app_version: str = os.environ.get("APP_VERSION", "3.0.0").strip()

        raw_origins = os.environ.get(
            "CORS_ALLOWED_ORIGINS",
            "http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,http://127.0.0.1:4173",
        )
        self.cors_allowed_origins: list[str] = _parse_csv(raw_origins)

        # Never allow wildcard CORS in production
        if self.app_env == "production" and "*" in self.cors_allowed_origins:
            raise RuntimeError("Wildcard CORS origin '*' is forbidden when APP_ENV=production.")

        # Replaceable routing & geocoding provider settings
        self.routing_provider: str = os.environ.get("ROUTING_PROVIDER", "osrm").strip().lower()
        self.osrm_base_url: str = os.environ.get("OSRM_BASE_URL", "https://router.project-osrm.org").rstrip("/")

        self.geocoding_provider: str = os.environ.get("GEOCODING_PROVIDER", "nominatim").strip().lower()
        self.nominatim_base_url: str = os.environ.get(
            "NOMINATIM_BASE_URL", "https://nominatim.openstreetmap.org"
        ).rstrip("/")
        self.nominatim_user_agent: str = os.environ.get(
            "NOMINATIM_USER_AGENT",
            "RithishToursTariffCalculator/2.0 (contact: support@rithishtoursandtravels.in)",
        ).strip()

        # Optional server-side provider keys (never exposed to frontend)
        self.ors_api_key: str = os.environ.get("ORS_API_KEY", "").strip()

        self.upstream_timeout_seconds: float = max(
            1.0, float(os.environ.get("UPSTREAM_TIMEOUT_SECONDS", "8.0"))
        )
        self.upstream_min_interval_seconds: float = max(
            0.0, float(os.environ.get("UPSTREAM_MIN_INTERVAL_SECONDS", "1.1"))
        )

        # Stateless bounded in-memory cache
        self.cache_ttl_seconds: int = max(60, int(os.environ.get("CACHE_TTL_SECONDS", "86400")))
        self.cache_max_entries: int = max(50, int(os.environ.get("CACHE_MAX_ENTRIES", "2000")))

        # Per-IP API rate limiting
        self.rate_limit_per_minute: int = max(10, int(os.environ.get("RATE_LIMIT_PER_MINUTE", "120")))


@lru_cache
def get_settings() -> Settings:
    return Settings()
