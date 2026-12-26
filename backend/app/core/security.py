"""Security controls: bounded per-IP rate limiter, safe proxy IP extraction & body size limits.

Fixes AUD-005 (X-Forwarded-For spoofing bypass) and AUD-006 (unbounded _hits memory & payload size).
"""

from __future__ import annotations

from collections import OrderedDict, deque
import threading
import time

from fastapi import Request
from fastapi.responses import JSONResponse


class InMemoryRateLimiter:
    """Sliding-window per-IP rate limiter with LRU cap and expired-key pruning.

    Note: In Cloudflare Python Workers, memory is per-isolate and ephemeral.
    Use Cloudflare Dashboard WAF Rate Limiting rules for global edge enforcement.
    """

    def __init__(self, limit_per_minute: int = 120, max_clients: int = 2000) -> None:
        self.limit = max(10, limit_per_minute)
        self.max_clients = max(100, max_clients)
        self.window = 60.0
        self._hits: OrderedDict[str, deque[float]] = OrderedDict()
        self._lock = threading.Lock()
        self._ops = 0

    def _prune_expired(self, cutoff: float) -> None:
        stale_keys = [k for k, dq in self._hits.items() if not dq or dq[-1] <= cutoff]
        for k in stale_keys:
            del self._hits[k]

    def allow(self, key: str) -> tuple[bool, int]:
        now = time.monotonic()
        cutoff = now - self.window
        with self._lock:
            self._ops += 1
            if self._ops % 128 == 0:
                self._prune_expired(cutoff)

            q = self._hits.get(key)
            if q is None:
                q = deque()
                self._hits[key] = q
            else:
                self._hits.move_to_end(key)

            while q and q[0] <= cutoff:
                q.popleft()

            while len(self._hits) > self.max_clients:
                self._hits.popitem(last=False)

            if len(q) >= self.limit:
                retry_after = max(1, int(self.window - (now - q[0])))
                return False, retry_after

            q.append(now)
            return True, 0

    def tracked_clients_count(self) -> int:
        with self._lock:
            return len(self._hits)


def resolve_client_ip(request: Request, trust_proxy_headers: bool) -> str:
    """Extract client IP safely.

    Only trusts forwarding headers when TRUST_PROXY_HEADERS=true (explicitly configured
    behind Cloudflare / Render reverse proxy). Prevents trivial spoofing bypass (AUD-005).
    """
    if trust_proxy_headers:
        cf_ip = request.headers.get("cf-connecting-ip", "").strip()
        if cf_ip:
            return cf_ip[:64]
        render_ip = request.headers.get("x-render-client-ip", "").strip()
        if render_ip:
            return render_ip[:64]
        forwarded = request.headers.get("x-forwarded-for", "")
        if forwarded:
            # Rightmost hop added by trusted reverse proxy (safer than client-controlled leftmost)
            parts = [p.strip() for p in forwarded.split(",") if p.strip()]
            if parts:
                return parts[-1][:64]
    return request.client.host if request.client else "unknown"


def apply_security_headers(response: JSONResponse | object, *, is_production: bool = False) -> None:
    headers = getattr(response, "headers", None)
    if headers is None:
        return
    headers["X-Content-Type-Options"] = "nosniff"
    headers["X-Frame-Options"] = "DENY"
    headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    headers["Permissions-Policy"] = "geolocation=(), microphone=(), camera=()"
    if is_production:
        headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"


async def enforce_body_size(request: Request, max_bytes: int) -> JSONResponse | None:
    """Reject oversized request bodies before JSON parsing (fixes AUD-006)."""
    if request.method in ("GET", "HEAD", "OPTIONS"):
        return None
    content_length = request.headers.get("content-length")
    if content_length:
        try:
            if int(content_length) > max_bytes:
                return JSONResponse(
                    status_code=413,
                    content={
                        "error_code": "PAYLOAD_TOO_LARGE",
                        "detail": f"Request payload exceeds maximum allowed size ({max_bytes} bytes).",
                    },
                )
        except ValueError:
            return JSONResponse(
                status_code=400,
                content={"error_code": "INVALID_CONTENT_LENGTH", "detail": "Invalid Content-Length header."},
            )
    body = await request.body()
    if len(body) > max_bytes:
        return JSONResponse(
            status_code=413,
            content={
                "error_code": "PAYLOAD_TOO_LARGE",
                "detail": f"Request payload exceeds maximum allowed size ({max_bytes} bytes).",
            },
        )
    return None
