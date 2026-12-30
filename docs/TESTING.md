# Testing & Verification Report — RTTTarrif

## Latest Mandatory Manual `Total Trip KM` Verification (`v10`, `2026-12-30`)

| Check | Exact Command | Actual Result |
| --- | --- | --- |
| **Backend pytest** | `.\scripts\verify-all.ps1` (pre-copy-edit) | **40 passed, 2 warnings** (unchanged backend) |
| **Frontend tests** | `.\scripts\verify-all.ps1` (pre-copy-edit) | **34 passed, 0 failed** |
| **Frontend lint (`oxlint`)** | `cd frontend; npx oxlint src` (post-edit) | **0 warnings, 0 errors** (`55` files, `354ms`) |
| **Frontend build** | `cd frontend; npm run build` (post-edit) | **Passed** (`vite v8.4.6`, `2345` modules, `1.97s`; `UnifiedCalculatorPage` `88.69 kB`, `jspdf` lazy `398.76 kB`) |
| **Catalog parity & Dist** | `.\scripts\verify-all.ps1` (pre-copy-edit) | **`CATALOG_PARITY_OK: 102`**, **`DIST_CHECK_OK`** |
| **Headless Chrome E2E** | `node verify_v10_manual_km.mjs` | **`ALL_V10_MANUAL_KM_E2E_PASSED`** (`consoleErrors: []`, `pageErrors: []`, `routeApiCalls: []`) |
| **Visual Screenshots** | `read_file` on 2 PNGs | **`v10_manual_km_desktop.png`** (`1366px`) & **`v10_manual_km_mobile_375.png`** (`375px`) visually verified |

### Verified v10 Manual KM Scenarios (`verify_v10_manual_km.mjs`)
- **Blank Default & No Route Card:** One-Day `Total Trip KM` (`#uc-total-trip-km`) starts `""` with **`Manual Entry Required`** badge; `Admin View — Route Distances` card is absent.
- **Zero Routing API Calls:** Added `Madurai`, `Rameswaram`, and `Kanyakumari`, toggled return journey, and added Multi-Day stops (`Madurai`, `Munnar`) — CDP `Network.requestWillBeSent` recorded **`0`** requests matching `osrm`, `/api/routing`, or `maps.googleapis`, and `Total Trip KM` stayed blank.
- **Blank KM Validation Guard:** Clicking `Download Customer PDF` while `Total Trip KM` is blank blocks export and shows *"Please enter Total Trip KM before downloading the PDF quotation."*
- **Threshold Switch on Manual Edit:** Entering `250` yielded **`₹4,550.00`** (Method A: Day Rent `₹1,600` + Fuel `₹2,750` + Batta `₹200`); editing to `450` auto-switched to **`₹7,400.00`** (Method B: Day Rent & Fuel hidden).
- **Multi-Day Reload Persistence:** Entering `850` persisted across `Page.reload` (`sessionStorage`).
- **Responsive Overflow:** Zero horizontal overflow at `320px`, `375px`, `768px`, and `1366px`.
- **Dashboard Copy:** Confirmed `Distance Entry` card text (*"Manual Total Trip KM entry drives all 3 trip modes directly — never auto-generated from stops or map APIs."*) rendered live.
- *(Note: ReportLab PDF generator template was unchanged from `v9`; `v9_method_a_4550.pdf` and `v9_method_b_7950.pdf` remain verified showing only total entered KM.)*

## Previous Auto 300 km Threshold Verification (`v9`, Historical)

| Check | Exact Command | Actual Result |
| --- | --- | --- |
| **Backend pytest** | `.\scripts\verify-all.ps1` (step 1) | **40 passed, 2 warnings** (incl. `test_auto_300km_threshold_switch_python_engine`) |
| **Frontend tests** | `.\scripts\verify-all.ps1` (step 2) | **34 passed, 0 failed** (`247.30ms`, incl. below/exact/above 300 km & custom 200 km threshold) |
| **Frontend lint (`oxlint`)** | `.\scripts\verify-all.ps1` (step 3) | **0 warnings, 0 errors** (`56` files, `187ms`) |
| **Frontend build** | `.\scripts\verify-all.ps1` (step 4) | **Passed** (`vite v8.4.6`, `2346` modules, `908ms`; `UnifiedCalculatorPage` `93.38 kB`, `jspdf` lazy `398.76 kB`) |
| **Catalog parity & Dist** | `.\scripts\verify-all.ps1` (steps 5–6) | **`CATALOG_PARITY_OK: 102`**, **`DIST_CHECK_OK`** |
| **Live Chrome + FastAPI E2E** | `node verify_v9_e2e.mjs` (FastAPI on `:8000`) | **`ALL_V9_E2E_PASSED`** (`BACKEND VERIFIED`, `LIVE` OSRM, zero console/page errors) |
| **Customer PDF Visual Checks** | `read_file` on 2 ReportLab PDFs | **`v9_method_a_4550.pdf`** (`1` page, `Rs. 4,550.00`), **`v9_method_b_7950.pdf`** (`1` page, `Rs. 7,950.00`) |

