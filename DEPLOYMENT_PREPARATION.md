# Rithish Tours & Travels V3.0 — Deployment Preparation Guide

**Project:** Rithish Tours & Travels — Vehicle Distance & Tour Tariff Calculator (V3.0)  
**Target Stack:** GitHub + **Cloudflare Pages Free** (Frontend) + **Render Free** (FastAPI Backend)  
**Date:** 2026-12-26  
**Status:** Prepared locally for manual upload & deployment (**nothing was deployed automatically**).

> [!IMPORTANT]
> - Existing architecture (React 19 + Vite 8 + Zustand frontend, stateless Python FastAPI backend) was **preserved without rebuilding**.
> - **Zero** changes were made to `src/`, `backend/app/`, tariff calculations, routing, UI, or existing features.
> - Separate business website (`https://rithishtoursandtravels.in/`) was **not** modified.
> - No real `.env` files, API keys, passwords, or secrets were added or exposed.

---

## 1. Root Directories Identified

| Component | Directory (Relative to Repo Root) | Key Entry / Manifest Files | Build / Start |
| --- | --- | --- | --- |
| **Frontend** (React + Vite) | `.` *(repository root)* | `package.json`, `package-lock.json`, `vite.config.js`, `index.html`, `src/main.jsx`, `public/` | `npm run build` → `dist/` |
| **Backend** (Python FastAPI) | `backend` | `backend/requirements.txt`, `backend/app/main.py`, `backend/tests/` | `uvicorn app.main:app --host 0.0.0.0 --port $PORT` |

- **Git Remote Already Configured:** `tarrifcalculate` → `https://github.com/rithusanju2021-gif/tarrifcalculate.git`
- **Current Branch:** `main` (existing initial commit `8c9a572 Initial upload - RTT Tariff Calculator`; V2/V3 changes are currently uncommitted in the working tree).
- **Local Env File Detected (Ignored):** `.env.local` exists locally (548 bytes) and is strictly ignored by `.gitignore`. Its contents were never printed or staged.

---

## 2. Clean Project Folder Structure (Upload Scope)

*(Excludes `node_modules/`, `backend/venv/`, `.venv/`, `venv/`, `dist/`, `build/`, `__pycache__/`, `.pytest_cache/`, `.git/`, and `.env.local`.)*

```text
RTTTarrif/
├── .env.example                 # Frontend placeholder env vars
├── .gitignore                   # Updated & verified exclusion rules
├── .oxlintrc.json               # Oxlint config
├── DEPLOYMENT_PREPARATION.md    # This guide
├── LICENSE
├── README.md
├── RTT_V3_FINAL_INDEPENDENT_AUDIT.md
├── index.html
├── package.json
├── package-lock.json
├── render.yaml                  # Render Free Blueprint config
├── vercel.json                  # Preserved optional Vercel config
├── vite.config.js
├── public/
│   ├── _headers                 # NEW: Cloudflare Pages security & cache headers
│   ├── _redirects               # NEW: Cloudflare Pages SPA fallback
│   ├── favicon.svg
│   └── icons.svg
├── src/
│   ├── api/client.js
│   ├── components/
│   │   ├── dashboard/DashboardOverview.jsx
│   │   ├── history/SessionHistoryView.jsx
│   │   ├── layout/{Header,MobileNav,Sidebar}.jsx
│   │   ├── multiday/MultiDayCalculator.jsx
│   │   ├── oneday/OneDayCalculator.jsx
│   │   ├── settings/TariffSettingsView.jsx
│   │   ├── shared/{ConfirmModal,CustomerInfoCard,DistanceBadge,ErrorBoundary,LocationInput,MethodBadge,PrintableQuotationHeader,QuotationPreviewModal,TariffPanel}.jsx
│   │   └── vehicles/VehicleManager.jsx
│   ├── data/destinations.js
│   ├── store/{pricingEngine,pricingEngine.test,useMultiDayStore,useOneDayStore,useSessionHistoryStore,useSettingsStore,useThemeStore,useVehicleStore}.js
│   ├── utils/{exports,itinerary,itinerary.test,locationSearch,locationSearch.test,storage,validators,validators.test}.js
│   ├── App.jsx
│   ├── index.css
│   └── main.jsx
└── backend/
    ├── .env.example             # Backend placeholder env vars
    ├── requirements.txt         # FastAPI + Pydantic + httpx + ReportLab + pytest
    ├── app/
    │   ├── __init__.py
    │   ├── config.py
    │   ├── main.py
    │   ├── schemas.py
    │   ├── core/{__init__,destinations,tariff_engine}.py
    │   ├── routers/{__init__,calculator,exports,health,routing,vehicles}.py
    │   └── services/
    │       ├── {__init__,exports,vehicles_catalog}.py
    │       └── routing/{__init__,base,cache,nominatim_provider,osrm_provider,service,throttle}.py
    └── tests/{__init__,parity_cases.json,test_api.py,test_geocoding.py,test_routing.py,test_tariff_engine.py}
```

