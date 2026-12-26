# RTTTarrif — Rithish Tours & Travels Vehicle Distance & Tour Tariff Calculator

Production-ready, stateless full-stack vehicle distance & tour tariff calculator built exclusively for **Rithish Tours & Travels**, prepared for **private GitHub + Vercel (Frontend) + Render (Backend)** deployment (`APP_VERSION` / `package.json`: `3.2.0`).

> **Core Rule:** Predefined **destination names** (Tamil Nadu, Kerala & Tirupati interstate) and predefined **vehicle names** (no seating capacity) ONLY. **All tariff rates, fuel rates, driver batta, and expenses are always entered manually.** **Local Sightseeing** is a completely independent module.

> **Website Protection:** Completely independent from `https://rithishtoursandtravels.in/`. Nothing in this repository modifies that website.

---

## 1. Key Modules & Features

1. **Predefined Destination Database (Tamil Nadu & Kerala + Custom CRUD)**
   - **52 unique predefined names** (`TN_KERALA_DESTINATIONS` in `frontend/src/data/destinations.js`):
     - **Tamil Nadu (29):** Madurai, Chennai, Coimbatore, Ooty, Kodaikanal, Rameswaram, Kanyakumari, Tirunelveli, Thoothukudi, Trichy, Thanjavur, Kumbakonam, Chidambaram, Velankanni, Nagapattinam, Thiruvannamalai, Vellore, Yercaud, Salem, Erode, Tiruppur, Dindigul, Sivaganga, Karaikudi, Chettinad, Courtallam, Hogenakkal, Mahabalipuram, Kanchipuram.
     - **Interstate (1):** Tirupati (Andhra Pradesh).
     - **Kerala (22 unique):** Munnar, Kochi, Ernakulam, Alleppey, Kumarakom, Thekkady, Wayanad, Kozhikode, Thrissur, Guruvayur, Trivandrum, Kovalam, Varkala, Kollam, Palakkad, Kannur, Kasaragod, Athirappilly, Vagamon, Sabarimala, Bekal, Idukki.
   - Searchable dropdown **grouped by state**, with **add / edit / delete custom destinations** (`useDestinationStore.js` + `DestinationManager.jsx` in **Tariff Settings**), plus live global OpenStreetMap `Search OSM` fallback.
   - Names carry **no predefined distances or tariffs**.

2. **Predefined Vehicle Names (No Capacity, No Preloaded Rates)**
   - Editable list of 11 names (`rtt_vehicles_v4`): `Swift Dzire`, `Toyota Etios`, `Maruti Ertiga`, `Toyota Innova`, `Toyota Innova Crysta`, `Toyota Innova Hycross`, `Tempo Traveller`, `Force Urbania`, `Mini Bus`, `Bus`, `Other / Custom Vehicle`.
   - **Zero seating capacity** displayed anywhere (UI, dropdowns, Dashboard, Preview, Print, WhatsApp, or PDF).
   - **Zero preloaded rates**, included KM, driver batta, or fuel rates. Reusable via searchable `VehicleSelect.jsx` across all 3 modules.

3. **Separate `Local Sightseeing` Module**
   - Completely isolated state (`useLocalSightseeingStore.js`, `rtt_local_sightseeing_v1`), page (`LocalSightseeingPage.jsx`), and nav tab (`sightseeing` / `Local`).
   - Own starting & sightseeing locations (TN/KL + custom), add/edit/remove/reorder stops, return-to-start toggle, manual local sightseeing KM override, optional OSRM routing, vehicle selector, manual tariff calculation, separate Preview, WhatsApp, Print, Session History (`local_sightseeing`), and **separate PDF export** (`tour_type: "local_sightseeing"`).

4. **One-Day Trip Calculator**
   - Start, multiple stops, final destination, return-to-start, add/edit/remove/reorder, auto OSRM + manual leg KM + total distance override, optional within-trip local KM (clearly separate from the Local Sightseeing module), vehicle selector, manual tariff methods, Preview, Print, WhatsApp, and PDF export.

