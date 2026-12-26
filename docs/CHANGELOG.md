# Changelog — RTTTarrif

## Two-Method Tariff, PDF Pagination & Documentation Update — 2026-12-26 (Package `APP_VERSION` kept at `3.2.0`)

### Added
- **Two exact user-facing tariff methods (`km_wise`, `day_rent_fuel`)** in both Python (`Decimal`) and JS (`BigInt` paise) engines, keeping 7 legacy methods inside `SUPPORTED_METHODS` for backward API compatibility.
- **Mutually exclusive Driver Batta mode (`driver_bata_mode`: `"daily"` | `"total"` + `manual_driver_bata_total`)** across One-Day and per-day Multi-Day calculators.
- **`additional` expense field** on `AdditionalCharges` plus **per-day `additional_charges`** on `MultiDayEntryRequest`, with combined non-overlapping summary totals (`toll_total`, `parking_total`, `permit_total`, `additional_fee_total`, `other_total`, `day_additional_charges_total`, `combined_additional_charges_total`).
- **`Apply This Method & Rates to All Days`** button (`applyPricingToAllDays`) in Multi-Day mode (preserves stops, routes, overrides, halt, and per-day expenses).
- **Dynamic global location entry & manual leg preservation** (removed hardcoded `countrycodes="in"` from Nominatim, preserved `place_id` & `country`, added `markLegsNeedingRecalcForStop` + per-leg `Recalc`, `> 30` stop client OSRM fallback, in-flight route dedup).
- **`local_sightseeing_km` & `total_coverage_km`** support in both engines and calculators (never double-added when Total Distance Override is active).
- **Official logo integration** (`frontend/public/Centered Rithish Tours Logo.png`, no space before `.png`) across header, Quotation Preview, browser print, jsPDF fallback, and ReportLab Page 1 & Pages 2+ (`RTT_LOGO_PATH` override).
- New documentation: `docs/TARIFF_CALCULATIONS.md` and `docs/PDF_GENERATION.md`.

### Changed & Fixed
- **PDF & Browser Print Pagination:** Eliminated Page 1 → Page 2 voids and orphaned Grand Total banners in ReportLab (`topMargin=52`, `box=122` logo alignment, per-day `KeepTogether` with `2.2pt` padding, `repeatRows=1`, unified Summary + Grand Total `KeepTogether`, resolved mixed `other_label` to `"Other Expenses"`), `exportService.js` (lazy `jsPDF` matching ReportLab layout), and `index.css` `@media print` (removed `break-inside: avoid` from outer cards, scoped `.desktop-only-table:not(.no-print)`, reset `min-height`/`height`/`display` on shells to remove trailing blank Page 2).
- **Mobile responsiveness root-cause fixes:** Changed `.grid-2col-calc` to `minmax(0, 1fr)`, moved `@media` rules after base styles (`16px` inputs, `42px` touch targets), added `.h-scroll-strip`, and verified zero horizontal overflow at `320px`, `375px`, `768px`, and `1366px`.
- Updated `DEFAULT_VEHICLES` & `DEFAULT_VEHICLES_CATALOG` defaults to `one_day_tariff_method: "day_rent_fuel"` and `multi_day_tariff_method: "km_wise"`.
- Synchronized `README.md`, `backend/README.md`, `frontend/README.md`, `docs/API_DOCUMENTATION.md`, `docs/ARCHITECTURE.md`, `docs/DEPLOYMENT.md`, and `docs/TESTING.md`. Removed stale `cloudflare/` references (folder not present on disk).

### Verified
- `scripts/verify-all.ps1`: **35 backend pytest passed**, **27 frontend Node tests passed**, **0 oxlint warnings/errors** (`48` files), clean Vite build (`1.05s`), **`102 === 102`** catalog parity, **`DIST_CHECK_OK`**.
- Visual PDF checks: ReportLab One-Day (`1` page), ReportLab 10-day mixed (`3` balanced pages), Chrome `@media print` 4-day (`1` page, zero blank Page 2).
- Headless Chrome E2E (`verify_v4_ui.mjs`): `320/320`, `375/375`, `768/761`, `1366/1359` — all OK, `consoleErrors: []`, `pageErrors: []`.

---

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
