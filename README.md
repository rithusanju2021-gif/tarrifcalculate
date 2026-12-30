# RTTTarrif — Rithish Tours & Travels Vehicle Distance & Tour Tariff Calculator

Production-ready, stateless full-stack vehicle distance & tour tariff calculator built exclusively for **Rithish Tours & Travels**, prepared for **private GitHub + Vercel (Frontend) + Render (Backend)** deployment (`APP_VERSION` / `package.json`: `3.2.0`).

> **Core Rule:** Unified single-page **Tariff Calculator** supporting **Local Trip**, **One-Day Trip**, and **Multi-Day Tour Package** modes across all **6 South Indian states** (`124` predefined names) and **11 vehicle names** (no seating capacity). **Manual `Total Trip KM` entry is mandatory** across all three modes — blank by default, never auto-calculated from stops or map APIs, and the **sole** distance driving the automatic **300 km/day** threshold switch (configurable in Tariff Settings & Vehicles). **Customer PDFs, Previews, Print & WhatsApp show only the entered Total KM, days, method, breakdown, additional charges, and Final Grand Total — never individual leg distances.**

> **Website Protection:** Completely independent from `https://rithishtoursandtravels.in/`. Nothing in this repository modifies that website.

---

## 1. Key Modules & Features

1. **Unified Single-Page Tariff Calculator (`UnifiedCalculatorPage.jsx` / `UnifiedCalculator.jsx`)**
   - Segmented tabs on one page switch cleanly between **Local Trip**, **One-Day Trip**, and **Multi-Day Tour** without reloading.
   - **Local Trip:** Starting location, optional stops, final destination, return journey, vehicle selector, mandatory manual **`Total Trip KM *`**, local rental rules.
   - **One-Day Trip:** Starting location, unlimited sightseeing destinations (add/edit/remove/reorder, place names only), return-to-start, mandatory manual **`Total Trip KM *`**, vehicle-specific one-day rules.
   - **Multi-Day Tour Package:** Unlimited days (`activeDayId` UUID fix, `Number of Travel Days` + `Set Days`, delete Day 1 cleanly), multiple destinations per day (place names only), overnight halt + `Sync → Day N`, automatic day count, mandatory manual **`Total Trip KM *`**.
   - **5-item clean navigation** (`Dashboard`, `Tariff Calculator`, `Vehicles`, `Tariff Settings`, `Session History` / mobile `Home`, `Calculate`, `Fleet`, `Rules`, `Saved`); legacy standalone page files are preserved on disk.

2. **6-State South India Destination Database (`124` Unique Names + Custom CRUD)**
   - Combined `TN_KERALA_DESTINATIONS` + `SOUTH_INDIA_DESTINATIONS` deduplicated in `useDestinationStore.js`: **Tamil Nadu (54)**, **Kerala (33)**, **Karnataka (14)**, **Andhra Pradesh (12)**, **Telangana (7)**, **Puducherry (4)**.
   - Searchable dropdown grouped by state + **add / edit / delete custom destinations** (`DestinationManager.jsx` in **Tariff Settings**) + live global OpenStreetMap `Search OSM` fallback. Names carry **no predefined distances or tariffs**.

3. **Vehicle Names & Optional Vehicle-Specific Tariff Profiles**
   - Editable list of 11 names (`rtt_vehicles_v4`): `Swift Dzire`, `Toyota Etios`, `Maruti Ertiga`, `Toyota Innova`, `Toyota Innova Crysta`, `Toyota Innova Hycross`, `Tempo Traveller`, `Force Urbania`, `Mini Bus`, `Bus`, `Other / Custom Vehicle`.
   - **Zero seating capacity** displayed anywhere (UI, dropdowns, Dashboard, Preview, Print, WhatsApp, or PDF).
   - Optional vehicle-specific tariff profiles default to `null` (unconfigured warning) until edited or imported via explicit **`Load Backend Catalog Rates`** button (`GET /api/vehicles/defaults`).

