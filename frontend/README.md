# Frontend — RTTTarrif (React 19 + Vite 8 + Zustand)

Responsive React 19 + Vite 8 + Zustand SPA (`version: 3.2.0`) configured for **Vercel** (`Root Directory: frontend`).

## Architecture & Responsibilities
- **Route-level code splitting (`src/App.jsx`):** `DashboardPage` loads eagerly; `OneDayTripPage`, `MultiDayTourPage`, `VehiclesPage`, `TariffSettingsPage`, `SessionHistoryPage`, and `jspdf` (`398.76 kB`) load lazily on demand.
- **Current Vite production bundle sizes:** `index` `156.92 kB` (`46.10 kB` gzip), `OneDayTripPage` `32.74 kB`, `MultiDayTourPage` `44.59 kB`, `VehiclesPage` `18.40 kB`, `QuotationPreviewModal` `43.81 kB`, `index.css` `13.34 kB`.
- **Tariff Engine (`src/store/pricingEngine.js`):** Exact `BigInt` integer-paise arithmetic (`ROUND_HALF_UP`) matching the Python `Decimal` backend bit-for-bit.
- **100% User-Driven, Two-Method UI Workflow (`TariffPanel.jsx`, `OneDayCalculator.jsx`, `MultiDayCalculator.jsx`, `VehicleManager.jsx`):**
  - Starts completely blank on fresh load: `0` predefined vehicles (`rtt_vehicles_v3`), `0` One-Day stops/presets (`rtt_oneday_session_v3`), `0` Multi-Day days (`rtt_multiday_session_v3`), and zero quick-chip location presets.
  - Only **Kilometer-Based** (`km_wise`) and **Day-Rent-Based** (`day_rent`, configurable `per_day` / `per_trip` included KM) appear in UI selectors and comparisons; older saved configs normalize automatically via `normalizeToTwoMethods()`.
  - Editable **Rental Days**, **Driver Batta Days** (`0 = none`), mutually exclusive **Driver Batta Mode** (`Per Day × Days` vs `Manual Total`), standard expense fields, and dynamic **`+ Add Expense` (`custom_expenses[]`)**.
  - **Stable `activeDayId` Multi-Day mixing:** All day tabs, edits, duplicates, reorders, and deletes are keyed strictly by UUID (`activeDayId`). Supports deleting **Day 1**, any middle day, or the final remaining day (returning to the empty `Add Day 1` state). Each day has independent method, rates, `included_km_scope`, `trip_days`, `bata_days`, optional `vehicleNameOverride`, and expenses, plus **`Apply This Method & Rates to All Days`**.
- **Dynamic Global Locations & Manual Distances (`LocationInput.jsx`, `useOneDayStore.js`, `useMultiDayStore.js`, `src/utils/itinerary.js`):**
  - Accepts any city, town, or landmark manually (`Add`) or via live global OSM Nominatim search (`Search OSM`) with no predefined lists or country lock.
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
npm test         # 30 unit & parity tests passing
npm run lint     # oxlint (0 errors / 0 warnings across 54 files)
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