### Verified v9 Threshold Scenarios
- **Below 300 km (`250 km`, 1d):** Method A (`Day Rent + Fuel + Driver Batta`) → `₹1,600 + ₹2,750 + ₹200 = ₹4,550.00` (Per-KM hidden, `BACKEND VERIFIED`).
- **Exactly 300 km (`300 km`, 1d):** Still Method A → `₹1,600 + ₹3,300 + ₹200 = ₹5,100.00`.
- **Above 300 km (`450 km`, 1d):** Auto-switches to Method B (`Per-KM Charge + Driver Batta`) → `₹7,200 + ₹200 = ₹7,400.00` (Day Rent & Fuel hidden, `BACKEND VERIFIED`).
- **Toll + Parking + Other Expenses:** `Toll (150+100=₹250) + Parking (40+60=₹100) + Hill Entry Fee (₹200)` → **`₹7,950.00`** (`BACKEND VERIFIED`); setting `Driver Batta Days = 2` → **`₹8,150.00`**.
- **Multi-day threshold & custom threshold (`200 km`):** Verified in both Python (`3d, 850 km` vs `950 km`, `bata_days` override) and JS (`pricingEngine.test.js`).
- **Mobile overflow:** Zero horizontal overflow at `320px`, `375px`, `768px`, and `1366px` (`v9_mobile_375.png` verified visually).

## Previous Advanced Tariff Calculator Verification (`v8`, Historical)

| Check | Exact Command | Actual Result |
| --- | --- | --- |
| **Backend pytest** | `.\scripts\verify-all.ps1` (step 1) | **39 passed, 2 warnings** (incl. `test_advanced_upgrade_day_rent_and_km_based_scenarios`) |
| **Frontend tests** | `.\scripts\verify-all.ps1` (step 2) | **33 passed, 0 failed** (`281.46ms`, incl. TEST 1–5 & TEST 7 local profile) |
| **Frontend lint (`oxlint`)** | `.\scripts\verify-all.ps1` (step 3) | **0 warnings, 0 errors** (`56` files, `187ms`) |
| **Frontend build** | `.\scripts\verify-all.ps1` (step 4) | **Passed** (`vite v8.4.6`, `2346` modules, `914ms`; `UnifiedCalculatorPage` `90.05 kB`, `jspdf` lazy `398.76 kB`) |
| **Catalog parity & Dist** | `.\scripts\verify-all.ps1` (steps 5–6) | **`CATALOG_PARITY_OK: 102`**, **`DIST_CHECK_OK`** |
| **Live Chrome + FastAPI E2E** | `node verify_v8_e2e.mjs` (FastAPI on `:8000`) | **`ALL_V8_E2E_PASSED`** (`13s`, `BACKEND VERIFIED`, `consoleErrors: []`, `pageErrors: []`) |
| **Customer PDF Visual Check** | `read_file` on `v8_customer_7650.pdf` | **`1` page**, `Rs. 7,650.00`, Start `Madurai`, Final `Kanyakumari`, Total KM `900.00 km`, zero leg/daily KM or formulas |

### Executed Scenario Matrix (TEST 1–10)
- **TEST 1 (Day rent within incl. KM):** `3d, 700 km` → `750 km` incl., `0.00 km` extra, `₹0.00` extra charge, **`₹5,400.00`** (`PASS`, unit + live E2E).
- **TEST 2 (Pooled multi-day exceeding incl. KM):** `3d, 400+200+300=900 km` → `150 km` extra × `₹11 = ₹1,650`, rent `₹4,800`, batta `₹600`, toll `₹500`, parking `₹100` → **`₹7,650.00`** (`PASS`, unit + live E2E + `BACKEND VERIFIED`).
- **TEST 3 (KM-based):** `900 km × ₹16 = ₹14,400` + `₹600` batta = **`₹15,000.00`**, zero day rent (`PASS`, unit + live E2E).
- **TEST 4 (Toll & Parking once):** Itemized `Toll #1 (300) + Toll #2 (200) = ₹500`, `Parking #1 (40) + Parking #2 (60) = ₹100`, summed once (`PASS`, live E2E).
- **TEST 5 (Driver batta):** Applicable driver days × daily rate verified in unit + live E2E (`PASS`).
- **TEST 6 (Multi-day tour):** Multiple destinations across 3 days with pooled combined distance `900.00 km` (`PASS`, live E2E).
- **TEST 7 (Local trip):** Separate `local_tariff_method`, `local_km_rate`, `local_driver_bata` verified in `pricingEngine.test.js` (`PASS`).
- **TEST 8 (Customer PDF & Preview):** Displays only `900.00 km` total KM coverage, Start, Final Destination, Tariff Method & totals — zero leg/daily KM or formulas (`PASS`, ReportLab PDF + Preview).
- **TEST 9 (Mobile):** Verified zero horizontal overflow at `320px`, `375px`, `768px`, and `1366px` + `v8_mobile_375.png` visual check (`PASS`).
- **TEST 10 (Persistence):** Browser refresh verified saved `Swift Dzire` tariff (`Per-KM: ₹16`) persisted in `localStorage`. *(No permanent database exists; `localStorage` is independent of the stateless FastAPI backend.)*