5. **Multi-Day Tour Package Calculator**
   - Unlimited days managed by stable UUID **`activeDayId`** (deleting Day 1, any middle day, or the final remaining day works cleanly).
   - Direct **`Number of Days` + `Set Days`** selector (`setDayCount`) supporting `2`, `5`, `10`, etc. (preserves existing days when growing, prompts before trimming when shrinking).
   - Multiple stops per day, TN/KL searchable overnight halt picker, auto + manual distances, independent per-day calculation method & rates, `Apply This Method & Rates to All Days`, per-day & trip-level expenses, and grand total.
   - **Local Sightseeing is never auto-added** into Multi-Day totals.

6. **Exact Two Manual Calculation Methods**
   - **Method A — Kilometre Basis (`km_wise`):** `(Total KM × Rate/KM) + Driver Batta + Additional Charges + Other Expenses (+ Night − Discount)`.
   - **Method B — Day Rent Basis (`day_rent_fuel`):** `(Days × Day Rent) + (Total KM × Fuel Rate/KM) + Driver Batta + Additional Charges + Other Expenses (+ Night − Discount)`.
   - Mutually exclusive Driver Batta (`Per Day × Days` with `bata_days = 0` option, OR `Manual Total`), dynamic custom expenses, and exact Python `Decimal` ↔ JS `BigInt` integer-paise parity. See [`docs/TARIFF_CALCULATIONS.md`](docs/TARIFF_CALCULATIONS.md).

7. **3 Separate PDF Exports, Logo, Preview & Print**
   - Official logo (`frontend/public/Centered Rithish Tours Logo.png`, no space before `.png`) centered on Page 1 & repeated on Pages 2+.
   - Separate ReportLab PDFs (with lazy `jsPDF` client fallback) + A4 `@media print` + WhatsApp exports for **Local Sightseeing**, **One-Day Trip**, and **Multi-Day Tour Package** — zero seating capacity, zero blank gaps, clean page breaks. See [`docs/PDF_GENERATION.md`](docs/PDF_GENERATION.md).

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
- **Backend `pytest`:** `37 passed, 2 warnings` (`5.23s`; pre-existing FastAPI/Starlette deprecation warnings)
- **Frontend `npm test`:** `30 passed, 0 failed` (`304.46ms`)
- **Frontend `oxlint`:** `0 warnings, 0 errors` (`54` files)
- **Frontend `vite build`:** Passed (`1.34s`, zero warnings; `jsPDF` lazy `398.76 kB`)
- **Catalog parity:** `102 === 102` Python ↔ JS entries
- **Dist check:** `DIST_CHECK_OK`
- **Live Chrome E2E (`verify_v6_e2e.mjs`):** `ALL_V6_E2E_PASSED` (all 14 scenarios, reload persistence, overflow `320/320`, `375/375`, `768/761`, `1366/1359`, `ls375: 375/375`, `consoleErrors: []`, `pageErrors: []`).
- **3 Visually Inspected PDFs:** `v6_local_sightseeing.pdf` (`1` page, `Rs. 2,910.00`), `v6_oneday.pdf` (`1` page, `Rs. 4,950.00`), `v6_multiday_10days.pdf` (`2` balanced pages, `Rs. 53,650.00`).

---

## 5. Known Limitations
- **Render Free cold start:** Sleeps after ~15 min idle (~30–60s wake-up); in-memory cache/rate limiter reset on restart.
- **Public OSRM / Nominatim:** Free best-effort usage policies; manual KM entry is always available.
- **Helvetica `Rs. ` prefix:** Downloaded PDFs render ASCII `Rs. ` instead of `₹` (built-in Helvetica lacks the `₹` glyph); browser print & WhatsApp keep `₹`.
- **Unverified externally in this environment:** Live deployed Render URL was not tested (`frontend/.env.local` targets `http://127.0.0.1:8000/api`), `pip-audit` is not installed in `backend/venv`, and visual PDF inspection used ReportLab server PDFs (not rendered `jsPDF` fallback pages).
- **Backward-compat backend defaults:** `backend/app/core/location_engine/destinations.py` and `/api/vehicles/defaults` stay on disk for existing API tests; the UI uses `TN_KERALA_DESTINATIONS` (52 names) and `PREDEFINED_VEHICLE_NAMES` (11 names, zero capacity/rates).
