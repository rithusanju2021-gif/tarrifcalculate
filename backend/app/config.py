"""Environment-driven application configuration (v3.2 — Vercel + Render ready).

Supports:
  - Local CPython / uvicorn (reads optional backend/.env via python-dotenv)
  - Render Python Web Service (reads Render dashboard environment variables)
  - Optional Cloudflare Python Workers (syncs Worker env bindings via apply_worker_env)
"""

from __future__ import annotations

from functools import lru_cache
import logging
import os
from pathlib import Path
import re

try:
    from dotenv import load_dotenv

    BASE_DIR = Path(__file__).resolve().parent.parent
    load_dotenv(BASE_DIR / ".env")
except ImportError:
    pass

logger = logging.getLogger(__name__)

_OVERBROAD_REGEX_TOKENS = (".*", ".+", "^https?://", "^https://[^/]+$")


def _parse_csv(raw: str) -> list[str]:
    return [item.strip().rstrip("/") for item in raw.split(",") if item.strip()]


def _parse_bool(raw: str | bool | None, default: bool = False) -> bool:
    if raw is None:
        return default
    if isinstance(raw, bool):
        return raw
    return str(raw).strip().lower() in ("1", "true", "yes", "on")


class Settings:
    def __init__(self) -> None:
        self.app_name: str = "Rithish Tours & Travels — Vehicle Distance & Tour Tariff Calculator API"
        self.app_env: str = os.environ.get("APP_ENV", "development").strip().lower()
        self.app_version: str = os.environ.get("APP_VERSION", "3.2.0").strip()
        self.debug: bool = _parse_bool(os.environ.get("APP_DEBUG"), default=False) and self.app_env != "production"

        raw_origins = os.environ.get(
            "CORS_ALLOWED_ORIGINS",
            "http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,http://127.0.0.1:4173",
        )
        self.cors_allowed_origins: list[str] = _parse_csv(raw_origins)
        self.cors_allowed_origin_regex: str = os.environ.get("CORS_ALLOWED_ORIGIN_REGEX", "").strip()

        # Never allow unrestricted CORS in production
        if self.app_env == "production":
            if "*" in self.cors_allowed_origins:
                raise RuntimeError("Wildcard CORS origin '*' is forbidden when APP_ENV=production.")
            if self.cors_allowed_origin_regex:
                self._validate_origin_regex(self.cors_allowed_origin_regex)

        # Replaceable routing & geocoding provider settings
        self.routing_provider: str = os.environ.get("ROUTING_PROVIDER", "osrm").strip().lower()
        self.osrm_base_url: str = os.environ.get("OSRM_BASE_URL", "https://router.project-osrm.org").rstrip("/")

        self.geocoding_provider: str = os.environ.get("GEOCODING_PROVIDER", "nominatim").strip().lower()
        self.nominatim_base_url: str = os.environ.get(
            "NOMINATIM_BASE_URL", "https://nominatim.openstreetmap.org"
        ).rstrip("/")
        self.nominatim_user_agent: str = os.environ.get(
            "NOMINATIM_USER_AGENT",
            "RithishToursTariffCalculator/3.2 (contact: support@rithishtoursandtravels.in)",
        ).strip()

        # Optional server-side provider keys (NEVER exposed to frontend)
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

        # Security controls
        self.rate_limit_per_minute: int = max(10, int(os.environ.get("RATE_LIMIT_PER_MINUTE", "120")))
        self.rate_limit_max_clients: int = max(100, int(os.environ.get("RATE_LIMIT_MAX_CLIENTS", "2000")))
        self.trust_proxy_headers: bool = _parse_bool(os.environ.get("TRUST_PROXY_HEADERS"), default=False)
        self.max_request_body_bytes: int = max(1024, int(os.environ.get("MAX_REQUEST_BODY_BYTES", "131072")))

    @staticmethod
    def _validate_origin_regex(pattern: str) -> None:
        if any(tok == pattern or (tok in (".*", ".+") and tok in pattern) for tok in _OVERBROAD_REGEX_TOKENS):
            raise RuntimeError("Overbroad CORS_ALLOWED_ORIGIN_REGEX is forbidden in production.")
        try:
            compiled = re.compile(pattern)
        except re.error as exc:
            raise RuntimeError(f"Invalid CORS_ALLOWED_ORIGIN_REGEX: {exc}") from exc
        if compiled.match("https://evil.example.com"):
            raise RuntimeError("CORS_ALLOWED_ORIGIN_REGEX must not match arbitrary domains like evil.example.com.")

    def validate_startup(self) -> None:
        """Fail fast on misconfigured upstream URLs or unsafe production settings."""
        for label, url in (("OSRM_BASE_URL", self.osrm_base_url), ("NOMINATIM_BASE_URL", self.nominatim_base_url)):
            if not (url.startswith("https://") or url.startswith("http://")):
                raise RuntimeError(f"{label} must start with http:// or https://")
        if self.app_env == "production":
            if not self.cors_allowed_origins and not self.cors_allowed_origin_regex:
                raise RuntimeError(
                    "Set CORS_ALLOWED_ORIGINS (or scoped CORS_ALLOWED_ORIGIN_REGEX) when APP_ENV=production."
                )
        logger.info(
            "Startup config verified | env=%s version=%s routing=%s geocoding=%s origins=%d regex_enabled=%s trust_proxy=%s",
            self.app_env,
            self.app_version,
            self.routing_provider,
            self.geocoding_provider,
            len(self.cors_allowed_origins),
            bool(self.cors_allowed_origin_regex),
            self.trust_proxy_headers,
        )


def apply_worker_env(env: object) -> None:
    """Copy string bindings from optional Cloudflare Workers env into os.environ."""
    keys = (
        "APP_ENV",
        "APP_VERSION",
        "APP_DEBUG",
        "CORS_ALLOWED_ORIGINS",
        "CORS_ALLOWED_ORIGIN_REGEX",
        "ROUTING_PROVIDER",
        "OSRM_BASE_URL",
        "GEOCODING_PROVIDER",
        "NOMINATIM_BASE_URL",
        "NOMINATIM_USER_AGENT",
        "ORS_API_KEY",
        "UPSTREAM_TIMEOUT_SECONDS",
        "UPSTREAM_MIN_INTERVAL_SECONDS",
        "CACHE_TTL_SECONDS",
        "CACHE_MAX_ENTRIES",
        "RATE_LIMIT_PER_MINUTE",
        "RATE_LIMIT_MAX_CLIENTS",
        "TRUST_PROXY_HEADERS",
        "MAX_REQUEST_BODY_BYTES",
    )
    changed = False
    for key in keys:
        val = getattr(env, key, None)
        if isinstance(val, str) and os.environ.get(key) != val:
            os.environ[key] = val
            changed = True
    if changed:
        get_settings.cache_clear()


@lru_cache
def get_settings() -> Settings:
    return Settings()
