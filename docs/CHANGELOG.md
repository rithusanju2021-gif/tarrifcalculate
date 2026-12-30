# Changelog — RTTTarrif

## Mandatory Manual `Total Trip KM` Entry Across All 3 Trip Modes — 2026-12-30 (Package `APP_VERSION` kept at `3.2.0`)

### Added
- **Single Mandatory `Total Trip KM *` Input (`id="uc-total-trip-km"`):** Replaced route-leg distance cards inside `UnifiedCalculator.jsx` with one prominent manual **`Total Trip KM *`** input persisted separately per mode (`manualTotalKmOverride` for Local/One-Day, `packageTotalKmOverride` for Multi-Day).
  - Starts blank (`""`) with a **`Manual Entry Required`** badge — never prefilled or computed from stops, sightseeing entries, or map/route APIs.
  - Editing `Total Trip KM` recalculates the tariff immediately via the existing automatic 300 km/day threshold (`<= 300 km/d`: `Day Rent + (KM × Fuel/KM) + Driver Batta`; `> 300 km/d`: `(KM × Per-KM Rate) + Driver Batta`; configurable in Tariff Settings & Vehicles).
  - Blocks `Download Customer PDF` and `Save` with an explicit validation prompt while blank.
- **Store `skipRoute` Guard:** Added optional `options = {}` (`{ skipRoute: true }`) to route-mutating actions in `useLocalSightseeingStore.js`, `useOneDayStore.js` (`setIncludeReturn`, `addStop`, `updateStop`, `removeStop`, `reorderStops`), and `useMultiDayStore.js` (`updateDayProperty`, `syncNextDayStartFromHalt`, `addStopToDay`, `updateStopInDay`, `removeStopFromDay`, `reorderStopsInDay`) so `UnifiedCalculator` never triggers background OSRM/routing API calls.

### Changed
- **Removed Route Distance UI from `UnifiedCalculator.jsx`:** Removed `Admin View — Route Distances` card, `Recalculate`, route leg rows, `DistanceBadge`, `manualDrafts`, `handleApplyManualLeg`, `Day-Wise Internal Distances` table, and day-pill KM readouts. Stop lists display place names only (`Trip Itinerary (Place Names Only)`). Backend routing APIs and legacy standalone pages remain untouched on disk for compatibility.
- **`DashboardPage.jsx`:** Draft KPI totals now read strictly `manualTotalKmOverride` / `packageTotalKmOverride` (no fallback to `totalKm` / `actual_km`), and the status card title changed from `Routing Status` to **`Distance Entry`** (*"Manual Total Trip KM entry drives all 3 trip modes directly — never auto-generated from stops or map APIs."*).

### Verified
- `.\scripts\verify-all.ps1` (pre-copy-edit): **40 backend pytest passed**, **34 frontend Node tests passed**, **`oxlint` `0 warnings, 0 errors`**, **`vite build` passed** (`685ms`), **`CATALOG_PARITY_OK: 102`**, **`DIST_CHECK_OK`**.
- Post-edit frontend checks: **`npx oxlint src`** (`0 warnings, 0 errors`, `55` files, `354ms`), **`npm run build`** (`1.97s`, `UnifiedCalculatorPage` `88.69 kB`, `jsPDF` lazy `398.76 kB`).
- Headless Chrome E2E (`verify_v10_manual_km.mjs`): **`ALL_V10_MANUAL_KM_E2E_PASSED`** — verified blank default `Total Trip KM`, zero `osrm|/api/routing|maps.googleapis` network calls (CDP `Network.requestWillBeSent`), PDF blank-KM validation guard, `250 km → ₹4,550.00`, `450 km → ₹7,400.00` (Day Rent & Fuel hidden), Multi-Day reload persistence (`850`), zero horizontal overflow at `320/375/768/1366`, and visual inspection of `v10_manual_km_desktop.png` and `v10_manual_km_mobile_375.png`.

---

## Automatic 300 km Threshold Switching, Other Expenses & Ordered 13-Line Summary — 2026-12-30 (Package `APP_VERSION` kept at `3.2.0`)

