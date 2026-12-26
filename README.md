# RTTTarrif — Rithish Tours & Travels Vehicle Distance & Tour Tariff Calculator

Production-ready, stateless full-stack vehicle distance & tour tariff calculator built exclusively for **Rithish Tours & Travels**, prepared for **private GitHub + Vercel (Frontend) + Render (Backend)** deployment (`APP_VERSION` / `package.json`: `3.2.0`).

> **Website Protection:** Completely independent from `https://rithishtoursandtravels.in/`. Nothing in this repository modifies that website.

---

## 1. Project Overview
RTTTarrif is a **100% user-driven** travel tariff calculator: fresh sessions start completely empty (zero predefined vehicles, destinations, presets, or sample tour days). Operators enter their own vehicles, routes (India or worldwide), road distances (via OpenStreetMap/OSRM with full manual fallback), and rates using **exactly two flexible, combinable calculation methods** (**Kilometer-Based** and **Day-Rent-Based** with configurable per-day or per-trip included KM). Quotations export cleanly to ReportLab PDF, lazy `jsPDF` fallback, A4 browser print, and WhatsApp — with zero permanent database and zero mandatory paid APIs.

---

## 2. Core Features

- **100% User-Driven (Zero Predefined Data in UI):**
  - Fresh load starts with `0` vehicles (`rtt_vehicles_v3`), `0` One-Day stops/presets (`rtt_oneday_session_v3`), `0` Multi-Day tour days (`rtt_multiday_session_v3`), and zero hardcoded location quick chips.
  - Operators type vehicle names inline or manage their own custom fleet in **Vehicles** (stored in `localStorage`).
- **Two Flexible, Combinable Tariff Calculation Methods (`Kilometer-Based` & `Day-Rent-Based`):**
  - **Kilometer-Based (`km_wise`):** `(Total Distance × Rate/KM) + Driver Batta + Expenses (+ Night − Discount)`.
  - **Day-Rent-Based (`day_rent`):** `(Rental Days × Daily Vehicle Rent) + (max(Total Distance − Included KM, 0) × Extra KM Rate) + Driver Batta + Expenses (+ Night − Discount)`. Configurable **`included_km_scope`**: `per_day` (`Included KM × Rental Days`) or `per_trip` (entire trip).
  - Exact parity between Python `Decimal` (`ROUND_HALF_UP`) and JavaScript `BigInt` integer paise with Indian Lakh/Crore formatting (`₹12,34,567.89`).
  - Full formula reference & worked examples: [`docs/TARIFF_CALCULATIONS.md`](docs/TARIFF_CALCULATIONS.md).
- **One-Day Trip Calculator:**
  - Editable starting location, unlimited sightseeing stops, final destination, add/remove/edit/reorder stops, return-to-start toggle, inline custom vehicle name (or saved vehicle dropdown), optional OSRM stop-order suggestion, editable **Rental Days**, **Kilometer-Based** / **Day-Rent-Based** toggle, **`per_day` / `per_trip` Included KM**, **Driver Batta Days** (`0 = none`), mutually exclusive **Driver Batta Mode** (`Per Day × Days` vs `Manual Total`), **Local Sightseeing KM**, independent **Total Journey Distance Override**, standard expenses, and dynamic **`+ Add Expense` (`custom_expenses[]`)**.
- **Multi-Day Tour Package Calculator (UUID `activeDayId` Fix):**
  - Unlimited tour days managed strictly by stable unique UUID (`activeDayId`) — **deleting Day 1, any middle day, or the final remaining day** works cleanly without shifting selection or corrupting other days.
  - Add (creates completely blank days), duplicate, delete, reorder days, overnight halts with safe next-day start sync (never copies mismatched coordinates).
  - **Mixed calculation methods across segments/days:** Combine `Kilometer-Based` and `Day-Rent-Based` in any order, each with independent `trip_days` (rental days per segment), `bata_days`, `included_km_scope`, optional `vehicleNameOverride`, rates, local sightseeing KM, distance override, and per-day + dynamic custom expenses.
  - **`Apply This Method & Rates to All Days`** copies method, rates, `included_km_scope`, batta mode/value/`bata_days`, night charge, and discount while keeping each day's stops, routes, overrides, halt, and per-day expenses intact.
  - Separate **overall trip-level expenses** and custom expenses aggregated cleanly without double-counting (`rent_charge_total + distance_charge_total == base_rental`).
