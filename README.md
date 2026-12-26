# Rithish Tours & Travels — Vehicle Distance & Tour Tariff Calculator (v3.0)

Independent, responsive full-stack calculator for **Rithish Tours & Travels** with a **React + Vite** frontend and a **stateless Python FastAPI** backend (no permanent database required).

> **Website Protection Rule:** The public business website `rithishtoursandtravels.in` is completely untouched and runs separately.

---

## Architecture Overview

- **Frontend:** React 19, Vite 8, JavaScript, Zustand, custom CSS-variable Light/Dark design system + print stylesheet, `jspdf` client-side PDF fallback.
- **Backend:** Python FastAPI + Pydantic v2 + `httpx` + ReportLab PDF generator + bounded in-memory TTL cache + per-IP rate limiter + upstream host throttler.
- **Routing & Geocoding (Replaceable Provider Layer):**
  - Road driving distances via **OSRM** (`router.project-osrm.org` — configurable via `OSRM_BASE_URL` for self-hosted instances). **Never substitutes straight-line distance as road distance.**
  - Instant autocomplete via curated **South India Destinations Catalog** (Tamil Nadu, Kerala, Karnataka, Andhra Pradesh, Telangana, Puducherry — 0 external requests while typing).
  - Explicit **Search OSM** button / Enter triggers cached, throttled (`>= 1.1s` interval) **Nominatim** lookup respecting OpenStreetMap's usage policy forbidding search-as-you-type autocomplete.
- **Database:** **None required.**

---

## Data Persistence — What Stays vs What Disappears

| Storage Layer | Data Stored | When It Clears |
| :--- | :--- | :--- |
| **`sessionStorage`** | Active One-Day trip draft, active Multi-Day tour draft, Session History entries, active tab | Survives page switches & refreshes; **automatically disappears when the browser tab/window is closed** (or via *Clear Current Session*). |
| **`localStorage`** | Configured vehicle fleet tariffs, company quotation letterhead & terms, Light/Dark theme | Persists in this browser until manually reset or browser site data is cleared. Export/Import JSON backups anytime. |
| **Backend Memory Cache** | Cached OSRM legs & Nominatim search results (bounded LRU + TTL) | **Clears when the backend process restarts or spins down.** |

---

## Key Features

1. **Dashboard Overview:** Active fleet KPIs, current one-day/multi-day draft totals, backend API health badge + latency, fleet tariff snapshot, and persistence summary.
2. **One-Day Trip Calculator:** Starting location, multiple sightseeing stops, final destination, add/remove/reorder stops, return-to-start toggle, route sequence pills, leg-by-leg road distances, manual distance overrides (keyed by leg pair so reordering never corrupts overrides), inline validation, customer details, additional charges (toll/parking/permit/other), and built-in `Madurai → Rameswaram → Dhanushkodi → Pamban Bridge` preset.
3. **Multi-Day Tour Package Calculator:** Unlimited travel days across TN, KL, KA, AP, TS, and PY; add/remove/copy days; overnight halt & 1-click sync to next day's start; per-day stop reordering and tariff overrides; complete itinerary view; package minimum billing days & additional charges; day-wise summary and grand total.
4. **Vehicle Management:** Pre-seeded with Swift Dzire, Toyota Etios, Maruti Ertiga, Toyota Innova, Innova Crysta, Tempo Traveller (12- & 17-seater), and Force Urbania. Add, full edit (name, category, seats, base rent, included KM, extra KM rate, per-KM rate, min KM/day, fuel cost/km, driver bata, min billing days, default 1-day method, default multi-day method), enable/disable, delete, and reset to defaults (with accessible confirmation modals).
5. **Centralized Tariff Engine:**
   - **Day-Rent Method:** `(Chargeable Days × Day Rent) + (max(0, Total KM − Included KM) × Extra KM Rate) + (Chargeable Days × Driver Bata) + Additional Charges` *(never double-charges included KM)*
   - **Per-Kilometre Method:** `(max(Total KM, Min KM × Chargeable Days) × Per-KM Rate) + (Chargeable Days × Driver Bata) + Additional Charges`
   - **Legacy RTT Fuel/KM Method (preserved):** Method 1 (`<= Included KM`): `Day Rent + (KM × Fuel/KM) + Bata`; Method 2 (`> Included KM`): `(Entire KM × KM Rate) + Bata` with optional M1/M2 manual override.
