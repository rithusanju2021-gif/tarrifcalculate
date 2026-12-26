# Frontend — RTTTarrif (React 19 + Vite 8 + Zustand)

Responsive React 19 + Vite 8 + Zustand SPA (`version: 3.2.0`) configured for **Vercel** (`Root Directory: frontend`).

## Architecture & Responsibilities
- **Route-level code splitting (`src/App.jsx`):** `DashboardPage` loads eagerly; `OneDayTripPage`, `MultiDayTourPage`, `VehiclesPage`, `TariffSettingsPage`, `SessionHistoryPage`, and `jspdf` (`398.76 kB`) load lazily on demand.
- **Current Vite production bundle sizes:** `index` `85.23 kB` (`21.81 kB` gzip), `OneDayTripPage` `35.79 kB`, `MultiDayTourPage` `44.68 kB`, `VehiclesPage` `19.28 kB`, `QuotationPreviewModal` `53.03 kB`, `index.css` `13.34 kB`.
- **Tariff Engine (`src/store/pricingEngine.js`):** Exact `BigInt` integer-paise arithmetic (`ROUND_HALF_UP`) matching the Python `Decimal` backend bit-for-bit.
- **Two-Method UI Workflow (`TariffPanel.jsx`, `OneDayCalculator.jsx`, `MultiDayCalculator.jsx`, `VehicleManager.jsx`):**
  - Only **KM-Wise** (`km_wise`) and **Day-Rent** (`day_rent_fuel`, with Fuel/KM) appear in UI selectors and comparisons; older saved configs normalize automatically via `normalizeToTwoMethods()`.
  - Editable **Number of Days** (One-Day), mutually exclusive **Driver Batta Mode** (`Per Day` vs `Manual Total`), and expense fields (`additional`, `toll`, `parking`, `permit` backend-compatible, `other` + `other_label`).
  - **Multi-Day mixing:** Independent method, rates, batta mode, and individual expenses per day, plus **`Apply This Method & Rates to All Days`** (preserves each day's stops, routes, overrides, halt, and per-day expenses). Overall trip-level expenses are tracked separately in the package summary.
- **Dynamic Global Locations & Manual Distances (`LocationInput.jsx`, `useOneDayStore.js`, `useMultiDayStore.js`, `src/utils/itinerary.js`):**
  - Accepts any city, town, or landmark manually or via global OSM Nominatim search (no hardcoded country lock).
  - Supports 12+ stops, stop editing (marks touching manual legs `NEEDS_RECALCULATION` without deleting manual KM), per-leg `Recalc`, **Local Sightseeing KM**, and independent **Total Journey Distance Override** (never double-adds sightseeing KM when active).
  - Deduplicates in-flight route signatures and falls back to direct client OSRM when the backend sleeps or >30 stops are entered.
- **Logo, Preview, PDF & Browser Print (`Header.jsx`, `PrintableQuotationHeader.jsx`, `QuotationPreviewModal.jsx`, `exportService.js`, `src/styles/index.css`):**
  - Official logo loaded from `/Centered%20Rithish%20Tours%20Logo.png` (exact disk file `frontend/public/Centered Rithish Tours Logo.png`, no space before `.png`).
  - Calls backend ReportLab `/api/exports/pdf` first; falls back seamlessly to lazy-loaded `jsPDF` with identical layout structure.
  - `@media print` uses compact `@page` margins, `.print-day-block` per-day cards, `.print-grand-total` only on the compact banner + terms, `.desktop-only-table:not(.no-print)`, and `min-height: 0; height: auto; display: block;` on layout shells to prevent blank trailing pages and Page 1 voids.
- **Responsive Design (`src/styles/index.css`):**
  - Verified in headless Chrome with zero horizontal overflow at `320px`, `375px`, `768px`, and `1366px`.
  - Uses `minmax(0, 1fr)` grid tracks, mobile-stacked cards (`<= 640px`), `16px` mobile inputs (prevents iOS zoom), `42px` touch targets, horizontal pill strips (`.h-scroll-strip`), sticky mobile total bar, and safe-area bottom nav.
- **API URL Normalization & Cold-Start Resilience (`src/utils/apiUrl.js`, `src/hooks/useBackendHealth.js`):**
  - `VITE_API_BASE_URL` accepts bare Render URLs or `/api`-suffixed URLs. Auto-retries `/api/health` twice (`12s` apart) while keeping local calculations, catalog search, direct OSRM fallback, and `jsPDF` usable.

## Commands (inside `frontend/`)
```powershell
npm install
Copy-Item .env.example .env.local
npm run dev      # http://localhost:5173
npm test         # 27 unit & parity tests passing
npm run lint     # oxlint (0 errors / 0 warnings across 48 files)
npm run build    # outputs frontend/dist/
```

## Vercel Settings
- **Root Directory:** `frontend`
- **Framework Preset:** `Vite`
- **Build Command:** `npm run build`
- **Output Directory:** `dist`
- **Config File:** `frontend/vercel.json` (SPA rewrite + immutable asset caching + security headers)
- **Env Var (Production & Preview):** `VITE_API_BASE_URL=https://your-backend.onrender.com`

## Related Documentation
- [`docs/TARIFF_CALCULATIONS.md`](../docs/TARIFF_CALCULATIONS.md) — Exact formulas & worked examples
- [`docs/PDF_GENERATION.md`](../docs/PDF_GENERATION.md) — Preview, jsPDF fallback & `@media print` rules
- [`docs/TESTING.md`](../docs/TESTING.md) — Executed test matrix & live Chrome checks
