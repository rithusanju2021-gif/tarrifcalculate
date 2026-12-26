# Testing & Verification Report — RTTTarrif v3.2

## Automated Verification Suite (`scripts/verify-all.ps1`)

| Check | Exact Command | Actual Result |
| --- | --- | --- |
| **Backend pytest** | `backend\venv\Scripts\python.exe -m pytest -v` | **31 passed, 2 warnings** (`1.26s` — FastAPI/Starlette deprecation warnings) |
| **Frontend tests** | `cd frontend; npm test` | **20 passed, 0 failed** (`164.7ms`) |
| **Frontend lint (`oxlint`)** | `cd frontend; npm run lint` | **0 warnings, 0 errors** (`48` files, `34ms`) |
| **Frontend build** | `cd frontend; npm run build` | **Passed** (`vite v8.4.6`, `2347` modules, `551ms`; initial app chunk `63.26 kB` / `18.14 kB` gzip; 0 Vite warnings!) |
| **Catalog parity** | Embedded Python ↔ JS parity check | **`102` Python === `102` JS** entries matched identically |
| **Frontend CVE scan** | `cd frontend; npm audit --omit=dev` | **0 vulnerabilities** (prior run on identical dependency set; zero deps added/changed in v3.2) |
| **Vercel & Render config check** | `ConvertFrom-Json frontend/vercel.json`, `Test-Path backend/render.yaml` | **Passed** (`VERCEL_JSON_VALID_OK`, `True`) |
| **Live Production-Mode Uvicorn Smoke Test** | `APP_ENV=production uvicorn app.main:app` | `GET /api/health` → **`200`** (`3.2.0`, `production`, scoped Vercel preview `ACAO` matched, `HSTS=True`); `GET /docs` → **`404`** |

## Key Automated Test Coverage
- **Exact PY ↔ JS Tariff Parity:** Shared `backend/tests/parity_cases.json` tested in both `pytest` and Node test runner (`day_rent`, `per_km`, `legacy_fuel` M1/M2, minimum billing days, additional charges, Indian Lakh/Crore grouping, zero `included_km`, commas, scientific exponents).
- **Security Regression:** Spoofed `X-Forwarded-For` blocked (`429`), LRU eviction (`<= 100` tracked clients), `150 KB` body rejected (`413`), `105 KB` `details` rejected (`422`), `65` `manual_overrides` rejected (`422`), scoped Vercel preview CORS regex accepted, evil origin rejected, `.*` regex rejected in production, invalid `OSRM_BASE_URL` scheme rejected at startup.
- **Routing, Geocoding & Exports:** Round-trip & one-way 2-opt, `MIXED`/`PARTIAL` statuses, in-flight dedup, OSRM timeout retry, Nominatim `district` extraction, `TTLCache` expiry sweep, 2-decimal WhatsApp precision, multi-day `min_day_adjustment` + package charges, India `+91` `wa.me` prefix, `normalizeApiBaseUrl` (7 cases), `hasValidCoordinates` blank rejection, `validateConfigBackup` strict schema.

## Not Tested Locally (Manual QA Recommended Post-Deploy)
- **Live visual browser testing (320px, 375px, 425px, 768px, 1024px, 1366px, 1920px):** Chrome remote debugging (`DevToolsActivePort`) was unavailable locally. Perform a quick visual check on mobile & desktop after Vercel deployment.
- **Python CVE scan (`pip-audit`):** Not installed in local `backend/venv`.
- **Live Render & Vercel deployment:** Intentionally not deployed automatically.