- **Distance Calculation & Manual Distance Entry:**
  - Manual global location entry (`Add`) always works without autocomplete; explicit **`Search OSM`** runs throttled, cached **global** Nominatim lookup (no country lock; preserves `place_id`, `district`, `state`, `country`).
  - Strict OSRM road distances (`LIVE`, `CACHED`, `MANUAL`, `MIXED`, `PARTIAL`, `UNAVAILABLE`, `TOTAL_OVERRIDE`, `NEEDS_RECALCULATION`) — **never substitutes straight-line distance**.
  - Editing a stop preserves manual distance on touching legs (`NEEDS_RECALCULATION`) and leaves unrelated manual legs untouched; per-leg `Recalc`, manual leg KM, **Local Sightseeing KM**, and independent **Total Journey Distance Override** never block quoting when external APIs fail.
  - Falls back to direct client-side OSRM when the backend sleeps or `> 30` stops are entered; deduplicates in-flight route requests and cancels requests belonging to deleted days.
- **Driver Batta & Additional Expenses:**
  - Mutually exclusive `driver_bata_mode`: **Per Day × Days** (`bata_days × driver_bata`, supports `bata_days = 0`) or **Manual Total** (`manual_driver_bata_total` once) — never both simultaneously.
  - Tracks **Toll**, **Parking**, **Other Expenses** (custom label), dynamic **`custom_expenses[]`** (`<= 30` items), optional/legacy **State Permit** & **Additional**, plus **Night Charge** and **Discount**.
- **Vehicle Management:**
  - Starts empty on fresh load (`rtt_vehicles_v3`); operators add, edit, duplicate, activate/deactivate, search, delete, clear all, and compare `Kilometer-Based` vs `Day-Rent-Based` rates inside the editor.
  - Note: backend `/api/vehicles/defaults` and the 102-entry local catalog remain on disk strictly for API backward compatibility & regression parity checks (`CATALOG_PARITY_OK: 102`).
- **PDF Quotations, Logo, Browser Print & WhatsApp:**
  - Branded Quotation Preview modal, backend **ReportLab** A4 PDF (`POST /api/exports/pdf`), lazy-loaded **jsPDF** client fallback, `@media print` A4 output, unified WhatsApp text with day-wise summaries and itemized expenses, and India `+91` `wa.me` links.
  - Embeds the official logo centered on Page 1 and repeated in the header of Pages 2+ with preserved aspect ratio and compact pagination (zero Page 1 voids, zero orphan Grand Total banners, zero blank trailing print pages).
- **Dashboard, Session History & JSON Backup/Restore:**
  - Responsive workspace (`320px`–`1920px`), Light/Dark theme, Render cold-start health pill (`Waking Up` + auto-retry), `sessionStorage` tab history, `localStorage` fleet/letterhead persistence, and validated JSON import/export (`<= 1 MB`, `<= 200` vehicles).

---

## 3. Technology Stack
- **Frontend (`frontend/`):** React 19, Vite 8, JavaScript (ESM), Zustand 5, Axios, `lucide-react`, `jspdf` (lazy dynamic import), custom CSS-variable Light/Dark design system, `oxlint`.
- **Backend (`backend/`):** Python `3.12` on Render (`3.10+` locally), FastAPI, Pydantic v2, Uvicorn, `httpx`, ReportLab PDF, `python-dotenv`, `pytest`.
- **External Free Services:** OpenStreetMap OSRM (`router.project-osrm.org`) & Nominatim (`nominatim.openstreetmap.org`).
- **Database:** **None** (stateless API + browser `localStorage` / `sessionStorage`).
- **Deployment:** **Vercel** (Frontend) + **Render** (Backend) via **Private GitHub Repository**.

---

## 4. Architecture Diagram

```mermaid
flowchart LR
  User["Browser (Desktop / Tablet / Mobile)"]
  subgraph Vercel["Vercel Free (Root: frontend/)"]
    SPA["React 19 + Vite 8 SPA\nLazy Routes + BigInt Tariff Engine\nlocalStorage + sessionStorage"]
  end
  subgraph Render["Render Free (Root: backend/)"]
    API["FastAPI + Uvicorn\nPydantic v2 + Decimal Engine\nCORS Allowlist + Rate Limit + ReportLab PDF"]
  end
  OSRM["OSRM Road Routing & Table API"]
  Nom["Nominatim Global Geocoding API"]

  User --> SPA
  SPA -->|"HTTPS JSON (VITE_API_BASE_URL)"| API
  API -->|"Throttled >=1.1s + TTL Cache + Retry"| OSRM
  API -->|"Explicit Search Only + TTL Cache"| Nom
  SPA -.->|"Offline / >30 Stops Fallback + jsPDF"| OSRM
```