## Previous Unified Calculator Verification (`v7`, Historical)

| Check | Exact Command | Actual Result |
| --- | --- | --- |
| **Backend pytest** | `.\scripts\verify-all.ps1` (step 1) | **38 passed, 2 warnings** (`22.40s` — incl. `test_customer_safe_pdf_and_whatsapp_strict_separation` with ASCII85+FlateDecode PDF stream inspection) |
| **Frontend tests** | `.\scripts\verify-all.ps1` (step 2) | **33 passed, 0 failed** (`1342.68ms` — incl. `computeUnifiedQuotation`, strict customer-safe WhatsApp, and 6-state `PREDEFINED_DESTINATIONS`) |
| **Frontend lint (`oxlint`)** | `cd frontend; npx oxlint src` (final post-fix) | **0 warnings, 0 errors** (`55` files, `517ms`) |
| **Frontend build** | `cd frontend; npm run build` (final post-polish) | **Passed** (`vite v8.4.6`, `2346` modules, `1.30s`; `UnifiedCalculatorPage` `78.91 kB`, `jspdf` lazy `398.76 kB`; 1 pre-existing `[INEFFECTIVE_DYNAMIC_IMPORT]` note on `apiClient.js`) |
| **Catalog parity** | `.\scripts\verify-all.ps1` (step 5) | **`CATALOG_PARITY_OK: 102 entries matched identically`** (`124` combined 6-state UI destinations) |
| **Dist check** | `.\scripts\verify-all.ps1` (step 6) | **`DIST_CHECK_OK`** (`_redirects`, `_headers`, `index.html` present; `jsPDF` lazy-loaded) |
| **Live Chrome E2E** | `node verify_v7_e2e.mjs` (post-rebuild) | **`ALL_V7_E2E_PASSED`** (`17s`, `consoleErrors: []`, `pageErrors: []`) |
| **Customer PDF Visual Checks** | `read_file` on 3 ReportLab PDFs | **`v7_customer_local.pdf`** (`1` page, `Rs. 3,640.00`), **`v7_customer_oneday.pdf`** (`1` page, `Rs. 5,600.00`), **`v7_customer_multiday.pdf`** (`1` page, `Rs. 26,750.00`) |

### Verified v7 End-to-End Scenarios (`verify_v7_e2e.mjs` + Visual Screenshots)
- 5-item sidebar (`Dashboard`, `Tariff Calculator`, `Vehicles`, `Tariff Settings`, `Session History`) and mobile bottom nav (`Home`, `Calculate`, `Fleet`, `Rules`, `Saved`).
- Unconfigured `null` fields trigger explicit **Configuration Warnings** before setup; explicit rates clear warnings cleanly.
- UI `VehicleManager` Edit Rates save (`Toyota Innova`) + `localStorage` reload persistence (zero seating capacity labels).
- **Local Trip:** Included KM (`80`) + extra KM (`30 × ₹18`), auto vehicle batta (`₹450`), central toll est. (`₹100`), parking est. (`₹50`) = **`₹3,640.00`**; real stop select (`Madurai`) + custom manual entry (`Alagar Kovil`).
- **Admin Adjustments:** Overriding Batta (`₹500`) + Toll (`₹200`) replaces automatic allowances (`₹3,790.00`, zero double-charging); clearing restores `₹3,640.00`.
- **One-Day Trip:** `Madurai` → `Rameswaram` → `Dhanushkodi` + return toggle (`350 km` override) = **`₹5,600.00`**.
- **Multi-Day Tour:** `Set Days 3` + Delete Day 1 + 6-state destinations (`Bengaluru`, `Hyderabad`, `Puducherry`) = **`₹8,700.00`** with Admin View `Day-Wise Internal Distances` visible on-screen and hidden in Customer Preview & `.print-only` sheet.
- **Responsive Overflow & Visual Polish:** Zero horizontal overflow at `320px`, `375px`, `768px`, and `1366px` across all 3 modes; symmetrical icon-over-label tabs verified at `320px`.

## Previous v6 Verification Suite (Historical)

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
