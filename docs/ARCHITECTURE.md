# Architecture — RTTTarrif v3.2 (Vercel + Render)

## Deployment Topology

```mermaid
flowchart TB
  GH["GitHub Private Repo (tarrifcalculate)"]
  GH -->|"Auto-deploy root: frontend/"| Vercel["Vercel (React 19 + Vite 8 Static SPA)"]
  GH -->|"Auto-deploy root: backend/"| Render["Render Python Web Service (FastAPI + Uvicorn)"]
  Client["Customer / Operator Browser"] -->|"HTTPS"| Vercel
  Client -->|"HTTPS REST API\n(CORS Allowlist + Scoped Preview Regex)"| Render
  Render -->|"Throttled >=1.1s + Retry + TTL Cache"| OSRM["Public OSRM API"]
  Render -->|"Explicit Search Only + TTL Cache"| Nom["Public Nominatim API"]
```

## Layer Responsibilities

### Frontend (`frontend/`)
- **`config/env.js` & `utils/apiUrl.js`:** Normalizes `VITE_API_BASE_URL` (accepts bare `https://your-backend.onrender.com` or `.../api`).
- **`hooks/useBackendHealth.js`:** Probes `/api/health` and auto-retries up to 2 times (`12s` delay) during Render Free cold starts.
- **`pages/` & `App.jsx`:** `DashboardPage` loads eagerly; `OneDayTripPage`, `MultiDayTourPage`, `VehiclesPage`, `TariffSettingsPage`, and `SessionHistoryPage` load via `React.lazy`.
- **`services/`:** `apiClient.js` (Axios + direct OSRM fallback), `exportService.js` (backend PDF + lazy `jsPDF` + unified WhatsApp), `storageService.js` (error-guarded `localStorage` / `sessionStorage`).
- **`store/`:** Zustand state + exact `BigInt` integer-paise `pricingEngine.js`.

### Backend (`backend/`)
- **`app/api/routes/`:** Thin REST endpoints (`health`, `vehicles`, `routing`, `calculator`, `exports`) wired via `dependencies.py`.
- **`app/core/tariff_engine/`:** Exact `Decimal` (`ROUND_HALF_UP`) calculation engine matching JS paise identically.
- **`app/core/distance_engine/`:** `RoutingProvider` ABC, pooled `OSRMRoutingProvider` with transient retry, `TTLCache` with proactive expiry sweep, loop-safe `AsyncHostThrottler`, and `RoutingService` (2-opt for round-trip & one-way).
- **`app/core/location_engine/`:** 102-entry South India catalog + policy-compliant `NominatimGeocodingProvider`.
- **`app/core/security.py`:** LRU rate limiter, safe proxy IP resolution, `128 KB` body-size middleware, security headers & HSTS.
- **`app/services/`:** `quotation_service.py` (ReportLab PDF + unified WhatsApp) & `vehicle_catalog_service.py`.

## Database Decision
**No permanent database is used.** Vehicle tariffs/letterhead live in browser `localStorage` (with JSON export/import backup), active trip drafts & history live in `sessionStorage`, and backend caches are ephemeral in-memory LRU/TTL structures. This eliminates database hosting costs, migrations, backups, and credential surface.
