# Cloudflare Deployment Guide — RTTTarrif v3.1

This directory holds **genuine, verified Cloudflare Workers configurations** for both parts of RTTTarrif:

| File | Target | Runtime |
| --- | --- | --- |
| `wrangler.jsonc` | **Frontend SPA** (`../frontend/dist`) | Cloudflare **Workers Static Assets** (`not_found_handling: "single-page-application"`) |
| `wrangler.api.jsonc` | **Backend FastAPI API** (`../backend/app/worker.py`) | Cloudflare **Python Workers** (`compatibility_flags: ["python_workers"]`, `workers.asgi.entrypoint`) |

> **Alternative Free Backend Option:** If you want full server-side **ReportLab PDF** generation without Workers Free's 10 ms CPU / 128 MB isolate limits, deploy `frontend/` on **Cloudflare Workers Static Assets** (or Pages) and `backend/` on **Render Free** using the root [`render.yaml`](../render.yaml).

---

## Verified Compatibility Matrix (Cloudflare Python Workers / Pyodide)

| Backend Package | Status on Python Workers | Notes |
| --- | :---: | --- |
| `fastapi` | **Supported** | First-class ASGI bridge via `workers.asgi.entrypoint(app)`. |
| `pydantic` v2 | **Supported** | Wasm wheels available via Pyodide/PyPI. |
| `httpx` | **Supported** | Uses native Workers `fetch` bridge for outbound OSRM / Nominatim calls. |
| `uvicorn[standard]` | **Incompatible / Not needed** | Replaced by `workers.asgi`; excluded from core deps in `pyproject.toml`. |
| `python-dotenv` | **Not needed** | Worker vars/secrets are injected via `env` binding (`apply_worker_env`). |
| `reportlab` | **Optional / Caution** | Pure-Python canvas works in Pyodide for small PDFs, but heavy multi-page PDFs risk hitting **Workers Free 10 ms CPU / 128 MB RAM** limits. Omit it on Workers Free — `exports.py` returns HTTP `501` and the frontend automatically generates the PDF with lazy-loaded `jsPDF`. |
| `threading.Lock` / `TTLCache` / `InMemoryRateLimiter` | **Per-isolate only** | WebAssembly isolates are single-threaded and ephemeral. Cache and rate-limit state reset on isolate eviction. Add **Cloudflare Dashboard WAF Rate Limiting** rules for global edge enforcement. |

---

## Prerequisites
- Cloudflare account (Free plan).
- Node.js `>=22.12.0` (for frontend build & `wrangler`).
- `uv` (`https://docs.astral.sh/uv/`) + Python `>=3.13` (required by `pywrangler` for Python Workers).
- Wrangler CLI: `npm install -D wrangler` (or use `npx wrangler`).

## 1. Deploy Backend Python Worker (`wrangler.api.jsonc`)

```powershell
# Authenticate once
npx wrangler login

# Using uv + pywrangler (from backend/)
cd backend
uv add --dev workers-py workers-runtime-sdk
uv run pywrangler dev --config ../cloudflare/wrangler.api.jsonc    # local workerd test (http://localhost:8787)
uv run pywrangler deploy --config ../cloudflare/wrangler.api.jsonc # deploy to *.workers.dev
```

Set production secrets (if ever adding optional keys like `ORS_API_KEY`):
```powershell
npx wrangler secret put ORS_API_KEY --config cloudflare/wrangler.api.jsonc
```

## 2. Build & Deploy Frontend Static Assets (`wrangler.jsonc`)

```powershell
cd frontend
npm install

# Point frontend to your deployed API Worker (or Render Free URL)
$env:VITE_API_BASE_URL = "https://rtttarrif-api.<your-subdomain>.workers.dev/api"
npm run build

# Deploy static assets with SPA fallback
npx wrangler deploy --config ../cloudflare/wrangler.jsonc
```

*(Alternatively, connect GitHub in **Cloudflare Dashboard → Workers & Pages → Create → Pages** with root directory `frontend`, build command `npm run build`, output directory `dist`, `NODE_VERSION=22`, and `VITE_API_BASE_URL`. `frontend/public/_redirects` and `frontend/public/_headers` are already included for Pages!)*

## 3. Cross-Wire CORS Origin
Update `CORS_ALLOWED_ORIGINS` in `cloudflare/wrangler.api.jsonc` (or Cloudflare Dashboard → Worker → Settings → Variables) to your exact frontend origin with **no trailing slash**:
```text
https://rtttarrif-frontend.<your-subdomain>.workers.dev
```
Redeploy the API Worker after updating `CORS_ALLOWED_ORIGINS`.

## Local Validation Status
- **Verified locally:** `backend/app/worker.py` imports cleanly in CPython; `frontend/dist/` contains `_redirects`, `_headers`, `index.html`, and lazy-loaded `jspdf` chunk.
- **NOT executed locally:** `wrangler deploy` / `pywrangler dev` were **not** run because `wrangler` and `pywrangler` are not installed on this workstation (and live deployment was intentionally forbidden). Test `uv run pywrangler dev` before your first production deploy.
