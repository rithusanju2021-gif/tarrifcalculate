# Testing & Verification Report — RTTTarrif

## Automated Verification Suite (`scripts/verify-all.ps1`)

| Check | Exact Command | Actual Result |
| --- | --- | --- |
| **Backend pytest** | `backend\venv\Scripts\python.exe -m pytest -v` | **37 passed, 2 warnings** (`5.23s` — pre-existing FastAPI/Starlette deprecation warnings for `opentelemetry._logs` and `starlette.testclient` `httpx`) |
| **Frontend tests** | `cd frontend; npm test` | **30 passed, 0 failed** (`304.46ms`) |
| **Frontend lint (`oxlint`)** | `cd frontend; npm run lint` | **0 warnings, 0 errors** (`54` files, `201ms` after pure `reduce` fix in `LocationInput.jsx`) |
| **Frontend build** | `cd frontend; npm run build` | **Passed** (`vite v8.4.6`, `2353` modules, `1.34s`; `index` `133.44 kB` / `32.51 kB` gzip; `jspdf` lazy `398.76 kB`; zero warnings) |
| **Catalog parity** | Embedded Python ↔ JS parity check | **`102` Python === `102` JS** entries matched identically |
| **Dist check** | `scripts/verify-all.ps1` step 6 | **`DIST_CHECK_OK`** (`_redirects`, `_headers`, `index.html` present; `jsPDF` lazy-loaded) |

## Mandatory 14-Scenario Verification Matrix

| # | Scenario | Verification | Actual Result |
| --- | --- | --- | --- |
| 1 | Local Sightseeing with multiple stops (`Madurai → Rameswaram`, `80 km` manual) | Headless Chrome (`verify_v6_e2e.mjs`) | **PASS** (`Day Rent Basis: 1×1500 + 80×12 + 300 + 100 + 50 = ₹2,910.00`, Preview OK, zero capacity labels) |
| 2 | One-Day Trip with return journey & module isolation | Headless Chrome (`verify_v6_e2e.mjs`) + PDF | **PASS** (started cleanly at `₹0.00`, zero leak from Local Sightseeing; `300 km × ₹14 + ₹400 + ₹200 = ₹4,800.00`) |
| 3 | Multi-Day Tour with `2`, `5` and `10` days (`Set Days`) | Headless Chrome (`verify_v6_e2e.mjs`) | **PASS** (`Set Days` resized tabs cleanly: `2 → 5 → 10`) |
| 4 | Delete Day 1 and individual days | Headless Chrome (`verify_v6_e2e.mjs`) | **PASS** (deleted Day 1 from 10-day tour → `KeepMe Kochi Day` became Day 1, `9` tabs remaining, `₹5,800 → ₹4,800.00`) |
| 5 | Add & delete destinations (TN/KL grouped dropdown) | Headless Chrome (`verify_v6_e2e.mjs`) + `locationSearch.test.js` | **PASS** (52 unique TN/KL/Tirupati entries verified with zero distances/tariffs; grouped `TAMIL NADU` & `KERALA` headers) |
| 6 | Add custom destination | Headless Chrome (`verify_v6_e2e.mjs`) | **PASS** (`Valparai Tea Point` saved via `DestinationManager` and appeared in `LocationInput` dropdown) |
| 7 | Add custom vehicle (no capacity, no preloaded rates) | Headless Chrome (`verify_v6_e2e.mjs`) | **PASS** (11 predefined names present; added `Toyota Glanza Custom`; zero `Seats`/`Seater` labels anywhere) |
| 8 | Switch between `Kilometre Basis` and `Day Rent Basis` | Headless Chrome (`verify_v6_e2e.mjs`) | **PASS** (all rates start at `0`, both formulas compute accurately) |
| 9 | Different calculation methods on different tour days | Headless Chrome (`verify_v6_e2e.mjs`) + `v6_multiday_10days.pdf` | **PASS** (Day 1 `Kilometre Basis ₹1,000` + Day 2 `Day Rent Basis ₹4,800` = `₹5,800.00`; 10-day mixed TN+KL PDF `Rs. 53,650.00`) |
| 10 | Manual distance fallback when automatic routing fails | Headless Chrome (`verify_v6_e2e.mjs`) + `itinerary.test.js` | **PASS** (`Manual Local Sightseeing KM = 80`, One-Day `300`, Multi-Day `100` / `200` overrides never overwritten) |
| 11 | Mathematical parity of tariff calculations | `parity_cases.json` (PY `Decimal` & JS `BigInt`) | **PASS** (exact integer-paise match across `km_wise`, `day_rent_fuel`, and all legacy API modes) |
| 12 | All 3 separate PDF exports | Visual inspection (`v6_local_sightseeing.pdf`, `v6_oneday.pdf`, `v6_multiday_10days.pdf`) | **PASS** (`Local Sightseeing`: `1` page `Rs. 2,910.00`; `One-Day`: `1` page `Rs. 4,950.00`; `10-Day Mixed`: `2` balanced pages `Rs. 53,650.00`; logo centered, zero capacity, zero blank gaps) |
| 13 | Mobile, tablet & desktop responsiveness | Headless Chrome (`verify_v6_e2e.mjs`) | **PASS** (`320/320`, `375/375`, `768/761`, `1366/1359`, Local Sightseeing `375/375`, 7-item bottom nav clean, `consoleErrors: []`, `pageErrors: []`) |
| 14 | Refresh persistence check | Headless Chrome (`verify_v6_e2e.mjs`) | **PASS** (`KeepMe Kochi Day` & `₹4,800.00` persisted across `Page.reload`) |

## Not Tested Locally
- **Live Render backend URL:** Not tested (`frontend/.env.local` targets `http://127.0.0.1:8000/api`).
- **Visual page rendering of `jsPDF` client-side fallback:** Code updated and built cleanly, while visual inspection covered ReportLab server PDFs and Chrome `@media print`.
- **Python CVE scan (`pip-audit`):** Not installed in local `backend/venv`.
- **Notice:** `v6_local_sightseeing_1366.png` & `v6_local_375.png` verified live; `One-Day` & `Multi-Day` `v6` flows were assertion-verified in headless Chrome (screenshots captured in prior run and `v6_dashboard_1366.png`, `v6_local_sightseeing_1366.png`, `v6_local_375.png`).
