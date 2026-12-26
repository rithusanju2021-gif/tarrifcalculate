# Architecture — RTTTarrif (Vercel + Render)

## Deployment Topology

```mermaid
flowchart TB
  GH["GitHub Private Repo (tarrifcalculate)"]
  GH -->|"Auto-deploy root: frontend/"| Vercel["Vercel (React 19 + Vite 8 Static SPA)"]
  GH -->|"Auto-deploy root: backend/"| Render["Render Python Web Service (FastAPI + Uvicorn)"]
  Client["Customer / Operator Browser"] -->|"HTTPS"| Vercel
  Client -->|"HTTPS REST API\n(CORS Allowlist + Scoped Preview Regex)"| Render
  Render -->|"Throttled >=1.1s + Retry + TTL Cache"| OSRM["Public OSRM API"]
  Render -->|"Explicit Global Search + TTL Cache"| Nom["Public Nominatim API"]
  Client -.->|"Offline / >30 Stops Direct Fallback"| OSRM
```

## Layer Responsibilities

### Frontend (`frontend/`)
- **`config/env.js` & `utils/apiUrl.js`:** Normalizes `VITE_API_BASE_URL` (accepts bare `https://your-backend.onrender.com` or `.../api`).
- **`hooks/useBackendHealth.js`:** Probes `/api/health` and auto-retries up to 2 times (`12s` delay) during Render Free cold starts.
- **`pages/` & `App.jsx`:** `DashboardPage` loads eagerly; `OneDayTripPage`, `MultiDayTourPage`, `VehiclesPage`, `TariffSettingsPage`, and `SessionHistoryPage` load via `React.lazy`.
- **`components/common/`:** Reusable `TariffPanel` (2-method `Kilometer-Based` / `Day-Rent-Based` selector, `included_km_scope` toggle, `bata_days`, mutually exclusive batta mode, compare toggle, standard + dynamic `custom_expenses[]`, optional `Apply This Method & Rates to All Days`), `LocationInput` (manual global entry + live OSM Nominatim `Search OSM`, zero predefined chips), `QuotationPreviewModal`, `PrintableQuotationHeader`, `DistanceBadge`, `MethodBadge`, `CustomerInfoCard`, `ConfirmModal`, `ErrorBoundary`.
- **`services/`:** `apiClient.js` (Axios + direct OSRM fallback), `exportService.js` (ReportLab PDF client + lazy `jsPDF` fallback + unified WhatsApp), `storageService.js` (error-guarded `localStorage` / `sessionStorage`).
- **`store/`:** Zustand stores (`useOneDayStore` `v3`, `useMultiDayStore` `v3` strictly keyed by stable UUID `activeDayId` with 0 initial days, `useVehicleStore` `v3` with 0 initial predefined vehicles, `useSettingsStore`, `useSessionHistoryStore`, `useThemeStore`) + exact `BigInt` integer-paise `pricingEngine.js`.
- **`utils/itinerary.js`:** Pure route-pair builder, validation, leg-preservation merge (`mergeLegsPreservingValid`), and `markLegsNeedingRecalcForStop` (never wipes manual leg KM on endpoint edit).
- **`public/`:** Static assets including `Centered Rithish Tours Logo.png` (no space before `.png`), `_headers`, `_redirects`, `favicon.svg`, `icons.svg`.

### Backend (`backend/`)
- **`app/api/routes/`:** Thin REST endpoints (`health`, `vehicles`, `routing`, `calculator`, `exports`) wired via `dependencies.py`.
- **`app/core/tariff_engine/engine.py`:** Exact `Decimal` (`ROUND_HALF_UP`) calculation engine (`km_wise`, `day_rent` with `per_day`/`per_trip` included KM, `bata_days`, `custom_expenses[]`, plus 7 legacy modes; mutually exclusive batta; separate per-day + package expenses; `total_segment_days` min-day check; `rent_charge_total` + `distance_charge_total` split).
- **`app/core/distance_engine/`:** `RoutingProvider` ABC, pooled `OSRMRoutingProvider` with transient retry, `TTLCache` with proactive expiry sweep, loop-safe `AsyncHostThrottler`, and `RoutingService` (2-opt for round-trip & one-way).
- **`app/core/location_engine/`:** 102-entry offline South India catalog + policy-compliant global `NominatimGeocodingProvider` (extracts `place_id`, `district`, `state`, `country`).
- **`app/core/security.py`:** LRU rate limiter, safe proxy IP resolution, `128 KB` body-size middleware, security headers & HSTS.
- **`app/services/`:** `quotation_service.py` (ReportLab PDF with logo on Page 1 & Pages 2+, `KeepTogether` pagination + unified WhatsApp) & `vehicle_catalog_service.py`.

## Database Decision
**No permanent database is used.** Vehicle tariffs and company letterhead live in browser `localStorage` (with validated JSON export/import backup), active trip drafts and calculation history live in `sessionStorage`, and backend caches/rate limits are ephemeral in-memory structures.

## Related Docs
- [`TARIFF_CALCULATIONS.md`](TARIFF_CALCULATIONS.md)
- [`PDF_GENERATION.md`](PDF_GENERATION.md)
- [`API_DOCUMENTATION.md`](API_DOCUMENTATION.md)
- [`DEPLOYMENT.md`](DEPLOYMENT.md)
- [`SECURITY.md`](SECURITY.md)
- [`TESTING.md`](TESTING.md)
