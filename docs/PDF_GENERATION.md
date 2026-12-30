# PDF Quotation, Logo & Browser Printing Guide — RTTTarrif

Quotations can be exported through three synchronized paths:
1. **Backend ReportLab PDF** (`POST /api/exports/pdf` → `backend/app/services/quotation_service.py`) — primary download path.
2. **Client-Side `jsPDF` Fallback** (`frontend/src/services/exportService.js`) — lazy-loaded automatically if the backend is offline, asleep, or returns `501`.
3. **Browser Print (`window.print()`)** (`frontend/src/styles/index.css` `@media print` + `PrintableQuotationHeader.jsx` + `.print-only` day breakdown blocks).

---

## 1. Official Logo Asset & Padding Geometry
- **Exact disk path:** `frontend/public/Centered Rithish Tours Logo.png` *(note: there is **no space before `.png`** on disk; do not rename it).*
- **Frontend URL:** `/Centered%20Rithish%20Tours%20Logo.png`
- **Backend lookup (`resolve_logo_path()`):** Checks optional `RTT_LOGO_PATH` environment variable first, then `<repo_root>/frontend/public/Centered Rithish Tours Logo.png`.
- **Image geometry:** `1254 × 1254` opaque RGB PNG (`1,105,890` bytes). The visible artwork occupies bounding box `(60, 430, 1165, 798)` — roughly `34.3%` pure white padding at the top and `36.4%` at the bottom.
- **How headers eliminate blank space without cropping or distorting:**
  - **ReportLab Page 1:** `topMargin = 52.0`, `box = 122.0 pt`, drawn centered at `y = page_h - 88.0` (`preserveAspectRatio=True`). Visible ink sits cleanly near the top of the page above the title.
  - **ReportLab Pages 2+:** `box = 60.0 pt`, drawn centered at `y = page_h - 46.0`, paired with uppercase company name (left), `Page N` (right), and a horizontal divider at `page_h - 41.0`.
  - **jsPDF fallback:** Page 1 uses `box = 122 pt` at `y = -34`; Pages 2+ use `box = 60 pt` at `y = -14` with matching header text and rule.
  - **Preview Modal & Print CSS:** `object-fit: contain` with compact negative vertical margins (`.preview-logo-img`: `-14px auto -20px`; `.print-logo-img`: `-24px auto -28px` inside `@media print`).

---

## 2. Quotation Content & Layout
Every quotation includes:
- Centered official logo, company name (`Rithish Tours & Travels`), tagline, and contact info.
- Quotation title, tour type (`One-Day Trip` / `Multi-Day Tour Package`), generated timestamp.
- Customer details, travel dates, passengers, pickup point, and vehicle details.
- **One-Day trips:** Itinerary route + complete breakdown (Method `KM-Based` / `Day-Rent`, Days, Total Distance, Distance Charges or Base Rent, Included KM + scope / Extra KM / Extra KM Charges for `day_rent`, Fuel Charges if applicable, Driver Batta with `bata_days` or Manual Total indicator, Toll, Parking, Permit if > 0, Additional Expenses, Other Expenses, itemized `custom_expenses[]`, Night/Discount if > 0, Overall Trip Total).
- **Multi-Day tours:** Day-wise itinerary and tariff cards (day badge, title, optional per-day vehicle override, route sequence, overnight halt, method tag, segment days, distance, Base Rent / Included+Extra KM or Distance Charges, Driver Batta with `bata_days`/Manual Total, itemized day + custom expenses, Day Total) followed by the **Complete Expense Breakdown Summary** splitting `Base Rental Charges` and `Distance Charges (KM-Based)`, plus `Included KM`, `Extra KM`, `Extra KM Charges`, `Custom Expenses`, `Driver Batta Total`, standard expenses (`other_label` collapses to `Other Expenses` when day/package labels differ), and Grand Total.
- **GRAND TOTAL QUOTATION** banner, Trip Notes, Terms & Conditions, and Contact line.

---

