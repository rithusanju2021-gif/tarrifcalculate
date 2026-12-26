# RTTTarrif — Rithish Tours & Travels Vehicle Distance & Tour Tariff Calculator (v3.2)

Production-ready, stateless full-stack vehicle distance & tour tariff calculator built exclusively for **Rithish Tours & Travels**, prepared for **private GitHub + Vercel (Frontend) + Render (Backend)** deployment.

> **Website Protection:** Completely independent from `https://rithishtoursandtravels.in/`. Nothing in this repository modifies that website.

---

## 1. Introduction
RTTTarrif lets tour operators calculate verified South India road distances, exact tariff breakdowns, and print- or WhatsApp-ready quotations for one-day trips and unlimited multi-day tour packages across **Tamil Nadu, Kerala, Karnataka, Andhra Pradesh, Telangana, and Puducherry** — with zero permanent database and zero mandatory paid APIs.

## 2. Features
- **Dashboard Overview:** Active fleet count, live One-Day / Multi-Day draft totals, recent session quotes, Render API status pill with automatic cold-start retry, and persistence summary.
- **One-Day Trip Calculator:** Multiple sightseeing stops, add/remove/reorder stops, return-to-start toggle, preset circuits (`Madurai → Rameswaram → Dhanushkodi → Pamban Bridge`, Chennai Heritage), optional OSRM `/table/v1/driving/` stop-order suggestion, manual leg overrides, customer validation warnings, additional charges, and step-by-step explanation.
- **Multi-Day Tour Package Calculator:** Unlimited days, duplicate/delete/reorder days, per-day stops & tariff overrides, safe overnight halt sync (never assigns fake coordinates), full itinerary toggle, minimum billing days, and package toll/permit/parking/other charges.
- **Vehicle Management:** 8 starter vehicles (Swift Dzire, Toyota Etios, Maruti Ertiga, Toyota Innova, Innova Crysta, Tempo Traveller 12- & 17-seater, Force Urbania), search, add/edit/duplicate/toggle/delete, and tariff comparison modal. **All configured rates are preserved.**
- **Centralized Exact Tariff Engine:** Day-Rent, Per-KM (with minimum billing), and Legacy RTT M1/M2 methods — exact `Decimal` (Python) and `BigInt` integer-paise (JS) parity with genuine Indian Lakh/Crore grouping (`₹12,34,567.89`).
- **Location Search & Road Routing:** 102-entry offline South India catalog (districts, cities, pilgrimage towns, airports, railway stations, bus terminals), explicit `Search OSM` Nominatim lookup (≥1.1s throttled, cached, district extracted), strict OSRM road distances (never substitutes straight-line math), and route status badges (`LIVE`, `CACHED`, `MANUAL`, `MIXED`, `PARTIAL`, `UNAVAILABLE`).
- **Quotations & Exports:** Branded Quotation Preview modal, printable view (`@media print`), ReportLab server PDF (on Render) with lazy-loaded `jsPDF` client fallback, unified 2-decimal WhatsApp quotation text, and India `+91` `wa.me` share links.
- **Session History & JSON Backup/Restore:** `sessionStorage` tab history, `localStorage` fleet/letterhead persistence, strict validated JSON import (`<= 1 MB`, `<= 200` vehicles) with overwrite confirmation.

## 3. Technology Stack
- **Frontend (`frontend/`):** React 19, Vite 8, JavaScript (ESM), Zustand 5, Axios, `lucide-react`, `jspdf` (lazy dynamic import), custom CSS-variable Light/Dark design system, `oxlint`.
- **Backend (`backend/`):** Python 3.12 (Render), FastAPI, Pydantic v2, Uvicorn, `httpx`, ReportLab PDF, `python-dotenv`, `pytest`.
- **External Free Services:** OpenStreetMap OSRM (`router.project-osrm.org`) & Nominatim (`nominatim.openstreetmap.org`).
- **Database:** **None required** (stateless API + browser storage).
- **Primary Hosting:** **Vercel** (Frontend) + **Render** (Backend) via **Private GitHub Repository**.

## 4. Architecture Diagram

```mermaid
flowchart LR
  User["Browser (Desktop / Tablet / Mobile)"]
  subgraph Vercel["Vercel Free (Root: frontend/)"]
    SPA["React 19 + Vite 8 SPA\nLazy Routes + BigInt Tariff Engine\nlocalStorage + sessionStorage"]
  end
  subgraph Render["Render Free (Root: backend/)"]
    API["FastAPI + Uvicorn (Python 3.12)\nPydantic v2 + Decimal Engine\nCORS Regex + Rate Limit + ReportLab PDF"]
  end
  OSRM["OSRM Road Routing & Table API"]
  Nom["Nominatim Explicit Geocoding API"]

  User --> SPA
  SPA -->|"HTTPS JSON (VITE_API_BASE_URL)"| API
  API -->|"Throttled >=1.1s + TTL Cache + Retry"| OSRM
  API -->|"Explicit Search Only + TTL Cache"| Nom
  SPA -.->|"Offline Fallback (Direct OSRM + jsPDF)"| OSRM
```

## 5. Folder Structure

