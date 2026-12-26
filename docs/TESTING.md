# Testing & Verification Report — RTTTarrif

## Automated Verification Suite (`scripts/verify-all.ps1`)

| Check | Exact Command | Actual Result |
| --- | --- | --- |
| **Backend pytest** | `backend\venv\Scripts\python.exe -m pytest -v` | **36 passed, 2 warnings** (`4.16s` — pre-existing FastAPI/Starlette deprecation warnings for `opentelemetry._logs` and `starlette.testclient` `httpx`) |
| **Frontend tests** | `cd frontend; npm test` | **28 passed, 0 failed** (`259.83ms`) |
| **Frontend lint (`oxlint`)** | `cd frontend; npm run lint` | **0 warnings, 0 errors** (`48` files, `112ms`) |
| **Frontend build** | `cd frontend; npm run build` | **Passed** (`vite v8.4.6`, `2347` modules, `814ms`; `index` `156.92 kB` / `46.10 kB` gzip; `jspdf` lazy `398.76 kB`) |
| **Catalog parity** | Embedded Python ↔ JS parity check | **`102` Python === `102` JS** entries matched identically |
| **Dist check** | `scripts/verify-all.ps1` step 6 | **`DIST_CHECK_OK`** (`_redirects`, `_headers`, `index.html` present; `jsPDF` lazy-loaded) |

## End-to-End & Parity Scenario Matrix

| # | Scenario | Verification | Actual Result |
| --- | --- | --- | --- |
| 1 | Fresh clean-slate load (zero predefined data) | Headless Chrome (`verify_v5_e2e.mjs`) | **PASS** (Dashboard `0 / 0` vehicles, `0 day(s)`, One-Day `0` stops / zero presets, Multi-Day empty state + `Add Day 1`) |
| 2 | One-Day stops CRUD + `Day-Rent` `per_trip` ↔ `per_day` + `bata_days = 0` + custom expenses | Headless Chrome (`verify_v5_e2e.mjs`) | **PASS** (added 3 stops, deleted `Point Beta`, reordered `Point Gamma → Point Alpha`; `620 km` override, `2d`, `per_trip 500 km` + `Forest Pass ₹350` → `₹9,510.00`; `per_day` → `₹7,350.00`; `bata_days = 0` → `₹6,350.00`; removed expense → `₹6,000.00`) |
| 3 | Multi-Day 4-day mixed (`KM-Based / Day-Rent / KM-Based / Day-Rent`) + Delete Day 1 + Delete Day 3 + add Day + switch days + delete all to `0` | Headless Chrome (`verify_v5_e2e.mjs`) | **PASS** (`Alpha Day ₹3,600 + Beta Day ₹9,360 + Gamma Day ₹2,000 + Delta Day ₹2,800 = ₹17,760.00`; deleted Day 1 → `Beta Day` became Day 1 & active, `₹14,160.00`; deleted Day 3 → added `Epsilon Day ₹500`, `₹11,860.00`; switching days preserved exact titles & totals; deleting all 3 returned to `0-day` empty state) |
| 4 | Shared parity: `km_wise` `bata_days = 0`, `bata_days = 3`, `day_rent` `per_trip`/`per_day`, `custom_expenses`, `trip_days = 2` segment, empty `days = []` | `parity_cases.json` (PY `Decimal` & JS `BigInt`) | **PASS** (exact integer-paise match, `rent_charge_total + distance_charge_total == base_rental`, `chargeable_days == 0` when `days == []`) |
| 5 | Legacy 4-day ALL Day-Rent (`day_rent_fuel`), ALL KM-Wise, mixed 4-day, manual total batta mutual exclusivity | `test_tariff_engine.py` & `pricingEngine.test.js` | **PASS** (`₹24,600.00`, `₹17,550.00`, `₹22,391.75`, `₹11,006.25`) |
| 6 | Local Sightseeing KM + Total Distance Override | `pricingEngine.test.js` & `test_tariff_engine.py` | **PASS** (`220.5 + 45.25 = 265.75 km` One-Day; `330.5 + 79.5 = 410 km` Multi-Day) |
| 7 | Manual distance entry & `NEEDS_RECALCULATION` preservation | `itinerary.test.js` | **PASS** (editing an endpoint preserves manual KM on touching legs & leaves unrelated manual legs untouched) |
| 8 | Quotation Preview modal (logo + splits + totals) | Headless Chrome (`verify_v5_e2e.mjs`) | **PASS** (`previewLogoOk: true`, displays `Base Rental Charges`, `Distance Charges (KM-Based)`, `Extra KM Charges`, `₹11,860.00`) |
| 9 | Short 1-page ReportLab PDF | Visual inspection (`v5_oneday_1page.pdf`) | **PASS** (`1` page, centered logo, `Included KM (entire trip)`, `Extra KM`, `Forest Pass`, `Rs. 9,710.00`) |
| 10 | Multi-page 9-segment mixed ReportLab PDF | Visual inspection (`v5_multiday_mixed.pdf`) | **PASS** (`2` balanced pages: Days 1–5 on Page 1, repeating logo + Days 6–9 + Summary + Grand Total `Rs. 44,510.00` on Page 2) |
| 11 | Chrome `@media print` A4 PDF (3-segment mixed tour) | Visual inspection (`v5_chrome_print_multiday.pdf`) | **PASS** (`1` A4 page, zero blank trailing Page 2, logo + itemized split + `₹11,860.00`) |
| 12 | Mobile, tablet & desktop responsiveness | Headless Chrome (`verify_v5_e2e.mjs`) | **PASS** (`320/320`, `375/375`, `768/761`, `1366/1359` — zero horizontal overflow, `consoleErrors: []`, `pageErrors: []`) |

## Additional Automated Coverage
- **Security:** Spoofed `X-Forwarded-For` blocked (`429`), LRU client eviction, `128 KB` body cap (`413`), `96 KB` `details` cap (`422`), `<= 60` `manual_overrides` cap (`422`), scoped Vercel preview CORS regex validation, production wildcard/overbroad regex rejection.
- **Routing & Geocoding:** Round-trip & one-way 2-opt, `MIXED`/`PARTIAL` statuses, in-flight dedup, OSRM timeout retry, global Nominatim (`place_id`, `district`, `state`, `country` preserved; no `countrycodes` lock), `TTLCache` expiry sweep, 12+ stops.
- **Exports & Validation:** `formatKm` 2-decimal precision, `+91` `wa.me` prefix, One-Day & Multi-Day WhatsApp parity (`KM-Based`, `Day-Rent`, `Included KM`, `Extra KM`, `bata_days`, `custom_expenses`), `hasValidCoordinates`, `validateConfigBackup`, `normalizeApiBaseUrl`.

## Not Tested Locally
- **Live Render backend URL:** Not tested (`frontend/.env.local` points to `http://127.0.0.1:8000/api`).
- **Visual page rendering of `jsPDF` client-side fallback:** Code updated and built cleanly, while visual PDF page inspection used ReportLab server PDFs and Chrome `@media print` output.
- **Python CVE scan (`pip-audit`):** Not installed in local `backend/venv`.
- **Re-check of `v5_multiday_mixed.pdf` after adding `vehicle_name` to `calculate_multiday_tour` return dict:** Verified via `pytest` (`36 passed`); visual PDF was inspected one edit prior.