## 3. Root Causes Fixed for Page 1 → Page 2 Gaps & Orphan Pages
1. **Excessive ReportLab top margin + spacer:** Replaced `topMargin=56` + `Spacer(1, 44)` (`100pt` void) with `topMargin=52` and no extra spacer; artwork sits inside the top margin band.
2. **Orphaned Multi-Day Grand Total banner:** Tightened ReportLab day-card padding (`2.2pt`) and wrapped `Complete Expense Breakdown Summary` + `GRAND TOTAL` banner + Notes + Terms in a single `KeepTogether` (for notes `<= 900` chars). On a verified 9-segment mixed tour (`v5_multiday_mixed.pdf`), Days 1–5 fill Page 1 and Days 6–9 + Summary + Grand Total fit cleanly onto **2 balanced pages** (`Rs. 44,510.00`).
3. **`break-inside: avoid` on outer cards in `@media print`:** Removed from `.card` / `.card-highlight`; applied strictly to `.print-day-block`, `tr`, and `.print-grand-total` (wrapped only around the compact Grand Total banner + Terms, never the entire summary card).
4. **Duplicate hidden tables printing:** Scoped `.desktop-only-table` to `.desktop-only-table:not(.no-print)` inside `@media print` so internal planning tables stay hidden.
5. **Blank trailing Page 2 in Chrome Print:** Added `min-height: 0 !important; height: auto !important; display: block !important; overflow: visible !important;` on `html, body, #root, .app-container, .main-content` inside `@media print` and removed trailing `margin-bottom` on `.grid-2col-calc > div`. Verified 3-segment mixed tour (`v5_chrome_print_multiday.pdf`) prints cleanly as **`page_count="1"`** (`₹11,860.00`).

---

## 4. Troubleshooting
- **Missing logo in standalone backend PDF:** Set `RTT_LOGO_PATH=/absolute/path/to/Centered Rithish Tours Logo.png`. If omitted/unreadable, ReportLab logs a warning and falls back to the text header.
- **Rupee symbol (`₹`) shows as `Rs. ` in downloaded PDFs:** Intentional — built-in Helvetica in ReportLab and jsPDF lacks the `₹` glyph, so `₹` is replaced with ASCII `Rs. ` to prevent black-box characters. Browser print and WhatsApp keep native `₹`.
- **Browser print shows extra URL/date headers:** Disable **Headers and footers** in the browser Print dialog and keep **Background graphics** enabled for banner/badge shading.
- **Client fallback triggered instead of ReportLab:** Occurs when Render Free is cold-starting/offline or `reportlab` is absent (`501`). The UI displays `"PDF downloaded (client fallback)."` and still generates an A4 PDF via lazy `jsPDF`.
- **Oversized export payload (`HTTP 422`):** `details` JSON is capped at `96 KB` (`MAX_DETAILS_JSON_BYTES`). Frontend `MultiDayCalculator` strips route `legs` geometry from `details.days` to stay well under that cap even on long tours.

---

## 5. Strict Customer PDF Mode (`customer_safe: true`, Default)
Both `POST /api/exports/pdf` / `format_whatsapp_quotation()` (`backend/app/services/quotation_service.py`) and frontend `exportService.js` / `QuotationPreviewModal.jsx` / `UnifiedCalculator.jsx` `.print-only` sheet default to **`customer_safe = True`**.

- **Included in Customer PDF:** Centered official logo, company header/contact, **Quotation # (`RTT-YYYYMMDD-XXXX`)**, Trip Type (`Local Trip` / `One-Day Trip` / `Multi-Day Tour Package`), Customer details, Travel dates, Starting Location, **Destination Summary (unique place names, or day-wise place names + overnight halt only)**, Vehicle name (**no seating capacity**), Trip Duration, **Total Kilometre Coverage ONLY**, `Total Rental`, `Toll Charges` (`(Estimated)` if auto-estimate), `Parking Charges` (`(Estimated)` if auto-estimate), `Driver Batta`, Other/Discount (only if `> 0`), **Final Trip Amount**, Terms & Contact.
- **Strictly Forbidden in Customer PDF:** Individual destination-to-destination distances, daily distance breakdowns, daily cost breakdowns, internal formulas (`×`, `max(`, rate-per-KM math, `Included KM`, `Extra KM`), or seating capacity.
- **Graceful Legacy Conversion:** Even older Session History payloads lacking `details.customer_charges` are safely flattened by `_extract_customer_view_data()` / `extractCustomerViewData()` when `customer_safe` is `True`. Explicit `customer_safe: false` remains available strictly for internal/legacy admin export tests.