### Added
- **Default Auto-Threshold Method (`legacy_fuel`):** Configurable per vehicle & per trip type (`local`, `one_day`, `multi_day`) with editable defaults `day_rent: ₹1,600`, `threshold/included_km: 300 km/day`, `fuel_cost_per_km: ₹11/km`, `km_rate: ₹16/km`, `driver_bata_per_day: ₹200/day`.
  - **≤ Threshold (Method A):** `(Day Rent × Days) + (Total KM × Fuel/KM) + (Driver Batta × Batta Days)` *(e.g. `250 km → ₹4,550.00`, `300 km → ₹5,100.00`)*.
  - **> Threshold (Method B):** `(Total KM × Per-KM Rate) + (Driver Batta × Batta Days)` — hides Day Rent & Fuel Charge *(e.g. `450 km → ₹7,400.00`)*.
- **`local_fuel_cost_per_km`** on vehicle profiles (`useVehicleStore.js`, `VehicleManager.jsx`) and **`fuel_cost_per_km`** on central rules (`useSettingsStore.js`, `TariffSettingsPage.jsx`).
- **Other Expenses (optional description + amount)** inside the `Toll & Parking Charges` card in `UnifiedCalculator.jsx` and live `fuel_cost_per_km` forwarding to `POST /api/calculator/oneday` backend verification.
- **Exact 13-line ordered summary** inside `UnifiedCalculator.jsx` (Vehicle → Trip Type → Distance → Days → Method → Day Rent/Fuel **or** Per-KM Charge → Driver Batta → Toll → Parking → Other Expenses → Grand Total) and updated Customer PDF/Preview/Print labels (`Total Trip Distance`, `Applicable Base Trip Amount`, `Driver Batta`, `Toll Charges`, `Parking Charges`, `Other Expenses`, `Final Grand Total`).

### Fixed
- Updated `legacy_fuel` in both `backend/app/core/tariff_engine/engine.py` and `frontend/src/store/pricingEngine.js` to honor `included_km_scope == "per_trip"`, print `effective_bata_days` cleanly in explanations/formulas, and use clear method labels (`"Day Rent + Fuel + Driver Batta"` / `"Per-KM Charge + Driver Batta"`).

### Verified
- `.\scripts\verify-all.ps1`: **40 backend pytest passed**, **34 frontend Node tests passed**, **`oxlint` `0 warnings, 0 errors`** (`56` files), **`vite build` passed** (`908ms`), **`CATALOG_PARITY_OK: 102`**, **`DIST_CHECK_OK`**.
- Live Chrome + FastAPI E2E (`verify_v9_e2e.mjs`): **`ALL_V9_E2E_PASSED`** (`BACKEND VERIFIED`, `250 km → ₹4,550.00`, `300 km → ₹5,100.00`, `450 km → ₹7,400.00` hiding Day Rent/Fuel, multi-entry Toll/Parking + `Hill Entry Fee` → `₹7,950.00`, custom `2` Driver Batta Days → `₹8,150.00`, strict Customer Preview, zero overflow at `320/375/768/1366`).
- Visual PDF checks: `v9_method_a_4550.pdf` (`1` page, `Rs. 4,550.00`) and `v9_method_b_7950.pdf` (`1` page, `Rs. 7,950.00`).

---

## Advanced Day-Rent Defaults, Pooled Multi-Day Extra KM, Multi-Entry Toll/Parking & Live Backend Sync — 2026-12-30 (Package `APP_VERSION` kept at `3.2.0`)

