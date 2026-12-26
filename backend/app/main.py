"""FastAPI application entrypoint (v3.2 — Render + Vercel production ready)."""

from __future__ import annotations

from contextlib import asynccontextmanager
import logging
import time

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.routes import calculator, exports, health, routing, vehicles
from app.config import get_settings
from app.core.distance_engine.service import get_routing_service
from app.core.security import (
    InMemoryRateLimiter,
    apply_security_headers,
    enforce_body_size,
    resolve_client_ip,
)

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    settings = get_settings()
    settings.validate_startup()
    yield
    await get_routing_service().close()


def create_app() -> FastAPI:
    settings = get_settings()
    is_prod = settings.app_env == "production"

    app = FastAPI(
        title=settings.app_name,
        version=settings.app_version,
        description=(
            "Stateless REST API for Rithish Tours & Travels vehicle distance routing, "
            "tariff calculation (KM-Wise & Day-Rent with Fuel/KM primary modes plus legacy "
            "backward-compatible modes), and PDF/WhatsApp quotation exports."
        ),
        debug=settings.debug,
        docs_url=None if is_prod else "/docs",
        redoc_url=None if is_prod else "/redoc",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_allowed_origins,
        allow_origin_regex=settings.cors_allowed_origin_regex or None,
        allow_credentials=False,
        allow_methods=["GET", "POST", "OPTIONS"],
        allow_headers=["Content-Type", "Accept"],
    )

    rate_limiter = InMemoryRateLimiter(
        limit_per_minute=settings.rate_limit_per_minute,
        max_clients=settings.rate_limit_max_clients,
    )

    @app.middleware("http")
    async def security_and_rate_limit(request: Request, call_next):
        start = time.perf_counter()
        path = request.url.path
        if path.startswith("/api/") and request.method != "OPTIONS":
            size_err = await enforce_body_size(request, settings.max_request_body_bytes)
            if size_err is not None:
                apply_security_headers(size_err, is_production=is_prod)
                return size_err

            if not path.startswith("/api/health"):
                client_ip = resolve_client_ip(request, settings.trust_proxy_headers)
                allowed, retry_after = rate_limiter.allow(client_ip)
                if not allowed:
                    resp = JSONResponse(
                        status_code=429,
                        content={
                            "error_code": "RATE_LIMITED",
                            "detail": "Too many requests. Please slow down and try again shortly.",
                        },
                        headers={"Retry-After": str(retry_after)},
                    )
                    apply_security_headers(resp, is_production=is_prod)
                    return resp

        response = await call_next(request)
        apply_security_headers(response, is_production=is_prod)
        if path.startswith("/api/") and not path.startswith("/api/health"):
            elapsed_ms = (time.perf_counter() - start) * 1000.0
            logger.info("%s %s -> %d (%.1fms)", request.method, path, response.status_code, elapsed_ms)
        return response

    @app.exception_handler(HTTPException)
    async def http_exception_handler(_request: Request, exc: HTTPException):
        detail = exc.detail
        if isinstance(detail, dict):
            payload = detail
        else:
            payload = {"error_code": f"HTTP_{exc.status_code}", "detail": str(detail)}
        return JSONResponse(status_code=exc.status_code, content=payload)

    @app.exception_handler(Exception)
    async def unhandled_exception_handler(request: Request, _exc: Exception):
        logger.exception("Unhandled error on %s %s", request.method, request.url.path)
        return JSONResponse(
            status_code=500,
            content={"error_code": "INTERNAL_ERROR", "detail": "Internal server error. Please try again later."},
        )

    @app.get("/", include_in_schema=False)
    async def root():
        return {
            "service": settings.app_name,
            "version": settings.app_version,
            "health": "/api/health",
        }

    app.include_router(health.router, prefix="/api")
    app.include_router(vehicles.router, prefix="/api")
    app.include_router(routing.router, prefix="/api")
    app.include_router(calculator.router, prefix="/api")
    app.include_router(exports.router, prefix="/api")

    return app


app = create_app()