See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) for full component responsibilities.

---

## 5. Verified Folder Structure

```text
RTTTarrif/
├── frontend/                  # Vercel Root Directory
│   ├── public/
│   │   ├── Centered Rithish Tours Logo.png   # Official logo (NO space before .png)
│   │   ├── _headers
│   │   ├── _redirects
│   │   ├── favicon.svg
│   │   └── icons.svg
│   ├── src/
│   │   ├── assets/
│   │   ├── components/
│   │   │   ├── common/        # ConfirmModal, CustomerInfoCard, DistanceBadge, ErrorBoundary, LocationInput, MethodBadge, PrintableQuotationHeader, QuotationPreviewModal, TariffPanel
│   │   │   └── features/      # oneday/OneDayCalculator, multiday/MultiDayCalculator, vehicles/VehicleManager
│   │   ├── config/            # env.js (normalizes VITE_API_BASE_URL)
│   │   ├── data/              # destinations.js (102 entries)
│   │   ├── hooks/             # useBackendHealth (cold-start auto-retry)
│   │   ├── layouts/           # AppLayout, Header, Sidebar, MobileNav
│   │   ├── pages/             # DashboardPage + lazy-loaded feature pages
│   │   ├── services/          # apiClient, exportService (ReportLab + lazy jsPDF), storageService
│   │   ├── store/             # pricingEngine (BigInt) + Zustand stores
│   │   ├── styles/            # index.css (responsive + @media print)
│   │   ├── tests/             # 28 Node test runner tests
│   │   ├── utils/             # apiUrl, itinerary, locationSearch, validators
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── .env.example
│   ├── package.json
│   ├── README.md
│   ├── vercel.json
│   └── vite.config.js
├── backend/                   # Render Root Directory
│   ├── app/
│   │   ├── api/
│   │   │   ├── routes/        # health, vehicles, routing, calculator, exports
│   │   │   └── dependencies.py
│   │   ├── core/
│   │   │   ├── distance_engine/ # base, cache, osrm_provider, service, throttle
│   │   │   ├── location_engine/ # destinations (102 entries), nominatim_provider
│   │   │   ├── tariff_engine/   # engine.py (Decimal rounding + paise parity)
│   │   │   └── security.py      # LRU rate limiter, safe proxy IP, 128 KB body cap, headers
│   │   ├── models/
│   │   ├── schemas/           # requests.py (Pydantic v2)
│   │   ├── services/          # quotation_service (ReportLab + WhatsApp), vehicle_catalog_service
│   │   ├── utils/             # formatting.py
│   │   ├── config.py          # Env config + startup validation + CORS regex guard
│   │   ├── main.py            # FastAPI app factory & request logging
│   │   └── worker.py          # Optional Worker adapter entrypoint
│   ├── tests/                 # 36 pytest tests + parity_cases.json
│   ├── .env.example
│   ├── pyproject.toml
│   ├── README.md
│   ├── render.yaml
│   └── requirements.txt
├── docs/
│   ├── API_DOCUMENTATION.md
│   ├── ARCHITECTURE.md
│   ├── AUDIT_CHANGELOG_V3_1.md
│   ├── CHANGELOG.md
│   ├── DEPLOYMENT.md
│   ├── DEPLOYMENT_PREPARATION.md
│   ├── PDF_GENERATION.md
│   ├── PROJECT_AUDIT.md
│   ├── RTT_V3_FINAL_INDEPENDENT_AUDIT.md
│   ├── SECURITY.md
│   ├── TARIFF_CALCULATIONS.md
│   └── TESTING.md
├── scripts/                   # dev-backend.ps1, dev-frontend.ps1, verify-all.ps1
├── .editorconfig
├── .gitignore
├── LICENSE
├── README.md
├── render.yaml                # Monorepo Render Blueprint (rootDir: backend)
└── vercel.json
```

---

## 6. Installation & Local Development (Windows PowerShell)

### Prerequisites
- **Node.js** `>= 20.19.0` & npm 10+
- **Python** `3.10+` (`3.12.7` on Render)
- **Git**

### Frontend Setup
```powershell
cd frontend
npm install
Copy-Item .env.example .env.local
```