4. **Central Automatic Charge Rules & Shared Calculation Source (`computeUnifiedQuotation`)**
   - Configurable in **Tariff Settings** separately for `local`, `one_day`, and `multi_day`: default method, included KM, per-day driver batta, **toll allowance** (`per_trip` / `per_day` / `per_km`), **parking allowance** (`per_trip` / `per_day` / `per_stop`), optional other charge.
   - **Transparent Estimates:** There is no live toll/parking API; central toll & parking allowances are explicitly labeled **`(Estimated)` / `(Est.)`**.
   - **No Silent Zeroing:** Unconfigured (`null`) fields trigger clear warnings; explicit `0` means configured ₹0.
   - **Collapsible Admin Adjustments:** Overrides replace (never double-charge) automatic rules. Exact `BigInt` integer-paise math in JS (`computeUnifiedQuotation` + `calculateTripTariff`).

5. **Mandatory Manual `Total Trip KM`, 300 km Threshold & Customer PDF**
   - **Unified Calculator & Dashboard:** One required **`Total Trip KM *`** input (`id="uc-total-trip-km"`) persisted per mode (`manualTotalKmOverride` / `packageTotalKmOverride`); adding/reordering stops or toggling return passes `{ skipRoute: true }` so **zero** routing/OSRM API calls fire. Blank KM triggers a validation prompt before PDF download or Save.
   - **Auto 300 km/day Threshold (`legacy_fuel`, configurable):** `≤ 300 km/d` → `Day Rent + (Entered KM × Fuel/KM) + Driver Batta`; `> 300 km/d` → `(Entered KM × Per-KM Rate) + Driver Batta` (Day Rent & Fuel hidden). Driver Batta is added exactly once, followed by Toll, Parking, and Other Expenses (optional description + amount).
   - **Customer PDF / Preview / Print / WhatsApp (`customer_safe: true` by default):** Official logo (`frontend/public/Centered Rithish Tours Logo.png`), quotation number (`RTT-YYYYMMDD-XXXX`), trip type, customer details, travel dates, starting point, **destination summary (place names ONLY)**, vehicle name (no capacity), number of days, **Total Trip Distance (entered KM only)**, Applicable Tariff Method, charge breakdown (`Applicable Base Trip Amount`, `Driver Batta`, `Toll Charges`, `Parking Charges`, `Other Expenses`), **Final Grand Total**, Terms & Contact. **Never** renders individual destination-to-destination distances, daily KM/costs, or internal formulas. See [`docs/PDF_GENERATION.md`](docs/PDF_GENERATION.md).

---

## 2. Technology Stack & Deployment
- **Frontend (`frontend/`, Vercel Root Directory):** React 19, Vite 8, JavaScript (ESM), Zustand 5, Axios, `lucide-react`, lazy `jspdf`, custom CSS Light/Dark system, `oxlint`.
- **Backend (`backend/`, Render Root Directory):** Python `3.12` (`3.10+` locally), FastAPI, Pydantic v2, Uvicorn, `httpx`, ReportLab PDF, `pytest`.
- **Free External Routing:** OpenStreetMap OSRM & Nominatim (with full manual KM fallback; never substitutes straight-line distance).
- **Database:** None (stateless API; `localStorage` for vehicle names, custom destinations & letterhead; `sessionStorage` for active drafts & session history).
- Full deployment steps: [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md).

---

## 3. Folder Structure (Unchanged)
```text
RTTTarrif/
├── frontend/
│   ├── public/Centered Rithish Tours Logo.png   # Exact filename (no space before .png)
│   └── src/
│       ├── components/
│       │   ├── common/          # LocationInput, VehicleSelect, DestinationManager, TariffPanel, CustomerInfoCard, QuotationPreviewModal, ...
│       │   └── features/        # sightseeing/, oneday/, multiday/, vehicles/
│       ├── data/destinations.js # 52 TN/KL/Tirupati names + 102-entry parity catalog
│       ├── layouts/             # AppLayout, Header, Sidebar, MobileNav (7 tabs)
│       ├── pages/               # DashboardPage + lazy LocalSightseeingPage, OneDayTripPage, MultiDayTourPage, VehiclesPage, TariffSettingsPage, SessionHistoryPage
│       ├── services/            # apiClient, exportService, storageService
│       ├── store/               # pricingEngine, useDestinationStore, useVehicleStore, useLocalSightseeingStore, useOneDayStore, useMultiDayStore, useSettingsStore, useSessionHistoryStore
│       └── tests/               # 30 Node test runner tests
├── backend/
│   ├── app/
│   │   ├── api/routes/          # health, vehicles, routing, calculator, exports
│   │   ├── core/                # tariff_engine, distance_engine, location_engine, security
│   │   ├── schemas/requests.py  # Pydantic v2 (incl. optional tour_type)
│   │   └── services/            # quotation_service (ReportLab PDF + WhatsApp)
│   └── tests/                   # 37 pytest tests + parity_cases.json
├── docs/                        # TARIFF_CALCULATIONS, PDF_GENERATION, API_DOCUMENTATION, ARCHITECTURE, DEPLOYMENT, SECURITY, TESTING, CHANGELOG
└── scripts/                     # dev-backend.ps1, dev-frontend.ps1, verify-all.ps1
```