### Added
- **Editable Default Day-Rent Settings (`useSettingsStore.js` & `TariffSettingsPage.jsx`):** Pre-populated `DEFAULT_TARIFF_RULES` (`local`, `one_day`, `multi_day`) with `day_rent: 1600`, `included_km: 250`, `extra_km_rate: 11`, `driver_bata_per_day: 200` (all editable; `km_rate` stays unset until configured per vehicle/rule).
- **Trip-Type-Specific Vehicle Profiles (`useVehicleStore.js` & `VehicleManager.jsx`):** Added `local_tariff_method`, `local_km_rate`, `local_driver_bata`, `one_day_driver_bata`, and `multi_day_driver_bata` (no seating capacity).
- **Prominent Trip Dates, Method Switcher, Driver Days & Multi-Entry Toll/Parking (`UnifiedCalculator.jsx`):** Added inline `Tariff Method` selector (`Day-Rent` | `KM-Based`), `Trip Start Date` / `Trip End Date` with inclusive `Date Span` auto-calculation + `Sync Days to Dates` + invalid date guard, `Driver Batta Days` input, visible **Toll & Parking Charges** card supporting single total **or** unlimited itemized entries (`+ Add Toll Entry` / `+ Add Parking Entry`, auto-summed without double-counting), validation checklist, and debounced live **`Backend Verified`** check via existing `POST /api/calculator/oneday`.
- **Customer PDF / Preview / Print / WhatsApp (`quotation_service.py`, `exportService.js`, `QuotationPreviewModal.jsx`):** Added explicit `Final Destination` and `Tariff Method` summary fields; hid `(Estimated)` suffix on explicit ₹0/entered toll & parking amounts; kept strict zero leg KM / zero daily KM / zero formula rules.

### Fixed
- **Pooled Multi-Day Day-Rent Extra KM (`pricingEngine.js` & `UnifiedCalculator.jsx`):** Removed per-day clamped `extra_km_charge` summation so a 3-day trip with `400 + 200 + 300 = 900 km` correctly charges `max(0, 900 − 750) = 150 extra km × ₹11 = ₹1,650` (not `200 × ₹11 = ₹2,200`), and `700 km` charges `₹0.00`.
- Rewrote `internal_formula` in `computeUnifiedQuotation` to display actual Driver Batta, Toll, and Parking (removed misleading `₹0.00 Bata Manual Total`).
- Added missing `final_destination` and `method_label` keys to legacy fallback dicts in `quotation_service.py` and expanded jsPDF overview box height to prevent clipping.

### Verified
- `.\scripts\verify-all.ps1`: **39 backend pytest passed**, **33 frontend Node tests passed**, **`oxlint` `0 warnings, 0 errors`** (`56` files), **`vite build` passed** (`914ms`), **`CATALOG_PARITY_OK: 102`**, **`DIST_CHECK_OK`**.
- Live Chrome E2E against FastAPI on `:8000` (`verify_v8_e2e.mjs`): **`ALL_V8_E2E_PASSED`** — confirmed live `API ONLINE 15MS` + `BACKEND VERIFIED`, TEST 1 (`3d, 700 km → ₹5,400.00`, `₹0.00` extra), TEST 2+4 (`3d, 400+200+300=900 km`, Toll `300+200=₹500`, Parking `40+60=₹100` → **`₹7,650.00`**), TEST 3 (`900 km × ₹16 + ₹600 = ₹15,000.00`), invalid date validation, Swift Dzire reload persistence, strict Customer Preview, and zero overflow at `320/375/768/1366`.
- Visual PDF check: `v8_customer_7650.pdf` (`1` page, `Rs. 7,650.00`, Start `Madurai`, Final `Kanyakumari`, Total KM `900.00 km`, zero leg/daily KM or formulas).

---

## Unified Single-Page Calculator, Central Auto Charges & Strict Customer PDF — 2026-12-30 (Package `APP_VERSION` kept at `3.2.0`)