6. **Quotations & Exports:** Printable quotation (`@media print`), downloadable PDF (FastAPI ReportLab with safe XML escaping + ASCII `Rs.` formatting, plus `jsPDF` client-side fallback when offline/sleeping), Copy WhatsApp formatted message, and direct Open WhatsApp (`wa.me`).
7. **Session History & Tariff Settings:** Reopen/compare/export quotes from the current session, customize company letterhead & terms, review exact formulas, and export/import JSON fleet configuration backups.

---

## Project Structure

```text
RTTTarrif/
├── backend/
│   ├── app/
│   │   ├── main.py                  # FastAPI factory, CORS, security headers, rate limiter
│   │   ├── config.py                # Environment configuration
│   │   ├── schemas.py               # Pydantic v2 validation & sanitization models
│   │   ├── core/
│   │   │   ├── tariff_engine.py     # Pure Decimal tariff engine (Day-Rent, Per-KM, Legacy RTT)
│   │   │   └── destinations.py      # Curated South India catalog (6 states/UTs)
│   │   ├── services/
│   │   │   ├── routing/
│   │   │   │   ├── base.py          # Abstract provider interfaces
│   │   │   │   ├── cache.py         # Bounded thread-safe TTL cache
│   │   │   │   ├── throttle.py      # Async minimum-interval host throttler
│   │   │   │   ├── osrm_provider.py # Strict road-distance OSRM provider
│   │   │   │   ├── nominatim_provider.py # Policy-compliant explicit-search Nominatim provider
│   │   │   │   └── service.py       # Replaceable RoutingService facade
│   │   │   ├── vehicles_catalog.py  # Starter read-only 8-vehicle catalog
│   │   │   └── exports.py           # Safe ReportLab PDF & WhatsApp formatters
│   │   └── routers/
│   │       ├── health.py            # GET /api/health
│   │       ├── vehicles.py          # GET /api/vehicles/defaults
│   │       ├── routing.py           # GET /api/routing/geocode, POST /leg, /multi
│   │       ├── calculator.py        # POST /api/calculator/oneday, /multiday
│   │       └── exports.py           # POST /api/exports/pdf, /whatsapp
│   ├── tests/
│   │   ├── test_tariff_engine.py    # 14 unit tests
│   │   └── test_api.py              # 8 FastAPI integration tests
│   ├── requirements.txt
│   └── .env.example
├── src/
│   ├── api/client.js                # Axios API client, health check & throttled OSRM fallback
│   ├── data/destinations.js         # Client South India catalog & quick hubs
│   ├── store/
│   │   ├── pricingEngine.js         # JS mirror of centralized tariff engine
│   │   ├── pricingEngine.test.js    # 6 Node test runner unit tests
│   │   ├── useVehicleStore.js       # Editable fleet config (localStorage)
│   │   ├── useSettingsStore.js      # Company letterhead & terms (localStorage)
│   │   ├── useSessionHistoryStore.js# Session quote history (sessionStorage)
│   │   ├── useOneDayStore.js        # One-day calculator state (sessionStorage)
│   │   ├── useMultiDayStore.js      # Multi-day tour state (sessionStorage)
│   │   └── useThemeStore.js         # Light / Dark theme toggle
│   ├── utils/exports.js             # Backend + jsPDF fallback PDF & WhatsApp helpers
│   ├── components/
│   │   ├── layout/                  # Header, Sidebar, MobileNav
│   │   ├── dashboard/               # DashboardOverview
│   │   ├── oneday/                  # OneDayCalculator
│   │   ├── multiday/                # MultiDayCalculator
│   │   ├── vehicles/                # VehicleManager
│   │   ├── settings/                # TariffSettingsView
│   │   ├── history/                 # SessionHistoryView
│   │   └── shared/                  # LocationInput, TariffPanel, CustomerInfoCard, ConfirmModal, Badges, PrintHeader, ErrorBoundary
│   ├── App.jsx
│   ├── main.jsx
│   └── index.css                    # Light/Dark design tokens & @media print rules
├── .env.example
├── package.json
├── vite.config.js
├── vercel.json
└── render.yaml
```

---

## Local Setup & Commands (Windows PowerShell)

### 1. Backend (FastAPI)

