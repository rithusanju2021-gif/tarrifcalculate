# Frontend — RTTTarrif v3.2 (Vercel + Vite + React 19)

Responsive React 19 + Vite 8 + Zustand SPA configured for **Vercel** (`Root Directory: frontend`).

## Key Capabilities
- **Lazy-loaded routes (`React.lazy`):** Initial entry chunk is only **`63.26 kB`** (`18.14 kB` gzip); `OneDayTripPage`, `MultiDayTourPage`, `VehiclesPage`, `TariffSettingsPage`, `SessionHistoryPage`, and `jsPDF` (`398.03 kB`) load on demand.
- **Automatic API URL Normalization:** `VITE_API_BASE_URL` works with or without trailing `/api` (e.g. `https://your-backend.onrender.com` or `https://your-backend.onrender.com/api`).
- **Render Cold-Start Resilience:** `useBackendHealth` displays `Waking Up`, auto-retries up to 2 times (`12s` apart), while local calculations, local 102-entry location search, direct OSRM fallback, and lazy `jsPDF` remain usable.

## Commands (inside `frontend/`)
```powershell
npm install
Copy-Item .env.example .env.local
npm run dev      # http://localhost:5173
npm test         # 20 unit & parity tests
npm run lint     # oxlint (0 errors / 0 warnings)
npm run build    # outputs frontend/dist/
```

## Vercel Settings
- **Root Directory:** `frontend`
- **Framework Preset:** `Vite`
- **Build Command:** `npm run build`
- **Output Directory:** `dist`
- **Config File:** `frontend/vercel.json` (SPA rewrite + immutable asset caching + security headers)
- **Env Var (Production & Preview):** `VITE_API_BASE_URL=https://your-backend.onrender.com`
