# Testing & Verification Report — RTTTarrif

## Automated Verification Suite (`scripts/verify-all.ps1`)

| Check | Exact Command | Actual Result |
| --- | --- | --- |
| **Backend pytest** | `backend\venv\Scripts\python.exe -m pytest -v` | **35 passed, 2 warnings** (`4.04s` — pre-existing FastAPI/Starlette deprecation warnings for `opentelemetry._logs` and `starlette.testclient` `httpx`) |
| **Frontend tests** | `cd frontend; npm test` | **27 passed, 0 failed** (`266.37ms`) |
| **Frontend lint (`oxlint`)** | `cd frontend; npm run lint` | **0 warnings, 0 errors** (`48` files, `60ms`) |
| **Frontend build** | `cd frontend; npm run build` | **Passed** (`vite v8.4.6`, `2347` modules, `1.05s`; `index` `85.23 kB` / `21.81 kB` gzip; `jspdf` lazy `398.76 kB`) |
| **Catalog parity** | Embedded Python ↔ JS parity check | **`102` Python === `102` JS** entries matched identically |
| **Dist check** | `scripts/verify-all.ps1` step 6 | **`DIST_CHECK_OK`** (`_redirects`, `_headers`, `index.html` present; `jsPDF` lazy-loaded) |

## Test Scenario Matrix (Tests 1–12)

| # | Scenario | Verification | Actual Result |
| --- | --- | --- | --- |
| 1 | One-Day KM-Wise (`350 km × ₹18 + ₹500 + ₹550`) | `parity_cases.json` (PY + JS) & live Chrome | **PASS** (`₹7,350.00` exact parity; live Innova Crysta `350 km × ₹22 + ₹600 = ₹8,300.00`) |
| 2 | One-Day Day-Rent + Fuel + Manual Total Batta | `parity_cases.json` (PY + JS) & live Chrome | **PASS** (`₹11,006.25`; per-day `₹999` ignored when `total = ₹800`) |
| 3 | 4-Day ALL Day-Rent (`200+250+180+220 km`, pkg toll `₹400`) | `test_tariff_engine.py` & `pricingEngine.test.js` | **PASS** (`₹24,600.00`; fuel `₹10,200.00`) |
| 4 | 4-Day ALL KM-Wise (`850 km × ₹18`, pkg parking `₹250`) | `test_tariff_engine.py` & `pricingEngine.test.js` | **PASS** (`₹17,550.00`; fuel `₹0.00`) |
| 5 | 4-Day MIXED (`KM-Wise / Day-Rent / KM-Wise / Day-Rent`) | `parity_cases.json` (PY + JS) & live Chrome | **PASS** (`₹22,391.75` exact parity; live 4-day mixed tour & `Apply This Method & Rates to All Days` verified) |
| 6 | Different driver batta values & modes per day | `parity_cases.json` (PY + JS) | **PASS** (`400 + 550 manual + 600 + 450 = ₹2,000.00`) |
| 7 | Manual distance entry on API failure | `itinerary.test.js` + manual override UI | **PASS** (preserves prior valid/manual distances; never uses straight-line fallback) |
| 8 | Edit total distance after automatic calculation | Live Chrome (`verify_v4_ui.mjs`) | **PASS** (`350 km` override preserved; sightseeing `40 km` not double-added) |
| 9 | Sightseeing stops + manual local sightseeing KM | `pricingEngine.test.js` & `test_tariff_engine.py` | **PASS** (`220.5 + 45.25 = 265.75 km` One-Day; `330.5 + 79.5 = 410 km` Multi-Day) |
| 10 | Short 1-page PDF quotation | ReportLab visual inspection (`test10_short_1page.pdf`) | **PASS** (`1` page, centered logo, complete breakdown, `Rs. 9,156.25`) |
| 11 | Long multi-page PDF (no gaps, clipping, overlap, orphan banner) | ReportLab 10-day (`test11_long_10day_v2.pdf`) + Chrome `@media print` (`v4_browser_print_multiday.pdf`) | **PASS** (ReportLab: `3` balanced pages, Days 1–4 / 5–9 / 10 + Summary + Grand Total `Rs. 68,370.00`; Chrome Print 4-day: `1` page, zero blank trailing Page 2, `₹14,204.88`) |
| 12 | Mobile, tablet & desktop responsiveness | Headless Chrome (`verify_v4_ui.mjs`) | **PASS** (`320/320`, `375/375`, `768/761`, `1366/1359` — zero horizontal overflow, `consoleErrors: []`, `pageErrors: []`) |

## Additional Automated Coverage
- **Security:** Spoofed `X-Forwarded-For` blocked (`429`), LRU client eviction, `128 KB` body cap (`413`), `96 KB` `details` cap (`422`), `<= 60` `manual_overrides` cap (`422`), scoped Vercel preview CORS regex validation, production wildcard/overbroad regex rejection.
- **Routing & Geocoding:** Round-trip & one-way 2-opt, `MIXED`/`PARTIAL` statuses, in-flight dedup, OSRM timeout retry, global Nominatim (`place_id`, `district`, `state`, `country` preserved; no `countrycodes` lock), `TTLCache` expiry sweep, 12+ stops, `markLegsNeedingRecalcForStop`.
- **Exports & Validation:** `formatKm` 2-decimal precision, `+91` `wa.me` prefix, One-Day & Multi-Day WhatsApp parity, `hasValidCoordinates` blank rejection, `validateConfigBackup`, `normalizeApiBaseUrl`.

## Not Tested Locally
- **Live Render backend URL:** Not tested (`frontend/.env.local` points to `http://127.0.0.1:8000/api`).
- **Visual page rendering of `jsPDF` client-side fallback:** Code updated and built cleanly, while visual PDF page inspection used ReportLab server PDFs and Chrome `@media print` output.
- **Python CVE scan (`pip-audit`):** Not installed in local `backend/venv`.
- **Automated `360px/390px/414px/430px/1024px/1440px/1920px` re-run after latest two-method UI edit:** Latest script checked `320px`, `375px`, `768px`, and `1366px` (previous layout audit verified all 10 viewports).
