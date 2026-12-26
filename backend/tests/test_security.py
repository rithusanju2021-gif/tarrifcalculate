"""Security & production-config regression tests (v3.2 — Vercel + Render)."""

from __future__ import annotations

import os
import pytest
from fastapi.testclient import TestClient

from app.config import get_settings
from app.core.security import InMemoryRateLimiter
from app.main import create_app


def _clear_env(*keys: str) -> None:
    for k in keys:
        os.environ.pop(k, None)
    get_settings.cache_clear()


def test_rate_limiter_blocks_xff_spoofing_when_untrusted():
    os.environ["TRUST_PROXY_HEADERS"] = "false"
    os.environ["RATE_LIMIT_PER_MINUTE"] = "12"
    get_settings.cache_clear()
    try:
        client = TestClient(create_app())
        for _ in range(12):
            assert client.get("/api/vehicles/defaults").status_code == 200
        blocked = client.get("/api/vehicles/defaults", headers={"X-Forwarded-For": "1.2.3.4"})
        assert blocked.status_code == 429
        assert blocked.json()["error_code"] == "RATE_LIMITED"
    finally:
        _clear_env("TRUST_PROXY_HEADERS", "RATE_LIMIT_PER_MINUTE")


def test_rate_limiter_lru_evicts_clients():
    rl = InMemoryRateLimiter(limit_per_minute=10, max_clients=100)
    for i in range(250):
        ok, _ = rl.allow(f"10.0.0.{i}")
        assert ok is True
    assert rl.tracked_clients_count() <= 100


def test_oversized_body_and_details_rejected():
    client = TestClient(create_app())
    huge_payload = {"title": "Huge", "details": {"blob": "A" * 150_000}}
    res = client.post("/api/exports/whatsapp", json=huge_payload)
    assert res.status_code == 413
    assert res.json()["error_code"] == "PAYLOAD_TOO_LARGE"

    med_payload = {"title": "Med", "details": {"blob": "B" * 105_000}}
    res2 = client.post("/api/exports/whatsapp", json=med_payload)
    assert res2.status_code == 422


def test_manual_overrides_rejects_excess_keys():
    client = TestClient(create_app())
    overrides = {f"a{i}::b{i}": 10.0 for i in range(65)}
    res = client.post(
        "/api/routing/multi",
        json={"stops": [{"name": "A", "lat": 10, "lng": 78}, {"name": "B", "lat": 11, "lng": 79}], "manual_overrides": overrides},
    )
    assert res.status_code == 422


def test_production_cors_regex_allows_scoped_vercel_preview_only():
    os.environ["APP_ENV"] = "production"
    os.environ["CORS_ALLOWED_ORIGINS"] = "https://rtt-tariff.vercel.app"
    os.environ["CORS_ALLOWED_ORIGIN_REGEX"] = r"^https://rtt-tariff(-[a-z0-9-]+)?\.vercel\.app$"
    get_settings.cache_clear()
    try:
        client = TestClient(create_app())
        ok_prod = client.get("/api/health", headers={"Origin": "https://rtt-tariff.vercel.app"})
        assert ok_prod.headers.get("access-control-allow-origin") == "https://rtt-tariff.vercel.app"

        ok_preview = client.get("/api/health", headers={"Origin": "https://rtt-tariff-git-main-abc123.vercel.app"})
        assert ok_preview.headers.get("access-control-allow-origin") == "https://rtt-tariff-git-main-abc123.vercel.app"

        evil = client.get("/api/health", headers={"Origin": "https://evil.vercel.app"})
        assert evil.headers.get("access-control-allow-origin") is None
    finally:
        _clear_env("APP_ENV", "CORS_ALLOWED_ORIGINS", "CORS_ALLOWED_ORIGIN_REGEX")


def test_production_rejects_overbroad_cors_regex_and_bad_urls():
    os.environ["APP_ENV"] = "production"
    os.environ["CORS_ALLOWED_ORIGINS"] = "https://rtt-tariff.vercel.app"
    os.environ["CORS_ALLOWED_ORIGIN_REGEX"] = ".*"
    get_settings.cache_clear()
    try:
        with pytest.raises(RuntimeError, match="Overbroad"):
            get_settings()
    finally:
        _clear_env("APP_ENV", "CORS_ALLOWED_ORIGINS", "CORS_ALLOWED_ORIGIN_REGEX")

    os.environ["APP_ENV"] = "production"
    os.environ["CORS_ALLOWED_ORIGINS"] = "https://rtt-tariff.vercel.app"
    os.environ["OSRM_BASE_URL"] = "ftp://invalid.example.com"
    get_settings.cache_clear()
    try:
        with pytest.raises(RuntimeError, match="OSRM_BASE_URL"):
            get_settings().validate_startup()
    finally:
        _clear_env("APP_ENV", "CORS_ALLOWED_ORIGINS", "OSRM_BASE_URL")
