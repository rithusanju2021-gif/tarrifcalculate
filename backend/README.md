# Backend — RTTTarrif v3.2 (Render + FastAPI + Pydantic v2)

Stateless Python **FastAPI** REST API configured for **Render Python Web Service** (`Root Directory: backend`).

## Key Capabilities
- **Production Startup Validation:** Validates URL schemes and forbids wildcard `*` / overbroad `CORS_ALLOWED_ORIGIN_REGEX` (like `.*`) when `APP_ENV=production`.
- **Scoped Vercel Preview CORS:** Supports exact `CORS_ALLOWED_ORIGINS` plus optional `CORS_ALLOWED_ORIGIN_REGEX` strictly scoped to your project's preview domain.
- **Security & Observability:** LRU-bounded sliding-window rate limiter, proxy-safe IP resolution (`TRUST_PROXY_HEADERS=true` on Render), `128 KB` body cap (`HTTP 413`), `96 KB` `details` cap (`HTTP 422`), HSTS in production, structured request timing logs (no PII/secrets), and `/docs` disabled in production.
- **Exact Math & Reliable Routing:** Pure `Decimal` tariff engine (`ROUND_HALF_UP`), pooled `httpx.AsyncClient` with transient retry, 2-opt stop ordering (round-trip & one-way), `TTLCache` expiry sweep, and ReportLab PDF export.

## Local Setup (inside `backend/`)
```powershell
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
pytest -v   # 31 tests
```

## Render Settings
- **Root Directory:** `backend`
- **Build Command:** `pip install -r requirements.txt`
- **Start Command:** `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
- **Health Check Path:** `/api/health`
- **Blueprints:** Root [`render.yaml`](../render.yaml) (monorepo `rootDir: backend`) and [`backend/render.yaml`](render.yaml).
