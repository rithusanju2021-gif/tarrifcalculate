# Deployment Guide — Private GitHub + Render + Vercel (v3.2)

> Nothing has been deployed automatically. Follow these steps in order so CORS origins match cleanly on the first try.

## Step 1 — Push to Private GitHub Repository
Your existing remote is **`tarrifcalculate`** (`https://github.com/rithusanju2021-gif/tarrifcalculate.git`).
1. In GitHub → repository **Settings → Danger Zone → Change visibility**, confirm it is **Private**.
2. Push your verified local snapshot (PowerShell):
```powershell
Set-Location "c:\Users\Rithish.M\Downloads\RTTTarrif"
$git = "C:\Program Files\Git\bin\git.exe"

& $git status
& $git add -A

# Confirm NO real secrets, .env.local, node_modules, venv, or dist are staged:
& $git diff --cached --name-only | Select-String -Pattern "(\.env$|\.env\.local|node_modules|venv|__pycache__|dist/|\.pytest_cache|\.pem|\.key)"

& $git commit -m "Upgrade RTTTarrif v3.2 for Vercel + Render deployment"
& $git push tarrifcalculate main
```

## Step 2 — Deploy Backend on Render (Python Web Service)
1. Go to [Render Dashboard](https://dashboard.render.com/) → **New + → Blueprint** (connect private repo; reads root [`render.yaml`](../render.yaml)) **OR** create a **Web Service** manually:

| Render Setting | Exact Value |
| --- | --- |
| **Root Directory** | `backend` |
| **Runtime** | Python (`PYTHON_VERSION=3.12.7`) |
| **Region** | Singapore |
| **Plan** | Free *(note cold starts)* |
| **Build Command** | `pip install -r requirements.txt` |
| **Start Command** | `uvicorn app.main:app --host 0.0.0.0 --port $PORT` |
| **Health Check Path** | `/api/health` |

2. Set **Environment Variables** on Render:
   - `APP_ENV=production`
   - `APP_VERSION=3.2.0`
   - `APP_DEBUG=false`
   - `TRUST_PROXY_HEADERS=true`
   - `CORS_ALLOWED_ORIGINS=https://your-vercel-app.vercel.app` *(placeholder until Step 3 gives you the exact URL — NO trailing slash!)*
   - `CORS_ALLOWED_ORIGIN_REGEX=^https://your-project(-[a-z0-9-]+)?\.vercel\.app$` *(optional, strictly scoped to YOUR Vercel Preview URLs)*
   - Keep `OSRM_BASE_URL`, `NOMINATIM_BASE_URL`, `NOMINATIM_USER_AGENT`, `RATE_LIMIT_PER_MINUTE=120`, `MAX_REQUEST_BODY_BYTES=131072` per `render.yaml`.
3. Deploy and verify `https://<your-backend>.onrender.com/api/health` returns HTTP `200` with `"status": "online"` and `"version": "3.2.0"`. Confirm `/docs` returns `404`.

## Step 3 — Deploy Frontend on Vercel
1. Go to [Vercel Dashboard](https://vercel.com/new) and import the private GitHub repo.
2. Configure:

| Vercel Setting | Exact Value |
| --- | --- |
| **Root Directory** | `frontend` |
| **Framework Preset** | `Vite` |
| **Install Command** | `npm install` |
| **Build Command** | `npm run build` |
| **Output Directory** | `dist` |
| **Config** | Automatically reads `frontend/vercel.json` |

3. Add **Environment Variable** (check **Production** and **Preview**):
   - `VITE_API_BASE_URL` = `https://<your-backend>.onrender.com` *(works with or without `/api` suffix!)*
4. Deploy and copy the production domain (e.g., `https://rtt-tariff.vercel.app`).

## Step 4 — Finalize Render CORS
1. Return to **Render → Environment** and update:
   - `CORS_ALLOWED_ORIGINS` = `https://rtt-tariff.vercel.app` *(exact origin, no trailing slash)*
   - `CORS_ALLOWED_ORIGIN_REGEX` = `^https://rtt-tariff(-[a-z0-9-]+)?\.vercel\.app$` *(replace `rtt-tariff` with your actual Vercel project slug!)*
2. Save (triggers Render redeploy).
3. Open your Vercel URL and confirm the header status badge shows **`API Online`**. *(If Render was asleep, the badge shows `Waking Up` and auto-retries twice.)*

## Free-Tier Notes
- **Render Free:** Sleeps after ~15 min idle (30–60s cold start); ephemeral in-memory cache/rate limiter reset on restart; shared egress IP with public OSRM/Nominatim limits.
- **Vercel Hobby:** Verify commercial usage terms if operating at commercial scale.
- **Standalone backend logo:** If deploying `backend/` without `frontend/public/` present, set `RTT_LOGO_PATH` to the logo file path so ReportLab embeds it on Page 1 & Pages 2+.
