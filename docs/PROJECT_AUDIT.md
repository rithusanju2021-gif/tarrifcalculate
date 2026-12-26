# Project Audit Summary — RTTTarrif (v3.0 → v3.2)

This document consolidates the findings from the independent V3.0 audit ([`RTT_V3_FINAL_INDEPENDENT_AUDIT.md`](RTT_V3_FINAL_INDEPENDENT_AUDIT.md)) and tracks their verified resolution in v3.1/v3.2.

## Resolved Findings (`AUD-001` – `AUD-031`)
- **All 5 `HIGH` issues FIXED & TESTED:**
  - `AUD-001`: Multi-day `addDay` / `syncNextDayStartFromHalt` no longer attach wrong stop or Chennai coordinates to typed halt text.
  - `AUD-002`: `useVehicleStore` preserves legitimate `included_km = 0` and `min_km_per_day = 0` across reloads.
  - `AUD-003`: Multi-day `min_day_adjustment`, `fuel_charge`, and package charges rendered consistently across ReportLab PDF, fallback `jsPDF`, both WhatsApp formatters, and `QuotationPreviewModal`.
  - `AUD-004`: Standardized 2-decimal KM precision across PDF, WhatsApp, Preview, and Dashboard.
  - `AUD-005`: Rate limiter ignores spoofed `X-Forwarded-For` unless `TRUST_PROXY_HEADERS=true`; uses `CF-Connecting-IP` / `X-Render-Client-IP` / rightmost proxy hop.
- **Key `MEDIUM`/`LOW` issues FIXED:** Bounded LRU rate limiter, `128 KB` body cap (`413`), `96 KB` `details` cap (`422`), typed `RouteStop` lists, Multi-Day `Other` charge inputs with non-negative clamping, `hasValidCoordinates` blank-string guard, `LocationInput` dropdown anchoring + combobox ARIA, lazy `jsPDF` + lazy-loaded route pages (`63.26 kB` initial chunk), `1 MB` / `200` vehicle backup validation, pooled `httpx.AsyncClient` + transient retries, one-way 2-opt, Nominatim `district` extraction, `TTLCache` expiry sweep, India `+91` `wa.me` prefix, scoped Vercel preview CORS regex, startup URL validation, and structured request timing logs.

## Remaining Honest Gaps / Future Work
- Live visual browser testing across 320px–1920px remains **`NOT TESTED`** (Chrome remote debugging unavailable locally).
- Python dependency CVE scan (`pip-audit`) not executed locally (`pip-audit` not installed).
- Alternative routes (`alternatives=true`) available on backend `/api/routing/leg`, not yet surfaced in frontend UI.
- Built-in ReportLab Helvetica font lacks `₹` glyph (safely rendered as `Rs.`) and Tamil Unicode script.
- Local `backend/venv/` still contains leftover Django packages from V1 (excluded from `requirements.txt`, so clean Render builds are unaffected).