---

## 3. Changes Made in This Preparation Step

| File | Action | Purpose |
| --- | --- | --- |
| [`.gitignore`](file:///c:/Users/Rithish.M/Downloads/RTTTarrif/.gitignore) | Updated | Fixed `.env.production` gap (now ignores `.env.*` and `backend/.env.*` with `!.env.example` / `!backend/.env.example`), added `*.pem`/`*.key`/`*.p12`/`*.pfx`/`*.secret`/`secrets.*`, root `*.sqlite`/`*.sqlite3`/`*.db`, `coverage/`, `.wrangler/`, `.cloudflare/`, `.ruff_cache/`, and replaced mojibake comments with clean ASCII. |
| [`public/_redirects`](file:///c:/Users/Rithish.M/Downloads/RTTTarrif/public/_redirects) | Created | Cloudflare Pages SPA fallback (`/* /index.html 200`), automatically copied to `dist/_redirects`. |
| [`public/_headers`](file:///c:/Users/Rithish.M/Downloads/RTTTarrif/public/_headers) | Created | Cloudflare Pages security headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`) and immutable 1-year caching for `/assets/*`, copied to `dist/_headers`. |
| [`render.yaml`](file:///c:/Users/Rithish.M/Downloads/RTTTarrif/render.yaml) | Updated | Changed `CORS_ALLOWED_ORIGINS` to `sync: false` with Cloudflare Pages instructions (prevents accidentally deploying with `http://localhost:5173`), updated `NOMINATIM_USER_AGENT` from `2.0` to `3.0`, and cleaned comment encoding. |
| [`.env.example`](file:///c:/Users/Rithish.M/Downloads/RTTTarrif/.env.example) | Updated | Clarified comment for Cloudflare Pages → Render placeholder URL (`VITE_API_BASE_URL` remains placeholder-only). |
| [`backend/.env.example`](file:///c:/Users/Rithish.M/Downloads/RTTTarrif/backend/.env.example) | Updated | Updated `NOMINATIM_USER_AGENT` placeholder from `2.0` to `3.0`. |
| `DEPLOYMENT_PREPARATION.md` | Created | Complete deployment preparation report and step-by-step commands. |

*(Existing `vercel.json` was left intact in case Vercel is ever needed as a fallback host.)*

---

## 4. `.gitignore` & Secret Verification

### Exclusion Check (`git check-ignore -v`)
| Path Tested | Status | Matched Rule |
| --- | :---: | --- |
| `.env` | **IGNORED** | `.gitignore:25:.env` |
| `.env.local` | **IGNORED** | `.gitignore:95:*.local` |
| `.env.production` | **IGNORED** | `.gitignore:26:.env.*` *(previously NOT ignored — fixed)* |
| `backend/.env` | **IGNORED** | `.gitignore:28:backend/.env` |
| `backend/.env.staging` | **IGNORED** | `.gitignore:29:backend/.env.*` |
| `.env.example` | **TRACKED** | Explicitly allowed (`!.env.example`) |
| `backend/.env.example` | **TRACKED** | Explicitly allowed (`!backend/.env.example`) |
| `node_modules/` | **IGNORED** | `.gitignore:6:node_modules/` |
| `venv/`, `.venv/`, `backend/venv/` | **IGNORED** | `.gitignore:46-49` |
| `dist/` | **IGNORED** | `.gitignore:7:dist/` |
| `build/` | **IGNORED** | `.gitignore:62:build/` |
| `__pycache__/` | **IGNORED** | `.gitignore:39:__pycache__/` |
| `.pytest_cache/` | **IGNORED** | `.gitignore:67:.pytest_cache/` |
| `backend/db.sqlite3` | **IGNORED** | `.gitignore:55:*.sqlite3` |
| `test.pem` | **IGNORED** | `.gitignore:31:*.pem` |
| `secrets.json` | **IGNORED** | `.gitignore:36:secrets.*` |
| `.git/` | **EXCLUDED** | Excluded automatically by Git internals |

### Secret Scan
- Scanned **79** non-ignored source/config files for AWS keys, private key blocks, GitHub tokens, and hardcoded secret assignments (excluding `.env.local` and ignored dirs): **`SECRET_SCAN: 0 hits across 79 files`**.
- `git ls-files` confirmed no real `.env`, `node_modules`, `venv`, `__pycache__`, `dist`, `.pytest_cache`, `.sqlite`, or `.log` files are tracked (only `.env.example` and `backend/.env.example`).

---

## 5. Build & Backend Health Verification

### Frontend Production Build (`npm run build`)
- **Command:** `npm run build`
- **Vite Node Requirement:** `^20.19.0 || >=22.12.0` (verified in `node_modules/vite/package.json`)
- **Result:** **PASSED** (`exit 0`, `2340 modules transformed`, `✓ built in 6.74s` with `vite v8.4.6`)
- **Generated Cloudflare Files Verified in `dist/`:**
  - `dist/_redirects` (`19 bytes`)
  - `dist/_headers` (`239 bytes`)
  - `dist/index.html` (`1325 bytes`)
- **Output Chunks:** `index.html` (`1.32 kB`), `index.css` (`10.19 kB`), `rolldown-runtime` (`0.77 kB`), `ui` (`25.52 kB`), `purify.es` (`32.05 kB`), `index.es` (`151.03 kB`), `html2canvas` (`198.53 kB`), `vendor` (`209.72 kB`), `index` (`247.82 kB`), `pdf` (`399.65 kB`).

### Backend Startup & Health Endpoint (`uvicorn`)
- **Command:** `python -m uvicorn app.main:app --host 127.0.0.1 --port 8011` (in `backend/`, then cleanly stopped)
- **Endpoint Tested:** `GET http://127.0.0.1:8011/api/health`
- **Result:** **PASSED (`HTTP 200`)**
```json
{
  "status": "online",
  "service": "Rithish Tours & Travels — Vehicle Distance & Tour Tariff Calculator API",
  "version": "3.0.0",
  "environment": "development",
  "database": "none (stateless)",
  "routing_provider": "osrm",
  "routing_status": "configured",
  "geocoding_provider": "nominatim",
  "cache": {
    "routes": { "entries": 0, "max_entries": 2000, "ttl_seconds": 86400, "hits": 0, "misses": 0 },
    "geocoding": { "entries": 0, "max_entries": 2000, "ttl_seconds": 86400, "hits": 0, "misses": 0 }
  }
}
```

---

## 6. Exact GitHub Upload Instructions (Windows PowerShell)

Git is installed at `C:\Program Files\Git\bin\git.exe`. Replace the `git` alias if Git is not on your `PATH`.

```powershell
Set-Location "c:\Users\Rithish.M\Downloads\RTTTarrif"
$git = "C:\Program Files\Git\bin\git.exe"

# 1. Review all pending changes (verify no .env.local / venv / node_modules / dist appear)
& $git status

# 2. Stage all project files (respects updated .gitignore)
& $git add -A

# 3. Safety check before committing — confirm NO real secrets or ignored folders are staged
& $git diff --cached --name-only | Select-String -Pattern "(\.env$|\.env\.local|node_modules|venv|__pycache__|dist/|\.pytest_cache|\.sqlite|\.pem|\.key)"
# ^ Must print NOTHING!

# (Optional) If you prefer NOT to upload the audit report markdown file:
# & $git reset RTT_V3_FINAL_INDEPENDENT_AUDIT.md

# 4. Commit V3.0 deployment-ready snapshot
& $git commit -m "Prepare RTT Tariff Calculator V3.0 for Cloudflare Pages and Render"

# 5. Push to the EXISTING GitHub remote named 'tarrifcalculate'
& $git push tarrifcalculate main
```

*(If uploading to a brand-new GitHub repository instead, add it with `& $git remote add origin https://github.com/<your-user>/<your-repo>.git` and run `& $git push -u origin main`.)*

---

## 7. Exact Render Free Deployment Settings (Backend)

### Option A — Blueprint (Recommended, uses `render.yaml`)
1. Open [Render Dashboard](https://dashboard.render.com/) → **New +** → **Blueprint**.
2. Connect GitHub repository `rithusanju2021-gif/tarrifcalculate`, branch `main`.
3. Render reads `render.yaml` automatically (`plan: free`, `region: singapore`, `rootDir: backend`, `healthCheckPath: /api/health`).
4. When prompted for **`CORS_ALLOWED_ORIGINS`**, initially enter `http://localhost:5173` (or wait until Step 8 gives you the `*.pages.dev` URL, then update it with **no trailing slash**).
5. Deploy and copy your live backend URL, e.g. `https://rtt-tariff-api.onrender.com`.
6. Verify health in browser: `https://rtt-tariff-api.onrender.com/api/health` → must return `"status": "online"`.

### Option B — Manual Web Service
| Render Field | Exact Value |
| --- | --- |
| **Service Type** | Web Service (Free) |
| **Repository / Branch** | `rithusanju2021-gif/tarrifcalculate` / `main` |
| **Region** | Singapore (closest to South India) |
| **Root Directory** | `backend` |
| **Runtime** | Python 3 |
| **Build Command** | `pip install -r requirements.txt` |
| **Start Command** | `uvicorn app.main:app --host 0.0.0.0 --port $PORT` |
| **Health Check Path** | `/api/health` |

### Render Environment Variables
| Key | Value |
| --- | --- |
| `PYTHON_VERSION` | `3.12.7` |
| `APP_ENV` | `production` |
| `APP_VERSION` | `3.0.0` |
| `CORS_ALLOWED_ORIGINS` | `https://<your-project>.pages.dev` *(no trailing slash; comma-separate multiple origins)* |
| `ROUTING_PROVIDER` | `osrm` |
| `OSRM_BASE_URL` | `https://router.project-osrm.org` |
| `GEOCODING_PROVIDER` | `nominatim` |
| `NOMINATIM_BASE_URL` | `https://nominatim.openstreetmap.org` |
| `NOMINATIM_USER_AGENT` | `RithishToursTariffCalculator/3.0 (contact: support@rithishtoursandtravels.in)` |
| `UPSTREAM_TIMEOUT_SECONDS` | `8.0` |
| `UPSTREAM_MIN_INTERVAL_SECONDS` | `1.1` |
| `CACHE_TTL_SECONDS` | `86400` |
| `CACHE_MAX_ENTRIES` | `2000` |
| `RATE_LIMIT_PER_MINUTE` | `120` |

> Never put `ORS_API_KEY` or any private secret into Cloudflare Pages (`VITE_*`). Only add optional paid provider keys on Render if ever adopted later.

---

## 8. Exact Cloudflare Pages Free Deployment Settings (Frontend)

1. Open [Cloudflare Dashboard](https://dash.cloudflare.com/) → **Workers & Pages** → **Create** → **Pages** → **Connect to Git**.
2. Select GitHub repository `rithusanju2021-gif/tarrifcalculate`, branch `main`.
3. Configure **Build Settings**:

| Cloudflare Pages Field | Exact Value |
| --- | --- |
| **Production Branch** | `main` |
| **Framework Preset** | `Vite` (or `None`) |
| **Root Directory** | *(leave blank / `/`)* |
| **Build Command** | `npm run build` |
| **Build Output Directory** | `dist` |

4. Add **Environment Variables** (Production & Preview):

| Key | Value |
| --- | --- |
| `NODE_VERSION` | `22` *(required: Vite 8 needs Node `^20.19.0 \|\| >=22.12.0`)* |
| `VITE_API_BASE_URL` | `https://<your-render-service>.onrender.com/api` *(no trailing slash, ends with `/api`)* |

5. Deploy. Copy your assigned frontend URL, e.g. `https://rtt-tariff.pages.dev`.
6. **Final Cross-Wire (Required):** Go back to **Render → `rtt-tariff-api` → Environment**, set `CORS_ALLOWED_ORIGINS` to `https://<your-project>.pages.dev` (exact origin, **no trailing slash**), and save (Render auto-redeploys).
7. Open `https://<your-project>.pages.dev` and confirm the header status badge shows **`API Online`** (note: first load after idle may show **`Waking Up`** for 30–60s).

---

## 9. Free-Tier Limitations & Pre-Launch Reminder

- **Render Free:** Sleeps after ~15 minutes of inactivity; first request experiences ~30–60s cold start; in-memory route/geo cache and rate-limit counters reset on restart/sleep; shared egress IP with other free apps can occasionally hit public OSRM/Nominatim limits.
- **Cloudflare Pages Free:** Static hosting only (fast global CDN, SPA routing handled by `public/_redirects`, security headers handled by `public/_headers`); build-minute and deployment limits apply.
- **No Database:** Vehicle fleet settings persist in browser `localStorage`; active drafts & session history persist in `sessionStorage` until tab close.
- **Pre-Launch Code Quality Note:** As documented in [`RTT_V3_FINAL_INDEPENDENT_AUDIT.md`](file:///c:/Users/Rithish.M/Downloads/RTTTarrif/RTT_V3_FINAL_INDEPENDENT_AUDIT.md) (not changed here per instructions), consider addressing `AUD-001` through `AUD-006` (multi-day halt coordinates, `0 → 250` reload bug, WhatsApp/PDF/Preview multi-day breakdown omissions, 1-decimal rounding mismatch, and `X-Forwarded-For` rate-limit bypass) and completing live mobile browser testing before opening publicly to customers.
