# RTTTarrif — Rithish Tours & Travels Vehicle Distance & Tour Tariff Calculator

Production-ready, stateless full-stack vehicle distance & tour tariff calculator built exclusively for **Rithish Tours & Travels**, prepared for **private GitHub + Vercel (Frontend) + Render (Backend)** deployment (`APP_VERSION` / `package.json`: `3.2.0`).

> **Core Rule:** Unified single-page **Tariff Calculator** supporting **Local Trip**, **One-Day Trip**, and **Multi-Day Tour Package** modes across all **6 South Indian states** (`124` predefined names) and **11 vehicle names** (no seating capacity). Central automatic rules calculate vehicle rental, included/extra KM, driver batta, and **configurable estimated** toll/parking allowances. **Missing rates are never silently assumed ₹0** (`null` triggers explicit warnings). **Customer PDFs, Previews, Print & WhatsApp hide all leg distances, daily KM/cost breakdowns, and internal formulas.**

> **Website Protection:** Completely independent from `https://rithishtoursandtravels.in/`. Nothing in this repository modifies that website.

---

## 1. Key Modules & Features

1. **Unified Single-Page Tariff Calculator (`UnifiedCalculatorPage.jsx` / `UnifiedCalculator.jsx`)**
   - Segmented tabs on one page switch cleanly between **Local Trip**, **One-Day Trip**, and **Multi-Day Tour** without reloading.
   - **Local Trip:** Starting location, optional stops, final destination, return journey, vehicle selector, auto OSRM + manual KM fallback, local rental with **included KM allowance & extra KM calculation**.
   - **One-Day Trip:** Starting location, unlimited sightseeing destinations (add/edit/remove/reorder), return-to-start, auto OSRM + manual KM fallback, vehicle-specific one-day rules.
   - **Multi-Day Tour Package:** Unlimited days (`activeDayId` UUID fix, `Number of Travel Days` + `Set Days`, delete Day 1 cleanly), multiple destinations per day, overnight halt + `Sync → Day N`, automatic day count, day-wise Admin distances, total tour coverage.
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

5. **Strict Admin View vs Customer PDF Separation**
   - **Admin View (on-screen only):** Leg distances, day-wise distances/costs, configuration source badges (`Vehicle Rate`, `Central Rule`, `Est. Allowance`, `Admin Override`), internal formulas, warnings.
   - **Customer PDF / Preview / Print / WhatsApp (`customer_safe: true` by default):** Official logo (`frontend/public/Centered Rithish Tours Logo.png`), quotation number (`RTT-YYYYMMDD-XXXX`), trip type, customer details, travel dates, starting point, **destination summary (place names ONLY)**, vehicle name (no capacity), trip duration, **Total Kilometre Coverage ONLY**, `Total Rental`, `Toll Charges (Estimated)`, `Parking Charges (Estimated)`, `Driver Batta`, Other/Discount (if > 0), **Final Trip Amount**, Terms & Contact. **Never** renders leg distances, daily KM/costs, or internal formulas. See [`docs/PDF_GENERATION.md`](docs/PDF_GENERATION.md).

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

Latest verified results:
- **Backend `pytest` (`verify-all.ps1`):** `38 passed, 2 warnings` (`22.40s`; pre-existing FastAPI/Starlette deprecation warnings)
- **Frontend `npm test` (`verify-all.ps1`):** `33 passed, 0 failed` (`1342.68ms`)
- **Frontend `oxlint` (final):** `0 warnings, 0 errors` (`55` files, `517ms`)
- **Frontend `vite build` (final):** Passed (`1.30s`; `UnifiedCalculatorPage` `78.91 kB`, `jsPDF` lazy `398.76 kB`; 1 pre-existing `[INEFFECTIVE_DYNAMIC_IMPORT]` note on `apiClient.js`)
- **Catalog parity (`verify-all.ps1`):** `102 === 102` Python ↔ JS entries (`124` combined 6-state UI destinations)
- **Dist check (`verify-all.ps1`):** `DIST_CHECK_OK`
- **Live Chrome E2E (`verify_v7_e2e.mjs`):** `ALL_V7_E2E_PASSED` (5-item nav, unconfigured warnings before setup, UI vehicle config + reload persistence, Local `₹3,640.00` with `Madurai` + custom `Alagar Kovil`, Admin Adjustments `₹3,790.00` without double-charging, One-Day `₹5,600.00`, Multi-Day `Set Days 3` + Delete Day 1 + `Bengaluru`/`Hyderabad`/`Puducherry` `₹8,700.00`, strict Customer Preview & `.print-only` sheet checks, zero horizontal overflow at `320px`, `375px`, `768px`, `1366px`, zero console/page errors).
- **3 Visually Inspected Customer PDFs:** `v7_customer_local.pdf` (`1` page, `Rs. 3,640.00`), `v7_customer_oneday.pdf` (`1` page, `Rs. 5,600.00`), `v7_customer_multiday.pdf` (`1` page, `Rs. 26,750.00`).

---

## 5. Known Limitations
- **No live toll or parking API:** Central toll and parking rules are configurable **estimates** (`is_estimate: true`), clearly labeled `(Estimated)` / `(Est.)`.
- **No permanent database:** Stateless FastAPI API; fleet/tariff rules/custom destinations persist in browser `localStorage`, active drafts & session quotes in `sessionStorage`.
- **Render Free cold start:** Sleeps after ~15 min idle (~30–60s wake-up); in-memory cache/rate limiter reset on restart.
- **Public OSRM / Nominatim:** Free best-effort usage policies; manual KM entry is always available.
- **Helvetica `Rs. ` prefix:** Downloaded PDFs render ASCII `Rs. ` instead of `₹` (built-in Helvetica lacks the `₹` glyph); browser print & WhatsApp keep `₹`.
- **Unverified externally in this environment:** Live deployed Render URL was not tested (`frontend/.env.local` targets `http://127.0.0.1:8000/api`), `pip-audit` is not installed in `backend/venv`, and visual PDF inspection used ReportLab server PDFs (not rendered `jsPDF` fallback pages).
- **Legacy standalone files preserved:** `LocalSightseeingPage.jsx`, `OneDayTripPage.jsx`, `MultiDayTourPage.jsx`, and `GET /api/vehicles/defaults` stay on disk for compatibility while active navigation uses `UnifiedCalculatorPage.jsx`.