---

## 4. Local Setup & Verification (Windows PowerShell)
```powershell
# Backend (http://127.0.0.1:8000)
cd backend; python -m venv venv; .\venv\Scripts\Activate.ps1; pip install -r requirements.txt; Copy-Item .env.example .env
# Frontend (http://localhost:5173)
cd frontend; npm install; Copy-Item .env.example .env.local

# Run dev servers in separate terminals
.\scripts\dev-backend.ps1
.\scripts\dev-frontend.ps1

# Run full verification suite
.\scripts\verify-all.ps1
```

Latest verified results (`v10`):
- **Backend `pytest` (`verify-all.ps1`, pre-copy-edit):** `40 passed, 2 warnings` (unchanged backend; incl. auto 300 km threshold switch & Customer PDF stream separation)
- **Frontend `npm test` (`verify-all.ps1`, pre-copy-edit):** `34 passed, 0 failed`
- **Frontend `oxlint` (post-edit):** `0 warnings, 0 errors` (`55` files, `354ms`)
- **Frontend `vite build` (post-edit):** Passed (`1.97s`; `UnifiedCalculatorPage` `88.69 kB`, `jsPDF` lazy `398.76 kB`)
- **Catalog parity & Dist check (`verify-all.ps1`, pre-copy-edit):** `CATALOG_PARITY_OK: 102` (`124` combined 6-state UI destinations), `DIST_CHECK_OK`
- **Headless Chrome E2E (`verify_v10_manual_km.mjs`):** `ALL_V10_MANUAL_KM_E2E_PASSED` (blank `Total Trip KM`, zero `osrm|/api/routing|maps.googleapis` network calls, PDF blank-KM validation guard, `250 km → ₹4,550.00`, `450 km → ₹7,400.00` hiding Day Rent/Fuel, Multi-Day reload persistence `850`, zero overflow at `320/375/768/1366`).
- **Visually Inspected Artifacts:** `v10_manual_km_desktop.png` (`1366px`) and `v10_manual_km_mobile_375.png` (`375px`); ReportLab PDF template unchanged from `v9` (`v9_method_a_4550.pdf`, `v9_method_b_7950.pdf`).

---

## 5. Known Limitations
- **No live toll or parking API:** Central toll and parking rules are configurable **estimates** (`is_estimate: true`), clearly labeled `(Estimated)` / `(Est.)`.
- **No permanent database:** Stateless FastAPI API; fleet/tariff rules/custom destinations persist in browser `localStorage`, active drafts & session quotes in `sessionStorage`.
- **Render Free cold start:** Sleeps after ~15 min idle (~30–60s wake-up); in-memory cache/rate limiter reset on restart.
- **Public OSRM / Nominatim:** Free best-effort usage policies; manual KM entry is always available.
- **Helvetica `Rs. ` prefix:** Downloaded PDFs render ASCII `Rs. ` instead of `₹` (built-in Helvetica lacks the `₹` glyph); browser print & WhatsApp keep `₹`.
- **Unverified externally in this environment:** Live deployed Render URL was not tested (`frontend/.env.local` targets `http://127.0.0.1:8000/api`), `pip-audit` is not installed in `backend/venv`, and visual PDF inspection used ReportLab server PDFs (not rendered `jsPDF` fallback pages).
- **Legacy standalone files preserved:** `LocalSightseeingPage.jsx`, `OneDayTripPage.jsx`, `MultiDayTourPage.jsx`, and `GET /api/vehicles/defaults` stay on disk for compatibility while active navigation uses `UnifiedCalculatorPage.jsx`.
