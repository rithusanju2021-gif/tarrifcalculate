# Security Architecture & Controls — RTTTarrif v3.2

## Implemented Controls
- **No Secrets in Frontend / Git:** `.gitignore` blocks `.env`, `.env.*`, `frontend/.env.*`, `backend/.env.*` (except `*.example`), `*.pem`, `*.key`, `*.p12`, `*.pfx`, `secrets.*`, `.dev.vars`, `node_modules/`, `venv/`, `dist/`. Secret scan verified `0` hits.
- **Strict Production CORS:** `config.py` rejects `*` in `CORS_ALLOWED_ORIGINS`, rejects overbroad `CORS_ALLOWED_ORIGIN_REGEX` patterns (`.*`, `.+`, `^https?://`, or anything matching `https://evil.example.com`), and fails startup if neither is set when `APP_ENV=production`.
- **Safe Rate Limiting:** Sliding-window per-IP limiter (`120/min`, LRU-capped at `2000` clients with expired-key pruning). Forwarding headers (`CF-Connecting-IP`, `X-Render-Client-IP`, rightmost `X-Forwarded-For` hop) are ignored unless `TRUST_PROXY_HEADERS=true`.
- **Payload & Schema Bounds:** ASGI middleware enforces `128 KB` max request body (`HTTP 413`); Pydantic v2 enforces `96 KB` max on `details` JSON, finite numeric bounds, typed `RouteStop` lists, max `60` `manual_overrides` (no silent truncation), and control-char stripping.
- **PDF & Output Safety:** ReportLab XML escapes all user input via `xml.sax.saxutils.escape`, sanitizes download filenames, and converts `₹` to `Rs.` safely. WhatsApp links use `encodeURIComponent` and `noopener,noreferrer`.
- **Transport & Browser Headers:** Both `frontend/vercel.json` and FastAPI middleware apply `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy`. FastAPI adds `Strict-Transport-Security` when `APP_ENV=production`.
- **No Debug / Docs Leakage in Production:** `APP_DEBUG` is forced `false` and `/docs` + `/redoc` return `404` when `APP_ENV=production`. Unhandled exceptions log internally and return generic `INTERNAL_ERROR` JSON.
- **Safe Client Backups:** JSON import enforces `<= 1 MB` file size, strict schema validation (`<= 200` vehicles, enums, types, ranges), and explicit overwrite confirmation.

## Honest Residual Risks
- Public stateless API has **no authentication** (intentional no-DB requirement). Keep rate limiting active and monitor Render Free usage logs.
- `pip-audit` has not been executed locally (not installed). Run `pip-audit` on a clean venv prior to high-risk launches.
- In-memory rate limits reset on Render Free restarts/sleeps.
