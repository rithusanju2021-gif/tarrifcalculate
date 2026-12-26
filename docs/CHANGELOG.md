# Changelog — RTTTarrif

## v3.2.0 — 2026-12-26 (Vercel + Render Production Upgrade)
**Pre-upgrade backup:** `rtttarrif_v3_1_pre_vercel_render_backup.zip` (`119` files, `225,871` bytes, stored outside repo)

### Added
- `frontend/vercel.json` for `Root Directory = frontend` (Vite SPA rewrites, immutable `/assets/*` caching, security headers).
- `backend/render.yaml` (backend-scoped Blueprint) + updated monorepo root `render.yaml` (`CORS_ALLOWED_ORIGIN_REGEX`, `APP_VERSION=3.2.0`, `TRUST_PROXY_HEADERS=true`).
- `frontend/src/utils/apiUrl.js` (`normalizeApiBaseUrl`) so `VITE_API_BASE_URL` works cleanly with or without `/api` suffix (`https://your-backend.onrender.com` → `.../api`).
- `frontend/src/tests/apiUrl.test.js` (7 URL normalization assertions).
- Scoped `CORS_ALLOWED_ORIGIN_REGEX` support in `backend/app/config.py` & `main.py` for approved Vercel Preview deployments (rejects overbroad `.*` or arbitrary domains in production).
- `Settings.validate_startup()` URL/CORS fail-fast checks inside FastAPI `lifespan` and structured request timing logs (`method path -> status (ms)`, no PII/secrets).
- Complete 7-file `docs/` suite: `PROJECT_AUDIT.md`, `ARCHITECTURE.md`, `API_DOCUMENTATION.md`, `DEPLOYMENT.md`, `SECURITY.md`, `TESTING.md`, `CHANGELOG.md`.

### Changed
- **Route-level lazy loading (`frontend/src/App.jsx`):** `OneDayTripPage`, `MultiDayTourPage`, `VehiclesPage`, `TariffSettingsPage`, and `SessionHistoryPage` now load via `React.lazy` + `<Suspense>`, cutting the initial app chunk from **`258.82 kB` → `63.26 kB` (`18.14 kB` gzip)** and eliminating Vite build warnings!
- **Render Free cold-start resilience (`useBackendHealth.js`):** Auto-retries up to 2 times (`12s` delay) when initial `/api/health` returns `sleeping`; API timeout raised from `12s` to `15s`.
- **CustomerInfoCard validation & accessibility:** Added non-blocking inline warnings for `return_date < pickup_date` and `passengers > vehicle.seating_capacity`, plus `htmlFor`/`id` bindings.
- Updated `frontend/package.json` (`engines.node >= 20.19.0`, version `3.2.0`), `frontend/.env.example`, `backend/.env.example`, root `README.md`, `frontend/README.md`, and `backend/README.md` for **Vercel + Render + Private GitHub**.
- Preserved `cloudflare/` configs and `backend/app/worker.py` untouched as an optional archived alternative.

### Verified
- Backend `pytest`: **31 passed, 2 warnings**
- Frontend `npm test`: **20 passed, 0 failed**
- Frontend `oxlint`: **0 errors, 0 warnings**
- Frontend `npm run build`: **Passed** (`551ms`, zero Vite warnings)
- Catalog parity: **102 === 102**
- Live `APP_ENV=production` `uvicorn` smoke test: `/api/health` → `200` (scoped preview `ACAO` + HSTS), `/docs` → `404`

---

## v3.1.0 — 2026-12-26 (Modular Refactor & Independent Audit Fixes)
- Reorganized repo cleanly into `frontend/`, `backend/`, `cloudflare/`, `scripts/`, and `docs/`.
- Fixed all 5 `HIGH` and key `MEDIUM`/`LOW` issues (`AUD-001`–`AUD-031`), including multi-day halt coordinate corruption, `0 → 250` reload overwrite, multi-day export breakdowns, 2-decimal KM precision, `X-Forwarded-For` bypass, LRU rate limiter, `128 KB` body cap, `LocationInput` mobile dropdown anchoring, lazy `jsPDF`, pooled `httpx.AsyncClient`, one-way 2-opt, Nominatim `district`, and `location_engine` ↔ `distance_engine` circular import.

## v3.0.0 — 2026-12-26 (Exact Precision, Routing Reliability & Responsive Upgrade)
- Upgraded Python (`Decimal`) and JS (`BigInt` integer paise) engines with shared `parity_cases.json` and Indian Lakh/Crore formatting, 102-entry South India catalog, OSRM table stop optimization, vehicle compare/duplicate, and `QuotationPreviewModal`.

## v2.0.0 — 2026-12-26 (Stateless FastAPI Migration)
- Migrated legacy Django + DB backend to stateless Python FastAPI + Pydantic v2 + ReportLab PDF + browser `localStorage`/`sessionStorage`.
