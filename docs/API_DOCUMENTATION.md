# API Documentation — RTTTarrif FastAPI Backend (v3.2)

**Base URL:**
- Local dev: `http://127.0.0.1:8000`
- Production (Render): `https://<your-backend>.onrender.com`
- Swagger UI: `/docs` *(enabled only when `APP_ENV != production`)*

All responses include `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, and `Strict-Transport-Security` (in production).

## Error Format
```json
{ "error_code": "RATE_LIMITED", "detail": "Too many requests. Please slow down and try again shortly." }
```
Common status codes: `400`, `413` (`PAYLOAD_TOO_LARGE` > `128 KB`), `422` (Pydantic validation failure), `429` (`RATE_LIMITED` + `Retry-After`), `500` (`INTERNAL_ERROR`), `501` (`SERVER_PDF_UNAVAILABLE` if `reportlab` omitted), `503` (`ROUTING_UNAVAILABLE`).

## Endpoints

### 1. Health Check — `GET /api/health`
Exempt from rate limiting. Returns service status, version (`3.2.0`), `database: "none (stateless)"`, `server_pdf_available`, providers, and cache stats.

### 2. Default Vehicle Fleet — `GET /api/vehicles/defaults`
Returns the 8 starter vehicles (read-only defaults; editable fleet state lives in browser `localStorage`).

### 3. Location Search — `GET /api/routing/geocode`
Query params: `q` (`<= 160`), `mode` (`autocomplete` | `search`), `limit` (`1..20`).
- `mode=autocomplete`: filters local 102-entry South India catalog only (**never calls Nominatim**).
- `mode=search`: runs explicit, cached, ≥1.1s-throttled Nominatim India lookup (extracting `district` & `state`), deduplicated with catalog matches.

### 4. Single Driving Leg — `POST /api/routing/leg`
```json
{ "lat1": 9.9252, "lng1": 78.1198, "lat2": 9.2876, "lng2": 79.3129, "origin_name": "Madurai", "dest_name": "Rameswaram", "alternatives": true }
```
Returns real OSRM road distance (`distance_km`), `duration_min`, `source` (`LIVE`/`CACHED`), and `alternatives[]`. Returns `503` if OSRM fails (never returns straight-line distance).

### 5. Multi-Stop Route — `POST /api/routing/multi`
Body: `{ "stops": [{ "id": "s1", "name": "Madurai", "lat": 9.9252, "lng": 78.1198 }, ...], "include_return": true, "manual_overrides": { "s1::s2": 172.5 } }`  
Caps: `2..30` stops, `<= 60` overrides. Returns `legs[]`, `total_km`, `total_duration_min`, `source` (`LIVE`/`CACHED`/`MANUAL`/`MIXED`/`PARTIAL`/`UNAVAILABLE`), `has_error`, and `failed_legs_count`.

### 6. Stop Order Optimization — `POST /api/routing/optimize`
Body: `{ "stops": [...], "include_return": true }` (`3..15` stops with valid coordinates). Uses OSRM `/table/v1/driving/` + Nearest-Neighbor + 2-opt (round-trip & one-way). Suggests an order without modifying input automatically.

### 7. One-Day Tariff — `POST /api/calculator/oneday`
Calculates exact `Decimal` breakdown (`day_rent`, `per_km`, or `legacy_fuel`), returning both rupee floats and exact integer `*_paise` fields, `formula`, and `explanation_lines`.

### 8. Multi-Day Tariff — `POST /api/calculator/multiday`
Calculates per-day tariffs (`1..90` days), `min_billing_days` adjustment, and `package_additional_charges`. Guarantees `final_amount_paise == sum(day.final_amount_paise) + min_day_adjustment_paise + additional_charges_total_paise`.

### 9. PDF Quotation — `POST /api/exports/pdf`
Generates downloadable A4 ReportLab PDF (`application/pdf`, `Content-Disposition: attachment`). `details` JSON capped at `96 KB`; returns `501` if `reportlab` is omitted.

### 10. WhatsApp Quotation — `POST /api/exports/whatsapp`
Returns `{ "text": "..." }` formatted identically to frontend `buildLocalWhatsAppText()` with 2-decimal KM and full multi-day breakdown.
