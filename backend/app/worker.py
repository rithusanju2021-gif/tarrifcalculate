"""Cloudflare Python Workers ASGI entrypoint (requires workers-py / pywrangler runtime).

Deploy with:
    cd backend
    uv run pywrangler deploy --config ../cloudflare/wrangler.api.jsonc

Note:
    - ReportLab PDF generation is optional (`[pdf]` extra) and gracefully returns HTTP 501
      if omitted to stay safely within Cloudflare Workers Free CPU/memory limits.
    - In-memory caches & rate limits are per-isolate and ephemeral in Workers.
"""

from __future__ import annotations

from app.config import apply_worker_env
from app.main import app as fastapi_app

try:
    from workers import asgi

    @fastapi_app.middleware("http")
    async def _sync_cloudflare_env(request, call_next):
        env = request.scope.get("env")
        if env is not None:
            apply_worker_env(env)
        return await call_next(request)

    Default = asgi.entrypoint(fastapi_app)
except ImportError:
    # Allows safe import checks in standard local CPython environments without workers-runtime-sdk.
    Default = None
