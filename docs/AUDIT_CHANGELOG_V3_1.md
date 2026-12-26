# CHANGELOG & Refactoring Validation Report — RTTTarrif v3.1

**Date:** 2026-12-26  
**Pre-Refactor Backup:** `C:\Users\Rithish.M\.gemini\antigravity\brain\4bb7cf8b-07c7-4130-b9dc-d6ed96578107\scratch\rtttarrif_v3_pre_refactor_backup.zip` (`87 files`, `187,197 bytes`)  
**Website Protection:** `https://rithishtoursandtravels.in/` was **not** modified. No live deployment was executed.

---

## 1. What Changed (Summary)
- Separated the repository cleanly into **`frontend/`**, **`backend/`**, **`cloudflare/`**, **`scripts/`**, and **`docs/`**.
- Fixed all **5 `HIGH`** findings and key **`MEDIUM`/`LOW`** findings from the independent V3.0 audit (`docs/RTT_V3_FINAL_INDEPENDENT_AUDIT.md`) while keeping **100% of existing vehicle rates, tariff formulas, features, and visual styling intact**.
- Added genuine Cloudflare deployment configurations (**Workers Static Assets** for frontend + **Python Workers ASGI** entrypoint for backend) with honest Pyodide/Wasm compatibility documentation.
- Added automated regression tests covering every security, export, provider, validator, and coordinate fix.
- Rewrote root `README.md`, `frontend/README.md`, `backend/README.md`, `cloudflare/README.md`, `.gitignore`, and `.editorconfig`.

## 2. Files Moved
- **Frontend root files → `frontend/`:** `index.html`, `package.json`, `package-lock.json`, `vite.config.js`, `.oxlintrc.json`, `.env.example`, `.env.local` (ignored), `node_modules/` (ignored), `public/*` → `frontend/public/*`.
- **Frontend `src/` reorganization:**
  - `src/index.css` → `frontend/src/styles/index.css`
  - `src/api/client.js` → `frontend/src/services/apiClient.js`
  - `src/utils/exports.js` → `frontend/src/services/exportService.js`
  - `src/utils/storage.js` → `frontend/src/services/storageService.js`
  - `src/components/shared/*` → `frontend/src/components/common/*`
  - `src/components/layout/*` → `frontend/src/layouts/*`
  - `src/components/oneday/OneDayCalculator.jsx` → `frontend/src/components/features/oneday/OneDayCalculator.jsx`
  - `src/components/multiday/MultiDayCalculator.jsx` → `frontend/src/components/features/multiday/MultiDayCalculator.jsx`
  - `src/components/vehicles/VehicleManager.jsx` → `frontend/src/components/features/vehicles/VehicleManager.jsx`
  - `src/components/dashboard/DashboardOverview.jsx` → `frontend/src/pages/DashboardPage.jsx`
  - `src/components/settings/TariffSettingsView.jsx` → `frontend/src/pages/TariffSettingsPage.jsx`
  - `src/components/history/SessionHistoryView.jsx` → `frontend/src/pages/SessionHistoryPage.jsx`
  - `src/store/pricingEngine.test.js`, `src/utils/*.test.js` → `frontend/src/tests/*`
- **Backend `app/` reorganization:**
  - `app/routers/*` → `app/api/routes/*`
  - `app/core/tariff_engine.py` → `app/core/tariff_engine/engine.py`
  - `app/services/routing/{base,cache,throttle,osrm_provider,service}.py` → `app/core/distance_engine/*`
  - `app/core/destinations.py` & `app/services/routing/nominatim_provider.py` → `app/core/location_engine/*`
  - `app/services/exports.py` → `app/services/quotation_service.py`
  - `app/services/vehicles_catalog.py` → `app/services/vehicle_catalog_service.py`
  - `app/schemas.py` → `app/schemas/requests.py`
- **Docs archived to `docs/`:** `RTT_V3_FINAL_INDEPENDENT_AUDIT.md`, `DEPLOYMENT_PREPARATION.md`.

## 3. Files Created
- Frontend: `frontend/README.md`, `frontend/src/assets/.gitkeep`, `frontend/src/config/env.js`, `frontend/src/hooks/useBackendHealth.js`, `frontend/src/layouts/AppLayout.jsx`, `frontend/src/pages/{OneDayTripPage,MultiDayTourPage,VehiclesPage}.jsx`, `frontend/src/tests/exports.test.js`.
- Backend: `backend/README.md`, `backend/pyproject.toml`, `backend/app/worker.py`, `backend/app/api/{__init__,dependencies}.py`, `backend/app/api/routes/__init__.py`, `backend/app/core/security.py`, `backend/app/core/{tariff_engine,distance_engine,location_engine}/__init__.py`, `backend/app/models/__init__.py`, `backend/app/schemas/__init__.py`, `backend/app/utils/{__init__,formatting}.py`, `backend/tests/{test_security,test_exports_and_providers}.py`.
- Cloudflare & DevOps: `cloudflare/wrangler.jsonc`, `cloudflare/wrangler.api.jsonc`, `cloudflare/README.md`, `scripts/{dev-backend,dev-frontend,verify-all}.ps1`, `docs/ARCHITECTURE.md`, `docs/AUDIT_CHANGELOG_V3_1.md`, `.editorconfig`.