### Added
- **Unified Single-Page Tariff Calculator** (`UnifiedCalculator.jsx` & `UnifiedCalculatorPage.jsx`): Segmented mode tabs for **Local Trip**, **One-Day Trip**, and **Multi-Day Tour** on one page without reloading, reusing `useLocalSightseeingStore`, `useOneDayStore`, and `useMultiDayStore` (`activeDayId` + `Set Days`).
- **6-State South India Destination Catalog (`124` unique names):** Expanded `useDestinationStore.js` (`TN: 54`, `KL: 33`, `KA: 14`, `AP: 12`, `TS: 7`, `PY: 4`) and `DestinationManager.jsx` state options (names + coordinates only, zero predefined distances or tariffs).
- **Central Automatic Charges & Shared Engine:** Added `DEFAULT_TARIFF_RULES` / `tariffRules` (`local`, `one_day`, `multi_day`) in `useSettingsStore.js`, optional `tariff` profiles in `useVehicleStore.js` (with explicit **`Load Backend Catalog Rates`** button), `generateQuotationNumber()` (`RTT-YYYYMMDD-XXXX`), and `computeUnifiedQuotation()` in `pricingEngine.js` (exact `BigInt` integer paise, `null` unconfigured warnings, explicit `0` = ₹0, configurable estimated toll/parking allowances, collapsible Admin Adjustments that replace rather than double-charge).
- **Strict Customer PDF, Preview, Print & WhatsApp Separation (`customer_safe: true` by default):** Added `quotation_number` and `customer_safe: bool = True` to `ExportQuotationRequest`, `_build_customer_pdf_story()` / `_extract_customer_view_data()` in `quotation_service.py`, mirrored `extractCustomerViewData()` in `exportService.js` (WhatsApp + lazy `jsPDF` fallback), updated `QuotationPreviewModal.jsx`, and added `.print-only` customer-only A4 sheet inside `UnifiedCalculator.jsx`. Zero leg KM, zero daily KM/costs, zero internal formulas, zero seating capacity.

### Changed & Fixed
- **Clean 5-item Navigation:** Wired `UnifiedCalculatorPage` into `App.jsx` (with legacy `'sightseeing'`/`'oneday'`/`'multiday'` deep-link mapping), `Sidebar.jsx`, `MobileNav.jsx`, `DashboardPage.jsx` (live KPI totals via `computeUnifiedQuotation`), and `SessionHistoryPage.jsx`. Kept legacy standalone page files on disk.
- Fixed ternary operator bug in `UnifiedCalculator.jsx` route sequence preview for Multi-Day mode, forwarded `min_km_per_day` and `local_sightseeing_km` cleanly, stabilized `EMPTY_ADJ` reference (`0` `oxlint` warnings), and made 3-tab mobile layout symmetrical at `<=425px` (`.calc-tab-label`, `.calc-tab-sub`).
- Added `.js` extensions to imports in `useDestinationStore.js` for native Node ESM test compatibility.

### Verified
- `.\scripts\verify-all.ps1`: **38 backend pytest passed**, **33 frontend Node tests passed**, **`102 === 102` catalog parity**, **`DIST_CHECK_OK`**.
- Post-polish checks: **`oxlint` `0 warnings, 0 errors`** (`55` files), **`vite build` passed** (`1.30s`), **`verify_v7_e2e.mjs` `ALL_V7_E2E_PASSED`** (including real stop selection `Madurai`, custom stop `Alagar Kovil`, reload persistence, Admin Adjustments, Delete Day 1, `320/375/768/1366` zero overflow, zero console/page errors).
- Visually inspected **3 ReportLab Customer PDFs**: `v7_customer_local.pdf` (`1` page, `Rs. 3,640.00`), `v7_customer_oneday.pdf` (`1` page, `Rs. 5,600.00`), `v7_customer_multiday.pdf` (`1` page, `Rs. 26,750.00`).

---

## Predefined TN/KL Destinations, Separate Local Sightseeing & Manual-Rate Vehicle Names — 2026-12-26 (Package `APP_VERSION` kept at `3.2.0`)

