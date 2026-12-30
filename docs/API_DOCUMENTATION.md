# API Documentation — RTTTarrif FastAPI Backend

**Base URL:**
- Local dev: `http://127.0.0.1:8000`
- Production (Render): `https://<your-backend>.onrender.com`
- Swagger UI: `/docs` *(enabled only when `APP_ENV != production`)*
- `APP_VERSION`: `3.2.0`

All responses include `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, and `Strict-Transport-Security` (in production).

## Error Format
```json
{ "error_code": "RATE_LIMITED", "detail": "Too many requests. Please slow down and try again shortly." }
```
Common status codes: `400`, `413` (`PAYLOAD_TOO_LARGE` > `128 KB`), `422` (Pydantic validation failure), `429` (`RATE_LIMITED` + `Retry-After`), `500` (`INTERNAL_ERROR`), `501` (`SERVER_PDF_UNAVAILABLE` if `reportlab` omitted), `503` (`ROUTING_UNAVAILABLE`).

## Endpoints

### 1. Health Check — `GET /api/health`
Exempt from rate limiting. Returns `status`, `service`, `version`, `environment`, `database: "none (stateless)"`, `routing_provider`, `routing_status`, `geocoding_provider`, `server_pdf_available`, `cache` stats, and UTC `timestamp`.

### 2. Default Vehicle Fleet — `GET /api/vehicles/defaults`
Returns the 8 starter vehicles for backward API compatibility (read-only defaults; **the UI starts with 0 predefined vehicles** and stores user-created vehicles in browser `localStorage`). Defaults use `one_day_tariff_method: "day_rent_fuel"` and `multi_day_tariff_method: "km_wise"`.

### 3. Location Search — `GET /api/routing/geocode`
Query params: `q` (`<= 160`), `mode` (`autocomplete` | `search`), `limit` (`1..20`).
- `mode=autocomplete`: filters local 102-entry South India catalog only (**never calls Nominatim**).
- `mode=search`: runs explicit, cached, ≥1.1s-throttled **global** Nominatim lookup (no `countrycodes` lock; extracts `place_id`, `district`, `state`, `country`), deduplicated with catalog matches.

### 4. Single Driving Leg — `POST /api/routing/leg`
```json
{ "lat1": 9.9252, "lng1": 78.1198, "lat2": 9.2876, "lng2": 79.3129, "origin_name": "Madurai", "dest_name": "Rameswaram", "alternatives": true }
```
Returns OSRM road distance (`distance_km`), `duration_min`, `source` (`LIVE`/`CACHED`), and `alternatives[]`. Returns `503` if OSRM fails (never returns straight-line distance).

### 5. Multi-Stop Route — `POST /api/routing/multi`
Body: `{ "stops": [{ "id": "s1", "name": "Madurai", "lat": 9.9252, "lng": 78.1198 }, ...], "include_return": true, "manual_overrides": { "s1::s2": 172.5 } }`  
Caps: `2..30` stops, `<= 60` overrides. *(Frontend falls back to direct client OSRM automatically when `> 30` stops are entered.)* Returns `legs[]`, `total_km`, `total_duration_min`, `source` (`LIVE`/`CACHED`/`MANUAL`/`MIXED`/`PARTIAL`/`UNAVAILABLE`), `has_error`, and `failed_legs_count`.

### 6. Stop Order Optimization — `POST /api/routing/optimize`
Body: `{ "stops": [...], "include_return": true }` (`3..15` stops with valid coordinates). Uses OSRM `/table/v1/driving/` + Nearest-Neighbor + 2-opt (round-trip & one-way). Suggests an order without modifying input automatically.

### 7. One-Day Tariff — `POST /api/calculator/oneday`
Accepts `TariffConfig` + `actual_km`, `local_sightseeing_km`, `trip_days` (`1..365`), `additional_charges`.
- Primary methods: `km_wise` and `day_rent` *(also accepts legacy `day_rent_fuel`, `per_km`, `per_km_flat`, `fixed_daily`, `hybrid`, `legacy_fuel`, `custom`)*.
- Included KM scope (`day_rent` / `hybrid`): `included_km_scope` (`"per_day"` | `"per_trip"`, default `"per_day"`).
- Driver batta fields: `driver_bata_mode` (`"daily"` | `"total"`, default `"daily"`), `driver_bata`, `bata_days` (`0..365`, optional; defaults to `chargeable_days`), `manual_driver_bata_total` (mutually exclusive).
- `additional_charges`: `{ toll, parking, permit, additional, other, other_label, custom_expenses: [{ id, label, amount }] }` (`<= 30` custom items).
- Returns rupee floats, exact integer `*_paise` fields, `route_distance_km`, `local_sightseeing_km`, `total_coverage_km`, `included_distance_km`, `included_km_scope`, `extra_distance_km`, `extra_km_charge`, `bata_days`, `driver_bata_mode`, `formula`, and `explanation_lines`.

### 8. Compare Methods — `POST /api/calculator/compare`
Accepts the same payload as `/api/calculator/oneday` (including `included_km_scope` and `bata_days`) and returns `{ "methods": [...] }` across all **9** supported methods (`km_wise`, `day_rent`, `day_rent_fuel`, plus 6 legacy modes).

### 9. Multi-Day Tariff — `POST /api/calculator/multiday`
Accepts `days` (`0..90` `MultiDayEntryRequest` items — each supporting independent `trip_days`, `bata_days`, `included_km_scope`, `tariff_method`, `driver_bata_mode`, `manual_driver_bata_total`, `local_sightseeing_km`, optional `vehicle_name`, typed `stops` `<= 40`, and per-day `additional_charges` with `custom_expenses[]`), `min_billing_days`, `package_additional_charges`, `package_night_charge`, `package_discount`, and optional `package_total_km_override`.
- `min_billing_days` compares against `total_segment_days` (sum of each item's `trip_days`); when `days = []`, `chargeable_days` and `total_segment_days` are `0`.
- Package invariant: `final_amount_paise == max(0, sum(days.final_amount_paise) + min_day_adjustment_paise + additional_charges_total_paise + package_night_charge_paise - package_discount_paise)`.
- Combined non-overlapping component totals returned alongside `additional_charges_total` (package-only): `rent_charge_total`, `distance_charge_total` (`rent + distance == base_rental`), `toll_total`, `parking_total`, `permit_total`, `additional_fee_total`, `other_total`, `custom_expenses_total`, `day_additional_charges_total`, `combined_additional_charges_total`.

### 10. PDF Quotation — `POST /api/exports/pdf`
Generates downloadable A4 ReportLab PDF (`application/pdf`, `Content-Disposition: attachment; filename="RTT_<safe>.pdf"`). Accepts optional `quotation_number` (`<= 60` chars), `customer_safe` (**default `true`** — strict Customer PDF with zero leg KM, zero daily KM/costs, and zero internal formulas; pass `false` only for explicit internal/admin exports), and `tour_type` (`"local_sightseeing" | "one_day" | "multi_day"`, falls back to `is_multiday`). Renders centered logo (`Centered Rithish Tours Logo.png`, repeated on Pages 2+), customer/trip/vehicle overview (**never renders seating capacity**), Destination Summary (names only in customer mode) or Admin day-wise cards (`customer_safe=false`), summary totals (`Total Kilometre Coverage`, `Total Rental`, `Toll Charges (Estimated)`, `Parking Charges (Estimated)`, `Driver Batta`, `Final Trip Amount`), Grand Total banner, Notes, and Terms. `details` JSON capped at `96 KB`; returns `501` if `reportlab` is omitted. See [`PDF_GENERATION.md`](PDF_GENERATION.md).

### 11. WhatsApp Quotation — `POST /api/exports/whatsapp`
Returns `{ "text": "..." }` formatted identically to frontend `buildLocalWhatsAppText()`. Defaults to `customer_safe: true` (matching the strict Customer PDF: quotation #, destination names, Total KM Coverage, Total Rental, Toll/Parking `(Est.)`, Driver Batta, Final Trip Amount — zero leg KM, daily KM/costs, or formulas). Explicit `customer_safe: false` preserves internal day-wise admin text.

## Schema Validation Rules (`app/schemas/requests.py`)
- Finite non-negative numeric bounds on all rates, KM, batta, charges, night charges, and discounts.
- Control characters stripped from all text fields; bounded string lengths.
- `RouteStop`: `lat` and `lng` must be provided together (`[-90, 90]`, `[-180, 180]`) or both omitted.
- `ExportQuotationRequest.details`: serialized UTF-8 size `<= 98,304` bytes (`96 KB`).