## 4. Files Removed
- Empty legacy folders after move: root `src/`, root `public/`, root `dist/`, `backend/app/routers/`, `backend/app/services/routing/`.
- No user data or active source files were deleted.

## 5. Bugs Fixed (Mapped to Audit IDs)
| Audit ID | Severity | Fix Applied |
| --- | :---: | --- |
| **`AUD-001`** | HIGH | `useMultiDayStore.js`: `addDay()` and `syncNextDayStartFromHalt()` only reuse `lastStop` coordinates when the name matches; never assigns Chennai fallback or previous stop coords to arbitrary halt text. |
| **`AUD-002`** | HIGH | `useVehicleStore.js`: Replaced `|| 250` with `parseNonNegOr()` so legitimate `included_km = 0` and `min_km_per_day = 0` survive page reloads. |
| **`AUD-003`** | HIGH | `MultiDayCalculator.jsx` passes `min_day_adjustment`, `min_day_adjustment_detail`, and `fuel_charge` in `details.summary`; ReportLab PDF, fallback `jsPDF`, both WhatsApp formatters, and `QuotationPreviewModal` all display full multi-day breakdown. |
| **`AUD-004`** | HIGH | Standardized 2-decimal KM display across ReportLab PDF, fallback `jsPDF`, WhatsApp formatters, `QuotationPreviewModal`, `MultiDayCalculator`, and `DashboardPage`. |
| **`AUD-005`** | HIGH | `backend/app/core/security.py`: Ignores spoofed `X-Forwarded-For` unless `TRUST_PROXY_HEADERS=true`; reads `CF-Connecting-IP` / `X-Render-Client-IP` / rightmost proxy hop when trusted. |
| **`AUD-006`** | MEDIUM | LRU-capped rate limiter (`max_clients=2000`) with expired-key pruning; ASGI `128 KB` body-size cap (`HTTP 413`); `96 KB` `details` cap; typed `RouteStop` list in `MultiDayEntryRequest`; explicit rejection when `manual_overrides > 60`. |
| **`AUD-008` / `009`** | MEDIUM | Added `Other` + `other_label` inputs in Multi-Day package summary and clamped negatives using shared `parseNonNeg()`. |
| **`AUD-010`** | MEDIUM | `hasValidCoordinates()`, `addStop()`, and `addStopToDay()` reject blank/whitespace coordinate strings instead of coercing to `(0, 0)`. |
| **`AUD-011` / `025`** | MEDIUM/LOW | Anchored `LocationInput` dropdown inside input wrapper (`top: calc(100% + 4px)`) so wrapped mobile buttons never overlap; added `aria-controls`, `aria-activedescendant`, listbox `id`, `htmlFor` in Multi-Day, and `aria-label` on `SessionHistoryPage` icon buttons. |
| **`AUD-012`** | MEDIUM | Lazy dynamic `await import('jspdf')` in `exportService.js` — `jspdf.es.min` (`398.03 kB`) is no longer in `index.html`. |
| **`AUD-013` / `014`** | MEDIUM | Expanded `validateConfigBackup()` to validate all vehicle & company fields + `<= 200` vehicle cap; added `1 MB` JSON file-size cap in `TariffSettingsPage`. |
| **`AUD-015` / `021` / `030`** | LOW/MEDIUM | Fallback `jsPDF` now includes email, pickup time, passengers & pickup address; unified One-Day/Multi-Day WhatsApp template across backend & frontend; `buildWhatsAppUrl()` prepends `91` for 10-digit Indian phone numbers. |
| **`AUD-016` / `018`** | MEDIUM | Reusable `httpx.AsyncClient` lifecycle via FastAPI `lifespan` + single bounded retry on transient `TimeoutException`/`ConnectError` in both OSRM route and table requests. |
| **`AUD-017` / `023`** | LOW/MEDIUM | Cleared `manualDrafts` on One-Day stop removal/reorder/optimization; replaced global `isCalculating` flag with per-day `calculatingDayIds`. |
| **`AUD-019` / `020` / `022`** | LOW/MEDIUM | Enabled 2-opt refinement for one-way routes (fixing endpoints); extracted `district` in Nominatim provider; honored requested `limit` in `RoutingService.geocode()`. |
| **`AUD-026` / `027` / `028` / `029` / `031`** | LOW | Event-loop-safe `AsyncHostThrottler`; periodic expired sweep in `TTLCache`; offline Dashboard shows `'—'` version instead of faking version; clipboard error notice in `SessionHistoryPage`; hardened `parseToScaledBigInt()` for commas & scientific exponents; updated `NOMINATIM_USER_AGENT` to `3.1`. |