### Added
- **Predefined Tamil Nadu & Kerala destination database (`TN_KERALA_DESTINATIONS`, 52 unique entries):** 29 Tamil Nadu destinations, Tirupati (interstate), and 22 unique Kerala destinations — names and coordinates for dynamic routing only (zero predefined distances or tariffs). Persisted custom destination CRUD via `useDestinationStore.js` (`rtt_custom_destinations_v1`) and `DestinationManager.jsx` inside Tariff Settings.
- **State-grouped searchable `LocationInput.jsx`:** Groups matches by `Tamil Nadu`, `Kerala`, `Andhra Pradesh (Interstate)`, and `Custom (...)`, opens on focus/click, keeps explicit `Search OSM`, `Coords`, and manual `Add` fallback.
- **Independent `Local Sightseeing` module:** `useLocalSightseeingStore.js` (`rtt_local_sightseeing_v1`), `LocalSightseeingCalculator.jsx`, and lazy-loaded `LocalSightseeingPage.jsx` with its own tab (`sightseeing`), stops CRUD, manual local sightseeing KM + optional auto OSRM routing, `Kilometre Basis` / `Day Rent Basis`, driver batta, fuel, expenses, Quotation Preview, WhatsApp, Print, Session History (`type: 'local_sightseeing'`), and separate PDF export (`tour_type: 'local_sightseeing'`).
- **Predefined vehicle names list (11 names, zero capacity, zero rates):** `Swift Dzire`, `Toyota Etios`, `Maruti Ertiga`, `Toyota Innova`, `Toyota Innova Crysta`, `Toyota Innova Hycross`, `Tempo Traveller`, `Force Urbania`, `Mini Bus`, `Bus`, `Other / Custom Vehicle` (`rtt_vehicles_v4`) plus reusable searchable `VehicleSelect.jsx` across all three modules.
- **Direct Multi-Day `Number of Days` selector (`setDayCount`):** Input + `Set Days` control at the top of Multi-Day Tour supports setting `2`, `5`, `10`, etc. (preserving existing days when growing, confirming before removing trailing days when shrinking).
- Optional `tour_type: "local_sightseeing" | "one_day" | "multi_day"` field on `ExportQuotationRequest` (backward-compatible with `is_multiday`).

### Changed & Fixed
- **Strict manual rates everywhere:** `TariffPanel.jsx` and all three calculators expose **Kilometre Basis (`km_wise`)** and **Day Rent Basis (`day_rent_fuel`: `Days × Day Rent + Total KM × Fuel Rate/KM + Batta + Expenses`)** with `0` defaults and zero preloaded sample rates (`rtt_oneday_session_v4`, `rtt_multiday_session_v4`). Legacy `day_rent` (`included_km`) stays in `SUPPORTED_METHODS` for API compatibility.
- **Zero seating capacity across UI & exports:** Removed `seating_capacity`, `Seats`, `Seater`, and `maxPassengers` display/checks from `DashboardPage`, `VehicleManager`, `VehicleSelect`, `CustomerInfoCard`, all three calculators, `QuotationPreviewModal`, `exportService.js`, and `quotation_service.py`.
- **Module isolation:** Removed `local_sightseeing_km` UI input from Multi-Day Tour and forced `0` in `getTourTotals`; One-Day keeps optional within-trip local KM clearly separated from the Local Sightseeing module.
- Added `onClick` dropdown open handling in `LocationInput` / `VehicleSelect` and refactored `LocationInput` offset computation to pure `reduce` (0 `oxlint` warnings across 54 files).
- Updated `useDestinationStore.js`, `Sidebar.jsx`, `MobileNav.jsx` (7 touch-friendly tabs), `DashboardPage.jsx`, `SessionHistoryPage.jsx`, and `TariffSettingsPage.jsx`.

### Verified
- `scripts/verify-all.ps1` + post-fix build: **37 backend pytest passed**, **30 frontend Node tests passed**, **0 oxlint warnings/errors** (`54` files), clean Vite build (`1.34s`, zero `[INEFFECTIVE_DYNAMIC_IMPORT]` warning), **`102 === 102`** catalog parity, **`DIST_CHECK_OK`**.
- Headless Chrome E2E (`verify_v6_e2e.mjs`): **ALL_V6_E2E_PASSED** (all 14 scenarios including `2→5→10` days, Delete Day 1, custom vehicle & destination CRUD, Local Sightseeing isolation, reload persistence, `320/320`, `375/375`, `768/761`, `1366/1359`, `consoleErrors: []`, `pageErrors: []`).
- Visual PDF checks: `v6_local_sightseeing.pdf` (`1` page, `Rs. 2,910.00`), `v6_oneday.pdf` (`1` page, `Rs. 4,950.00`), `v6_multiday_10days.pdf` (`2` balanced pages, `Rs. 53,650.00`).

---

## User-Driven Clean Slate, Flexible Two-Method Engine & `activeDayId` Fix — 2026-12-26 (Package `APP_VERSION` kept at `3.2.0`)