```text
RTTTarrif/
├── frontend/                  # Vercel Root Directory
│   ├── public/                # Static assets (+ _headers/_redirects)
│   ├── src/
│   │   ├── assets/
│   │   ├── components/
│   │   │   ├── common/        # ConfirmModal, CustomerInfoCard, DistanceBadge, ErrorBoundary, LocationInput, MethodBadge, PrintableQuotationHeader, QuotationPreviewModal, TariffPanel
│   │   │   └── features/      # oneday/, multiday/, vehicles/
│   │   ├── pages/             # DashboardPage + lazy-loaded feature pages
│   │   ├── layouts/           # AppLayout, Header, Sidebar, MobileNav
│   │   ├── hooks/             # useBackendHealth (cold-start auto-retry)
│   │   ├── services/          # apiClient, exportService (lazy jsPDF), storageService
│   │   ├── store/             # pricingEngine (BigInt) + Zustand stores
│   │   ├── data/              # destinations.js (102 entries)
│   │   ├── config/            # env.js (normalizes VITE_API_BASE_URL)
│   │   ├── utils/             # apiUrl, itinerary, locationSearch, validators
│   │   ├── styles/            # index.css
│   │   ├── tests/             # 20 Node test runner tests
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── package.json
│   ├── vite.config.js
│   ├── vercel.json            # Vercel SPA rewrites & security headers
│   ├── .env.example
│   └── README.md
├── backend/                   # Render Root Directory
│   ├── app/
│   │   ├── api/
│   │   │   ├── routes/        # health, vehicles, routing, calculator, exports
│   │   │   └── dependencies.py
│   │   ├── core/
│   │   │   ├── tariff_engine/ # Exact Decimal calculation engine
│   │   │   ├── distance_engine/ # OSRM provider (pooled + retry), TTLCache, 2-opt, throttle
│   │   │   ├── location_engine/ # 102-entry catalog + Nominatim (with district)
│   │   │   └── security.py    # LRU rate limiter, safe proxy IP, 128 KB body cap, headers
│   │   ├── services/          # quotation_service (ReportLab + WhatsApp), vehicle_catalog_service
│   │   ├── schemas/           # Pydantic v2 models
│   │   ├── models/            # Domain dataclass re-exports
│   │   ├── utils/             # formatting.py
│   │   ├── config.py          # Env config + startup validation + CORS regex guard
│   │   └── main.py            # FastAPI app factory & request logging
│   ├── tests/                 # 31 pytest unit & integration tests + parity_cases.json
│   ├── requirements.txt
│   ├── pyproject.toml
│   ├── render.yaml            # Backend-scoped Render Blueprint
│   ├── .env.example
│   └── README.md
├── docs/
│   ├── PROJECT_AUDIT.md
│   ├── ARCHITECTURE.md
│   ├── API_DOCUMENTATION.md
│   ├── DEPLOYMENT.md
│   ├── SECURITY.md
│   ├── TESTING.md
│   └── CHANGELOG.md
├── scripts/                   # dev-backend.ps1, dev-frontend.ps1, verify-all.ps1
├── render.yaml                # Monorepo Render Blueprint (rootDir: backend)
├── cloudflare/                # Optional archived Cloudflare alternative config
├── .editorconfig
├── .gitignore
├── LICENSE
└── README.md
```

## 6. Windows Prerequisites
- **Node.js** `>=20.19.0` (Node 22 LTS recommended) & npm 10+
- **Python** `3.11+` (`3.12.7` on Render)
- **Git** (`git --version` or `C:\Program Files\Git\bin\git.exe`)

## 7. Frontend Installation
```powershell
cd frontend
npm install
Copy-Item .env.example .env.local
```

## 8. Backend Installation
```powershell
cd backend
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
```

## 9. Environment Variables
- **Frontend (`frontend/.env.example`):**
  - `VITE_API_BASE_URL` — e.g. `https://your-backend.onrender.com` *(or with `/api` — normalized automatically!)*; locally use `/api` (Vite proxy) or `http://127.0.0.1:8000`.
- **Backend (`backend/.env.example`):**
  - `APP_ENV`, `APP_VERSION` (`3.2.0`), `APP_DEBUG` (`false`)
  - `CORS_ALLOWED_ORIGINS` (exact Vercel production domain, no trailing slash)
  - `CORS_ALLOWED_ORIGIN_REGEX` (optional strictly scoped preview regex, e.g. `^https://rtt-tariff(-[a-z0-9-]+)?\.vercel\.app$`)
  - `ROUTING_PROVIDER`, `OSRM_BASE_URL`, `GEOCODING_PROVIDER`, `NOMINATIM_BASE_URL`, `NOMINATIM_USER_AGENT`
  - `UPSTREAM_TIMEOUT_SECONDS`, `UPSTREAM_MIN_INTERVAL_SECONDS`, `CACHE_TTL_SECONDS`, `CACHE_MAX_ENTRIES`
  - `RATE_LIMIT_PER_MINUTE`, `RATE_LIMIT_MAX_CLIENTS`, `TRUST_PROXY_HEADERS` (`true` on Render), `MAX_REQUEST_BODY_BYTES`