### Backend Setup
```powershell
cd backend
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
```

### Run Locally
```powershell
# Terminal 1 — FastAPI backend (http://127.0.0.1:8000)
.\scripts\dev-backend.ps1

# Terminal 2 — Vite frontend (http://localhost:5173)
.\scripts\dev-frontend.ps1
```

---

## 7. Environment Variables

### Frontend (`frontend/.env.example`)
| Variable | Description |
| --- | --- |
| `VITE_API_BASE_URL` | Backend base URL with or without `/api` suffix (normalized automatically). Local proxy: `/api`; direct local: `http://127.0.0.1:8000`; Render: `https://your-backend.onrender.com`. Never store secrets in `VITE_*`. |

### Backend (`backend/.env.example`)
| Variable | Description |
| --- | --- |
| `APP_ENV`, `APP_VERSION`, `APP_DEBUG` | `development` or `production` (`APP_DEBUG` forced off in production; `/docs` disabled in production). |
| `CORS_ALLOWED_ORIGINS` | Exact comma-separated Vercel production origin(s), no trailing slash. Wildcard `*` forbidden in production. |
| `CORS_ALLOWED_ORIGIN_REGEX` | Optional strictly scoped regex for Vercel Preview deployments (e.g. `^https://rtt-tariff(-[a-z0-9-]+)?\.vercel\.app$`). Overbroad patterns rejected at startup. |
| `ROUTING_PROVIDER`, `OSRM_BASE_URL` | Routing provider config (default public OSRM). |
| `GEOCODING_PROVIDER`, `NOMINATIM_BASE_URL`, `NOMINATIM_USER_AGENT` | Explicit global Nominatim config & required User-Agent. |
| `ORS_API_KEY` | Optional server-side key (unused by default; never exposed to frontend). |
| `UPSTREAM_TIMEOUT_SECONDS`, `UPSTREAM_MIN_INTERVAL_SECONDS` | External API timeout (`8.0s`) and throttle interval (`1.1s`). |
| `CACHE_TTL_SECONDS`, `CACHE_MAX_ENTRIES` | Stateless bounded in-memory TTL cache settings (`86400s`, `2000`). |
| `RATE_LIMIT_PER_MINUTE`, `RATE_LIMIT_MAX_CLIENTS` | Sliding-window LRU rate limiter (`120/min`, `2000` clients). |
| `TRUST_PROXY_HEADERS` | Set `true` only behind Render's reverse proxy; `false` locally. |
| `MAX_REQUEST_BODY_BYTES` | Request payload cap (`131072` bytes / `128 KB`). |
| `RTT_LOGO_PATH` | Optional absolute override path to `Centered Rithish Tours Logo.png` for standalone backend PDF deployments. |

---

## 8. API Endpoints Summary
Full schemas & validation rules: [`docs/API_DOCUMENTATION.md`](docs/API_DOCUMENTATION.md).

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Health status, version, providers, `server_pdf_available`, cache stats |
| `GET` | `/api/vehicles/defaults` | 8 starter vehicles (`day_rent_fuel` 1D / `km_wise` MD) |
| `GET` | `/api/routing/geocode` | Local 102-entry autocomplete or explicit global Nominatim search |
| `POST` | `/api/routing/leg` | Single road-distance leg via OSRM (+ optional alternatives) |
| `POST` | `/api/routing/multi` | Multi-stop road distance (`2..30` stops, `<= 60` manual overrides) |
| `POST` | `/api/routing/optimize` | Suggests 2-opt stop order via OSRM table (non-destructive) |
| `POST` | `/api/calculator/oneday` | Exact `Decimal` calculation (`km_wise`, `day_rent` + `included_km_scope`/`bata_days`/`custom_expenses`, + 7 legacy) |
| `POST` | `/api/calculator/compare` | Side-by-side comparison across all 9 supported methods |
| `POST` | `/api/calculator/multiday` | Per-day mixed calculation (`0..90` segments), `trip_days`, `bata_days`, per-day + package `custom_expenses` |
| `POST` | `/api/exports/pdf` | A4 ReportLab PDF quotation (logo, day cards, expense summary, Grand Total) |
| `POST` | `/api/exports/whatsapp` | Unified WhatsApp quotation text with 2-decimal KM & day summaries |

---