### Added
- **Zero predefined data in the UI:** Removed `DEFAULT_VEHICLES` auto-load (`useVehicleStore` `rtt_vehicles_v3`), One-Day presets (`MADURAI_RAMESWARAM_PRESET`, `CHENNAI_HERITAGE_PRESET`, `D2D_QUICK_ROUTES`; `rtt_oneday_session_v3`), Multi-Day `INITIAL_DAYS` (`rtt_multiday_session_v3`), and `LocationInput` local catalog/quick chips. Backend catalog (`destinations.py`, `/api/vehicles/defaults`) remains strictly for API backward compatibility.
- **Configurable `included_km_scope` (`"per_day"` | `"per_trip"`), `bata_days` (`0 = none`), per-day `trip_days` (rental days per segment), optional per-day `vehicleNameOverride`, and dynamic `custom_expenses[]`** across Python (`Decimal`), JS (`BigInt` paise), `TariffPanel`, calculators, Quotation Preview, ReportLab PDF, `jsPDF` fallback, and WhatsApp exports.
- **`rent_charge_total` & `distance_charge_total` split** plus `total_segment_days` and `custom_expenses_total` in multi-day summaries (invariant: `rent_charge_total_paise + distance_charge_total_paise == base_rental_paise`).
- **6 new `parity_cases.json` scenarios** (zero `bata_days`, mismatched `bata_days`, `per_trip` vs `per_day` included KM, `custom_expenses`, mixed segment days with `trip_days = 2`, empty `days = []`).

### Fixed
- **Critical Multi-Day day selection & Delete Day 1 bug:** Rebuilt `useMultiDayStore` and `MultiDayCalculator` strictly around stable unique UUID **`activeDayId`** (removed `activeDayIndex` and array-index React keys). Deleting Day 1, any middle day, or the final remaining day now works reliably, cancels in-flight distance requests on deleted days, keeps `activeDayId` pinned to the user's edited day when another day is removed, and returns to a clean `0-day` empty state with `Add Day 1`.
- Fixed `min_billing_days` comparison in `engine.py` & `pricingEngine.js` to compare against `total_segment_days` (preventing double-charging on multi-day segments) and return `chargeable_days = 0` when `days = []`.
- Fixed `bata_explanation` text inside `km_wise` / `day_rent_fuel` to display `effective_bata_days` instead of `chargeable_days`.
- Included `vehicle_name` on multi-day output entries in `engine.py` so day-wise vehicle overrides carry through PDF/WhatsApp exports.
- Fixed typo in `useOneDayStore.js` direct OSRM error branch (`to: pair.to.name`) and updated `Sidebar.jsx` subtitle (`Custom Tour Packages`).
- Aligned export/preview labels consistently to `KM-Based` and `Day-Rent` across `quotation_service.py`, `exportService.js`, and `QuotationPreviewModal.jsx`.

### Verified
- `scripts/verify-all.ps1`: **36 backend pytest passed**, **28 frontend Node tests passed**, **0 oxlint warnings/errors** (`48` files), clean Vite build (`814ms`), **`102 === 102`** catalog parity, **`DIST_CHECK_OK`**.
- Headless Chrome E2E (`verify_v5_e2e.mjs`): **ALL_V5_E2E_PASSED** (clean-slate `0 / 0` vehicles & `0` days, One-Day stop CRUD & `per_trip`/`per_day`/`bata_days=0`/custom expenses, Multi-Day 4-day mix + Delete Day 1 + Delete Day 3 + add Day + cross-day check + delete all to `0`, Preview modal logo OK, overflow `320/320`, `375/375`, `768/761`, `1366/1359`, `consoleErrors: []`, `pageErrors: []`).
- Visual PDF checks: `v5_oneday_1page.pdf` (`1` page, `Rs. 9,710.00`), `v5_multiday_mixed.pdf` (`2` balanced pages, `Rs. 44,510.00`), `v5_chrome_print_multiday.pdf` (`1` A4 page, zero blank trailing Page 2, `₹11,860.00`).

---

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