## 10. Local Development
```powershell
# Terminal 1 — FastAPI (http://127.0.0.1:8000)
.\scripts\dev-backend.ps1

# Terminal 2 — Vite (http://localhost:5173)
.\scripts\dev-frontend.ps1
```

## 11. API Documentation
Full specification: [`docs/API_DOCUMENTATION.md`](docs/API_DOCUMENTATION.md). Interactive Swagger docs are enabled in development (`http://127.0.0.1:8000/docs`) and automatically disabled (`404`) when `APP_ENV=production`.

## 12. Testing
Full results & QA report: [`docs/TESTING.md`](docs/TESTING.md).
```powershell
.\scripts\verify-all.ps1
```
Runs backend `pytest` (**31 tests**), frontend `npm test` (**20 tests**), `oxlint` (**0 errors/warnings**), Vite production build (**`63.26 kB` initial app chunk**), Python ↔ JS catalog parity (**102 === 102**), and dist check.

## 13. GitHub Setup (Private Repository)
Existing remote is named **`tarrifcalculate`** (`https://github.com/rithusanju2021-gif/tarrifcalculate.git`). Ensure repository visibility is set to **Private** in GitHub Settings.
```powershell
$git = "C:\Program Files\Git\bin\git.exe"
& $git status
& $git add -A
# Verify zero real .env / venv / node_modules / dist files are staged:
& $git diff --cached --name-only | Select-String -Pattern "(\.env$|\.env\.local|node_modules|venv|__pycache__|dist/|\.pytest_cache)"
& $git commit -m "Upgrade RTTTarrif v3.2 for Vercel + Render deployment"
& $git push tarrifcalculate main
```

## 14. Vercel Deployment (Frontend)
Full walkthrough: [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md).
1. Import the private GitHub repo in [Vercel Dashboard](https://vercel.com/new).
2. Set **Root Directory:** `frontend` | **Framework:** `Vite` | **Build Command:** `npm run build` | **Output Directory:** `dist`.
3. Add **`VITE_API_BASE_URL`** = `https://your-backend.onrender.com` for both **Production** and **Preview**.
4. Deploy and copy your Vercel URL (e.g. `https://rtt-tariff.vercel.app`).

## 15. Render Deployment (Backend)
1. In [Render Dashboard](https://dashboard.render.com/) choose **New + → Blueprint** (reads root `render.yaml`) **or** **Web Service** with:
   - **Root Directory:** `backend`
   - **Build Command:** `pip install -r requirements.txt`
   - **Start Command:** `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
   - **Health Check Path:** `/api/health`
2. Set `APP_ENV=production`, `TRUST_PROXY_HEADERS=true`, `CORS_ALLOWED_ORIGINS`, and optional scoped `CORS_ALLOWED_ORIGIN_REGEX`.
3. Verify `https://your-backend.onrender.com/api/health` returns `"status": "online"`.

## 16. CORS Setup
- Never use `*` or `.*` in production (rejected at startup).
- Set `CORS_ALLOWED_ORIGINS` to your exact Vercel production domain (no trailing slash).
- Optionally set `CORS_ALLOWED_ORIGIN_REGEX` to a strictly scoped pattern for your project's Preview deployments only: `^https://your-project(-[a-z0-9-]+)?\.vercel\.app$`.

## 17. Troubleshooting
- **First load shows `Waking Up`:** Normal on Render Free (~30–60s cold start). Frontend auto-retries up to 2 times and keeps local calculations & direct OSRM fallback usable immediately.
- **CORS blocked:** Double-check no trailing slash in `CORS_ALLOWED_ORIGINS` and exact Preview URL matching `CORS_ALLOWED_ORIGIN_REGEX`.
- **OSRM `UNAVAILABLE`:** Public OSRM rate-limited or timed out — enter verified manual KM (never replaced with straight-line distance).

## 18. Security
Full details: [`docs/SECURITY.md`](docs/SECURITY.md). Includes strict CORS & regex validation, proxy-safe LRU rate limiting, `128 KB` body limit, `96 KB` `details` cap, XML-escaped PDFs, security headers (`nosniff`, `DENY`, `Referrer-Policy`, `Permissions-Policy`, HSTS in production), disabled `/docs` in production, and zero frontend secrets.

## 19. Free-Tier Limitations
- **Render Free:** Sleeps after ~15 min idle (~30–60s cold start); ephemeral in-memory cache/rate limiter reset on restart; shared egress IP with public OSRM/Nominatim limits.
- **Vercel Hobby (Free):** Personal/non-commercial plan terms apply; check Vercel billing rules before high-traffic commercial use.
- **Public OSRM / Nominatim:** Best-effort free usage policies (throttled ≥1.1s, no SLA).

## 20. Future Improvements
- Add Playwright E2E + responsive visual regression tests (320px–1920px).
- Expose `alternatives=true` routes in the One-Day UI and stop optimization inside Multi-Day editor.
- Embed Noto Sans / DejaVu subset font in ReportLab for native `₹` and Tamil script rendering.
- Run `pip-audit` and `scripts/verify-all.ps1` inside GitHub Actions CI.