## 9. Logo Asset, PDF & Printing Troubleshooting
- **Exact logo file path:** `frontend/public/Centered Rithish Tours Logo.png` *(no space before `.png` on disk)*.
- **Frontend URL:** `/Centered%20Rithish%20Tours%20Logo.png`.
- **Full guide:** [`docs/PDF_GENERATION.md`](docs/PDF_GENERATION.md).
- **Quick troubleshooting:**
  - *`Rs. ` instead of `₹` inside downloaded PDF:* Intentional; built-in Helvetica lacks the `₹` glyph. Browser print & WhatsApp keep `₹`.
  - *Blank PDF logo on standalone backend:* Set `RTT_LOGO_PATH` to the PNG file path.
  - *Browser print URL/date margins:* Uncheck **Headers and footers** in the Print dialog and enable **Background graphics**.
  - *Client PDF fallback message:* Shown when Render Free is cold-starting/offline or `reportlab` is absent (`501`); downloads seamlessly via lazy `jsPDF`.

---

## 10. Testing & Verification
Full report & Test 1–12 matrix: [`docs/TESTING.md`](docs/TESTING.md).

```powershell
.\scripts\verify-all.ps1
```

Latest verified results:
- **Backend `pytest`:** `36 passed, 2 warnings` (`4.16s`; pre-existing FastAPI/Starlette deprecation warnings)
- **Frontend `npm test`:** `28 passed, 0 failed` (`259.83ms`)
- **Frontend `oxlint`:** `0 warnings, 0 errors` (`48` files, `112ms`)
- **Frontend `vite build`:** Passed (`814ms`)
- **Catalog parity:** `102 === 102` Python ↔ JS entries
- **Dist check:** `DIST_CHECK_OK`
- **Live Chrome E2E (`verify_v5_e2e.mjs`):** `ALL_V5_E2E_PASSED` (clean-slate `0 / 0` vehicles & `0` days, One-Day stop CRUD & `per_trip`/`per_day`/`bata_days=0`/custom expenses, Multi-Day 4-day mix + Delete Day 1 + Delete Day 3 + add Day + cross-day check + delete all to `0`, Preview modal logo OK, overflow `320/320`, `375/375`, `768/761`, `1366/1359`, `consoleErrors: []`, `pageErrors: []`).
- **PDF & print visual checks:** ReportLab One-Day (`1` page, `Rs. 9,710.00`), ReportLab 9-segment mixed (`2` balanced pages, `Rs. 44,510.00`), Chrome `@media print` 3-segment mixed (`1` A4 page, zero blank trailing Page 2, `₹11,860.00`).

---

## 11. Deployment (Vercel + Render + Private GitHub)
Full step-by-step guide: [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md).

- **Vercel (Frontend):** Root Directory `frontend`, Framework `Vite`, Build `npm run build`, Output `dist`, Env `VITE_API_BASE_URL=https://your-backend.onrender.com` (Production & Preview).
- **Render (Backend):** Root Directory `backend`, Build `pip install -r requirements.txt`, Start `uvicorn app.main:app --host 0.0.0.0 --port $PORT`, Health Check `/api/health`, `APP_ENV=production`, `TRUST_PROXY_HEADERS=true`, exact `CORS_ALLOWED_ORIGINS` (no trailing slash), optional scoped `CORS_ALLOWED_ORIGIN_REGEX`.

---

## 12. Known Limitations
- **Render Free:** Sleeps after ~15 min idle (~30–60s cold start); in-memory cache and rate limiter reset on restart.
- **Public OSRM / Nominatim:** Free best-effort usage policies (throttled ≥1.1s, no SLA); enter manual leg KM or Total Distance Override if unavailable.
- **Logo filename nuance:** Actual file on disk is `Centered Rithish Tours Logo.png` (no space before `.png`).
- **Helvetica glyph limitation:** Downloaded PDFs render ASCII `Rs. ` rather than `₹`; browser print and WhatsApp render `₹`.
- **Browser-local persistence:** Fleet tariffs & letterhead live in `localStorage`; active drafts & session history live in `sessionStorage` and clear on tab close.
- **Unverified externally in this environment:** Live Render backend URL was not tested (`frontend/.env.local` targets `http://127.0.0.1:8000/api`), `pip-audit` is not installed in `backend/venv`, and visual PDF inspection used ReportLab PDFs and Chrome `@media print` rather than rendered `jsPDF` pages.
- **Version string:** Package metadata (`APP_VERSION` / `package.json`) remains `3.2.0` to preserve existing deployment configs and health-check test expectations.