```powershell
# Create venv (if not already present)
python -m venv backend\venv

# Install dependencies
.\backend\venv\Scripts\python.exe -m pip install -r backend\requirements.txt

# Optional local env file
Copy-Item backend\.env.example backend\.env

# Run backend server
Push-Location backend
.\venv\Scripts\uvicorn.exe app.main:app --reload --host 127.0.0.1 --port 8000
Pop-Location
```

- Health check: `http://127.0.0.1:8000/api/health`
- Interactive OpenAPI docs (disabled in production): `http://127.0.0.1:8000/docs`

### 2. Frontend (React + Vite)

```powershell
npm install
Copy-Item .env.example .env.local
npm run dev
```

- Open `http://localhost:5173`

---

## Automated Testing & Production Build

```powershell
# Backend unit, routing, geocoding, parity & API integration tests (pytest)
Push-Location backend
.\venv\Scripts\pytest.exe -v
Pop-Location

# Frontend pricing parity, location search, validator & itinerary tests
npm test

# Lint & production build
npm run lint
npm run build
```

---

## Free-Tier Deployment Guide & Honest Limitations

### Step 1: Deploy FastAPI Backend on Render (Free Web Service)
1. Push repository to GitHub (`.env` and `venv/` are gitignored).
2. In Render, choose **New + → Blueprint** (uses `render.yaml`) or create a **Web Service** with:
   - Root Directory: `backend`
   - Build Command: `pip install -r requirements.txt`
   - Start Command: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
   - Health Check Path: `/api/health`
   - Set `APP_ENV=production` and `CORS_ALLOWED_ORIGINS=https://your-frontend-url` (no trailing slash).

### Step 2: Deploy React Frontend on Cloudflare Pages or Vercel
- **Cloudflare Pages (Recommended for commercial/business use):**
  - Free tier allows commercial use, unlimited static bandwidth, 500 builds/month.
  - Build command: `npm run build` | Output directory: `dist`
  - Environment variable: `VITE_API_BASE_URL=https://your-render-service.onrender.com/api`
- **Vercel (Included `vercel.json`):**
  - Hobby tier offers 100 GB/month transfer and 1M CDN requests, **but Vercel's Terms of Service restrict Hobby to personal/non-commercial use** (commercial business apps require Vercel Pro or Cloudflare Pages Free).
  - Build command: `npm run build` | Output directory: `dist`
  - Environment variable: `VITE_API_BASE_URL=https://your-render-service.onrender.com/api`

### Important Free-Tier & Public API Limitations (No Guarantees)
- **Render Free sleeping & cold starts:** Free web services spin down after **15 minutes of inactivity**. Cold starts typically take **30–60 seconds**. Free workspaces get **750 instance hours/month** (if exhausted, services suspend until next month).
- **Render ephemeral filesystem:** Local disk changes are wiped on restart/redeploy (not an issue here because this API is stateless).
- **Render resources:** ~0.1 CPU / 512 MB RAM cap.
- **Public OSRM demo server (`router.project-osrm.org`):** Intended for testing/demo (~1 req/sec, no SLA). For heavy production traffic, self-host OSRM via Docker or plug a commercial provider into `backend/app/services/routing/`.
- **Public Nominatim (`nominatim.openstreetmap.org`):** Strictly forbids search-as-you-type autocomplete and limits apps to 1 req/sec with an identifying `User-Agent`. This app complies by using the local South India catalog while typing and calling Nominatim only on explicit **Search OSM** clicks with caching and throttling.
- **No uninterrupted hosting promise:** Free tiers can change limits or pause services at any time; client-side tariff calculation, local destination catalog, and `jsPDF` fallback keep core quoting usable even during backend cold starts or outages.

---

## How to Configure Vehicle Tariffs

1. Open the **Vehicles** tab.
2. Click **Add Vehicle** or **Edit Vehicle** on any of the 8 pre-configured vehicles.
3. Configure:
   - **Base Day Rent (₹)**, **Included KM / Day**, **Extra KM Rate (₹)** *(Day-Rent method)*
   - **Per-KM Rate (₹)**, **Min KM / Day** *(Per-KM method)*
   - **Fuel / KM (₹)** *(Legacy RTT method)*
   - **Driver Bata / Day (₹)** and **Min Billing Days**
   - **Default One-Day Method** and **Default Multi-Day Method**
4. Click **Tariff Settings → Export JSON Config** to save a backup of your rates and quotation letterhead.
