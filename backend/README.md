# Backend — RTTTarrif (FastAPI + Pydantic v2 + ReportLab)

Stateless Python **FastAPI** REST API (`APP_VERSION=3.2.0`) configured for **Render Python Web Service** (`Root Directory: backend`).

## Key Capabilities
- **Centralized Exact Tariff Engine (`app/core/tariff_engine/engine.py`):**
  - Pure `Decimal` (`ROUND_HALF_UP`) math returning both INR floats and integer `*_paise` fields matching the frontend `BigInt` paise engine identically.
  - **Two primary calculation methods:**
    - `km_wise`: Total Coverage KM × Rate/KM + Driver Batta (`bata_days × rate` or manual total) + Expenses (+ Night − Discount).
    - `day_rent`: Rental Days × Daily Rent + Extra KM beyond `included_km` (`per_day` or `per_trip` scope) × Extra KM Rate + Driver Batta (`bata_days × rate` or manual total) + Expenses (+ Night − Discount).
  - **Mutually exclusive Driver Batta:** `driver_bata_mode="daily"` (`bata_days × driver_bata`, supports `bata_days = 0`) or `"total"` (`manual_driver_bata_total` once) — never both.
  - **Separate expense tracking:** `toll`, `parking`, `permit` (optional/legacy), `additional`, `other` (+ `other_label`), and dynamic `custom_expenses[]` (`<= 30` items) on One-Day trips, per-day Multi-Day entries, and overall package-level charges (`rent_charge_total`, `distance_charge_total`, `toll_total`, `parking_total`, `permit_total`, `additional_fee_total`, `other_total`, `custom_expenses_total`, `combined_additional_charges_total`).
  - `min_billing_days` checks against `total_segment_days`; empty `days = []` returns `chargeable_days = 0`.
  - Retains 7 legacy calculation modes (`day_rent_fuel`, `per_km`, `per_km_flat`, `fixed_daily`, `hybrid`, `legacy_fuel`, `custom`) in `SUPPORTED_METHODS` for backward API compatibility.
- **Distance & Global Location Engine (`app/core/distance_engine/`, `app/core/location_engine/`):**
  - Pooled `httpx.AsyncClient` OSRM provider with transient retry, ≥1.1s per-host throttling, bounded `TTLCache` expiry sweep, and 2-opt stop-order suggestion (round-trip & one-way).
  - 102-entry offline South India catalog for instant `mode=autocomplete` (never hits Nominatim); explicit `mode=search` queries Nominatim globally (no `countrycodes` restriction) and preserves `place_id`, `district`, `state`, and `country`.
  - Never substitutes straight-line distance when OSRM fails.
- **PDF & WhatsApp Exports (`app/services/quotation_service.py`):**
  - Embeds `frontend/public/Centered Rithish Tours Logo.png` (no space before `.png` on disk; overrideable via `RTT_LOGO_PATH`) centered on Page 1 and repeated in the header on Pages 2+ with preserved aspect ratio.
  - Natural ReportLab pagination with per-day `KeepTogether` cards, `repeatRows=1`, and unified Summary + Grand Total + Terms `KeepTogether` (eliminates Page 1 → Page 2 voids and orphaned Grand Total banners).
  - Unified WhatsApp formatter matching frontend `buildLocalWhatsAppText()`.
  - Graceful fallback (`server_pdf_available: false`, HTTP `501`) if `reportlab` is omitted.
- **Security & Production Validation (`app/config.py`, `app/core/security.py`):**
  - Startup URL scheme and CORS validation (forbids wildcard `*` and overbroad `CORS_ALLOWED_ORIGIN_REGEX` in production).
  - Scoped `CORS_ALLOWED_ORIGIN_REGEX` support for Vercel Preview deployments.
  - LRU-bounded sliding-window rate limiter, proxy-safe IP resolution (`TRUST_PROXY_HEADERS=true` on Render), `128 KB` body cap (`HTTP 413`), `96 KB` `details` cap (`HTTP 422`), security headers + HSTS in production, request timing logs (no PII/secrets), and `/docs` disabled in production.

## Local Setup (inside `backend/`)
```powershell
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
pytest -v   # 36 tests passing (2 pre-existing FastAPI/Starlette deprecation warnings)
```

## Render Settings
- **Root Directory:** `backend`
- **Build Command:** `pip install -r requirements.txt`
- **Start Command:** `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
- **Health Check Path:** `/api/health`
- **Blueprints:** Root [`render.yaml`](../render.yaml) (monorepo `rootDir: backend`) and [`backend/render.yaml`](render.yaml).
- **Optional Env Var:** `RTT_LOGO_PATH` (only needed if deploying `backend/` standalone without `frontend/public/Centered Rithish Tours Logo.png` accessible).

## Related Documentation
- [`docs/API_DOCUMENTATION.md`](../docs/API_DOCUMENTATION.md) — Endpoint contracts, schemas, validation & errors
- [`docs/TARIFF_CALCULATIONS.md`](../docs/TARIFF_CALCULATIONS.md) — Formulas, batta exclusivity & worked examples
- [`docs/PDF_GENERATION.md`](../docs/PDF_GENERATION.md) — Logo geometry, ReportLab pagination & troubleshooting