## 6. Features Unchanged
- All 8 starter vehicle tariff prices and configurations.
- All Day-Rent, Per-KM, and Legacy RTT M1/M2 formulas and exact `Decimal` / `BigInt` paise math.
- All 102 South India destinations (catalog parity matched 100%).
- Light/Dark theme, visual layout, `localStorage`/`sessionStorage` no-DB model, error boundary, confirmation modals, and zero straight-line fallback policy.

## 7. Dependencies Changed
- **Frontend (`frontend/package.json`):** Zero dependencies added or removed (`npm audit --omit=dev`: `0 vulnerabilities`).
- **Backend (`backend/pyproject.toml` & `requirements.txt`):** Zero new runtime dependencies added; split cleanly into core Pyodide-compatible (`fastapi`, `pydantic`, `httpx`), optional `[server]` (`uvicorn[standard]`, `python-dotenv`), optional `[pdf]` (`reportlab`), and `[dev]` (`pytest`). Note: leftover legacy Django packages remain only inside the ignored local `backend/venv` (not in manifests).

## 8. Cloudflare Compatibility Issues & Honest Limits
1. **`uvicorn[standard]` / `python-dotenv`:** Excluded from core deps (`app/worker.py` uses `workers.asgi.entrypoint` and `apply_worker_env`).
2. **`reportlab` PDF:** Optional extra — omits cleanly on Workers Free (10 ms CPU / 128 MB RAM) with HTTP `501` fallback to client-side lazy `jsPDF`.
3. **In-memory cache & rate limit:** Per-isolate & ephemeral on Workers; use Cloudflare Dashboard WAF Rate Limiting for global limits.
4. **Local test gap:** `wrangler` and `pywrangler` are **not installed** locally, so `workerd`/Pyodide execution and `wrangler deploy` dry-runs were **not executed locally**. Visual browser testing across 320px–1920px remains `NOT TESTED` (Chrome `DevToolsActivePort` unavailable). `pip-audit` is not installed.

## 9. Exact Validation Results (Executed)
- Backend `pytest`: **29 passed, 2 warnings** (FastAPI/Starlette deprecation warnings).
- Frontend `npm test`: **19 passed, 0 failed**.
- Frontend `npm run lint` (`oxlint`): **0 errors, 0 warnings** (`46 files`).
- Frontend `npm run build`: **Succeeded** (`vite v8.4.6`, `2346 modules`, `1.30s`; `jspdf.es.min` `398.03 kB` lazy-loaded).
- Frontend `npm audit --omit=dev`: **0 vulnerabilities**.
- Live `uvicorn` smoke check: `GET /api/health` → `200` (`3.1.0`, `none (stateless)`, `pdf=True`); `POST /api/calculator/oneday` → `200` (`final_paise=696912`, `extra_km=84.96`); `POST /api/exports/pdf` → `200` (`3834 bytes`, valid `%PDF-`); `import app.worker` → OK.
- `scripts/verify-all.ps1`: **`ALL CHECKS PASSED`** (also verified `location_engine` ↔ `distance_engine` circular import fix, `CATALOG_PARITY_OK: 102 entries matched identically`, and `DIST_CHECK_OK: _redirects, _headers, index.html present; jsPDF lazy-loaded`).
- *(Note: `[INEFFECTIVE_DYNAMIC_IMPORT]` Vite info note for `apiClient.js` is harmless — dynamic import allows Node's test runner to execute `exportService.js` without loading Vite's `import.meta.env`.)*

## 10. Quick Commands
- **Run locally:** `.\scripts\dev-backend.ps1` and `.\scripts\dev-frontend.ps1`
- **Verify all:** `.\scripts\verify-all.ps1`
- **Deploy Cloudflare frontend:** `cd frontend; npm run build; npx wrangler deploy --config ../cloudflare/wrangler.jsonc`
- **Deploy Cloudflare Python API:** `cd backend; uv add --dev workers-py workers-runtime-sdk; uv run pywrangler deploy --config ../cloudflare/wrangler.api.jsonc`
- **Alternative Render Free backend:** Connect repo via [`render.yaml`](../render.yaml).
