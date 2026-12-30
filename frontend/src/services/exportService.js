/** Quotation PDF & WhatsApp export service (v4.0).
 *
 * Features:
 *  - Official Rithish Tours & Travels logo (`Centered Rithish Tours Logo.png`)
 *    centered on Page 1 & repeated on every subsequent page without distortion.
 *  - Eliminates Page 1 -> Page 2 blank gaps using compact header geometry,
 *    natural block flow, per-day height checks (`ensureSpace(blockHeight)`),
 *    and unified Summary + Grand Total + Terms keeping.
 *  - Matches backend `quotation_service.py` identically for KM-Wise & Day-Rent
 *    (with Fuel/KM), day-wise itinerary & tariff breakdown, and complete expense totals.
 *  - Lazy dynamic `import('jspdf')` keeps initial bundle lean.
 */

import { formatIndianCurrency } from '../store/pricingEngine.js';

export const OFFICIAL_LOGO_URL = '/Centered%20Rithish%20Tours%20Logo.png';

let cachedLogoDataUrl = null;

/**
 * Loads the official logo image and waits for decode before embedding in jsPDF.
 * Never alters aspect ratio or crops the source image.
 */
async function loadLogoDataUrl() {
  if (cachedLogoDataUrl) return cachedLogoDataUrl;
  if (typeof Image === 'undefined' || typeof document === 'undefined') return null;
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = async () => {
      try {
        if (typeof img.decode === 'function') await img.decode().catch(() => {});
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || img.width;
        canvas.height = img.naturalHeight || img.height;
        const ctx = canvas.getContext('2d');
        if (!ctx || !canvas.width || !canvas.height) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0);
        cachedLogoDataUrl = {
          dataUrl: canvas.toDataURL('image/png'),
          width: canvas.width,
          height: canvas.height,
        };
        resolve(cachedLogoDataUrl);
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = OFFICIAL_LOGO_URL;
  });
}

export function formatINR(val) {
  return formatIndianCurrency(val, '');
}

export function formatKm(val) {
  const n = Number(val);
  return (Number.isFinite(n) ? Math.max(0, n) : 0).toFixed(2);
}

function methodTag(method, fallbackLabel = '') {
  const key = String(method || '').trim().toLowerCase();
  if (key === 'km_wise' || key === 'per_km' || key === 'per_km_flat') return 'KM-Based';
  if (key === 'day_rent_fuel' || key === 'day_rent' || key === 'fixed_daily' || key === 'hybrid' || key === 'custom' || key === 'legacy_fuel') {
    return 'Day-Rent';
  }
  const low = String(fallbackLabel || '').toLowerCase();
  if (low.includes('km-wise') || low.includes('km-based') || low.includes('per-km') || low.includes('per-kilometre') || low.includes('kilometer-based')) return 'KM-Based';
  return 'Day-Rent';
}

function extractRoute(stops = [], includeReturn = false) {
  const names = (stops || []).map((s) => String(s?.name || s?.display_name || '').trim()).filter(Boolean);
  if (!names.length) return '';
  if (includeReturn && names.length >= 2) names.push(names[0]);
  return names.join(' -> ');
}

function safeNum(val) {
  const n = Number(val);
  return Number.isFinite(n) ? Math.max(0, n) : 0;
}

function extractCharges(raw = {}) {
  const custom_expenses = [];
  let customTotal = 0;
  (raw?.custom_expenses || []).forEach((item, idx) => {
    if (!item || typeof item !== 'object') return;
    const amt = safeNum(item.amount);
    if (amt <= 0) return;
    const label = String(item.label || `Custom Expense ${idx + 1}`).trim().slice(0, 80) || `Custom Expense ${idx + 1}`;
    custom_expenses.push({ label, amount: amt });
    customTotal += amt;
  });
  return {
    toll: safeNum(raw?.toll),
    parking: safeNum(raw?.parking),
    permit: safeNum(raw?.permit),
    additional: safeNum(raw?.additional),
    other: safeNum(raw?.other),
    other_label: String(raw?.other_label || 'Other Expenses').trim().slice(0, 80) || 'Other Expenses',
    custom_expenses,
    custom_expenses_total: Math.round(customTotal * 100) / 100,
  };
}

function resolveMultidayOtherLabel(days = [], pkg = {}) {
  const labels = new Set();
  for (const d of days) {
    const dc = extractCharges(d?.additional_charges);
    if (dc.other > 0) labels.add(dc.other_label);
  }
  if (pkg.other > 0) labels.add(pkg.other_label);
  return labels.size === 1 ? [...labels][0] : 'Other Expenses';
}

function collectMultidayExpenses(days = [], summary = {}) {
  const pkg = extractCharges(summary.package_additional_charges);
  const resolvedOtherLabel = resolveMultidayOtherLabel(days, pkg);
  const allCustom = [];
  for (const d of days) allCustom.push(...extractCharges(d?.additional_charges).custom_expenses);
  allCustom.push(...pkg.custom_expenses);
  const customSum = Math.round(allCustom.reduce((acc, item) => acc + item.amount, 0) * 100) / 100;

  let rent_charge_total = safeNum(summary.rent_charge_total);
  let distance_charge_total = safeNum(summary.distance_charge_total);
  if (rent_charge_total === 0 && distance_charge_total === 0 && safeNum(summary.base_rental) > 0) {
    for (const d of days) {
      if (methodTag(d.tariff_method, d.method_label) === 'KM-Based') distance_charge_total += safeNum(d.base_rental);
      else rent_charge_total += safeNum(d.base_rental);
    }
  }

  const hasExplicit = ['toll_total', 'parking_total', 'additional_fee_total', 'other_total', 'permit_total', 'custom_expenses_total'].some(
    (k) => k in summary
  );
  if (hasExplicit) {
    return {
      base_rental: safeNum(summary.base_rental),
      rent_charge_total: Math.round(rent_charge_total * 100) / 100,
      distance_charge_total: Math.round(distance_charge_total * 100) / 100,
      included_distance_km: safeNum(summary.included_distance_km),
      extra_distance_km: safeNum(summary.extra_distance_km),
      extra_km_charge: safeNum(summary.extra_km_charge),
      fuel_charge: safeNum(summary.fuel_charge),
      driver_bata_total: safeNum(summary.driver_bata_total),
      toll: safeNum(summary.toll_total),
      parking: safeNum(summary.parking_total),
      permit: safeNum(summary.permit_total),
      additional: safeNum(summary.additional_fee_total),
      other: safeNum(summary.other_total),
      other_label: resolvedOtherLabel,
      custom_expenses: allCustom,
      custom_expenses_total: 'custom_expenses_total' in summary ? safeNum(summary.custom_expenses_total) : customSum,
      min_day_adjustment: safeNum(summary.min_day_adjustment),
      night_charge: safeNum(summary.night_charge),
      discount_amount: safeNum(summary.discount_amount),
      unitemized_additional: 0,
    };
  }
  let { toll, parking, permit, additional, other } = pkg;
  for (const d of days) {
    const dc = extractCharges(d.additional_charges);
    toll += dc.toll;
    parking += dc.parking;
    permit += dc.permit;
    additional += dc.additional;
    other += dc.other;
  }
  const unitemized_additional =
    toll + parking + permit + additional + other + customSum === 0 && safeNum(summary.additional_charges_total) > 0
      ? safeNum(summary.additional_charges_total)
      : 0;
  return {
    base_rental: safeNum(summary.base_rental),
    rent_charge_total: Math.round(rent_charge_total * 100) / 100,
    distance_charge_total: Math.round(distance_charge_total * 100) / 100,
    included_distance_km: safeNum(summary.included_distance_km),
    extra_distance_km: safeNum(summary.extra_distance_km),
    extra_km_charge: safeNum(summary.extra_km_charge),
    fuel_charge: safeNum(summary.fuel_charge),
    driver_bata_total: safeNum(summary.driver_bata_total),
    toll,
    parking,
    permit,
    additional,
    other,
    other_label: resolvedOtherLabel,
    custom_expenses: allCustom,
    custom_expenses_total: customSum,
    min_day_adjustment: safeNum(summary.min_day_adjustment),
    night_charge: safeNum(summary.night_charge),
    discount_amount: safeNum(summary.discount_amount),
    unitemized_additional,
  };
}

export function buildWhatsAppUrl(text, phone = '') {
  let digits = String(phone || '').replace(/\D/g, '');
  if (digits.length === 10) {
    digits = `91${digits}`;
  }
  const base = digits ? `https://wa.me/${digits}` : 'https://wa.me/';
  return `${base}?text=${encodeURIComponent(text)}`;
}

export function extractCustomerViewData(payload = {}) {
  const details = payload.details || {};
  const isMulti = Boolean(payload.is_multiday);
  const totalKm = safeNum(payload.total_km);
  const totalCost = safeNum(payload.total_cost);
  const quotationNumber = String(payload.quotation_number || details.quotation_number || '').trim();

  let startLoc = String(details.starting_location || '').trim();
  let finalDest = String(details.final_destination || '').trim();
  const methodLabel = String(details.method_label || '').trim();
  const dests = (details.destination_summary || []).map((d) => String(d || '').trim()).filter(Boolean);
  const itineraryNamesOnly = [];

  if (isMulti && Array.isArray(details.itinerary_names_only) && details.itinerary_names_only.length > 0) {
    details.itinerary_names_only.forEach((d, idx) => {
      if (!d || typeof d !== 'object') return;
      const places = (d.places || []).map((p) => String(p || '').trim()).filter(Boolean);
      itineraryNamesOnly.push({
        day_number: d.day_number || idx + 1,
        title: String(d.title || `Day ${idx + 1}`).trim(),
        overnight_halt: String(d.overnight_halt || '').trim(),
        places,
      });
      if (!startLoc && places.length) startLoc = places[0];
      places.forEach((p) => { if (!dests.includes(p)) dests.push(p); });
    });
  } else if (isMulti && Array.isArray(details.days)) {
    details.days.forEach((d, idx) => {
      if (!d || typeof d !== 'object') return;
      const places = (d.stops || []).map((s) => String(s?.name || s?.display_name || '').trim()).filter(Boolean);
      itineraryNamesOnly.push({
        day_number: d.day_number || idx + 1,
        title: String(d.title || `Day ${idx + 1}`).trim(),
        overnight_halt: String(d.overnight_halt || '').trim(),
        places,
      });
      if (!startLoc && places.length) startLoc = places[0];
      places.forEach((p) => { if (!dests.includes(p)) dests.push(p); });
    });
  } else if (!dests.length) {
    (details.stops || []).forEach((s) => {
      const n = String(s?.name || s?.display_name || '').trim();
      if (n && !dests.includes(n)) dests.push(n);
    });
    if (!startLoc && dests.length) startLoc = dests[0];
  }

  const daysCount = itineraryNamesOnly.length || details.summary?.chargeable_days || details.calculation?.chargeable_days || 1;
  const durationLabel = String(details.duration_label || `${daysCount} ${daysCount === 1 ? 'Day' : 'Days'}`).trim();
  if (!finalDest && dests.length) finalDest = dests[dests.length - 1];

  if (details.customer_charges && typeof details.customer_charges === 'object') {
    const cc = details.customer_charges;
    return {
      quotation_number: quotationNumber,
      starting_location: startLoc,
      final_destination: finalDest,
      method_label: methodLabel,
      destination_summary: dests,
      itinerary_names_only: itineraryNamesOnly,
      duration_label: durationLabel,
      total_km: totalKm,
      total_rental: safeNum(cc.total_rental),
      toll: safeNum(cc.toll),
      toll_is_estimate: Boolean(cc.toll_is_estimate),
      parking: safeNum(cc.parking),
      parking_is_estimate: Boolean(cc.parking_is_estimate),
      driver_bata: safeNum(cc.driver_bata),
      other: safeNum(cc.other),
      other_label: String(cc.other_label || 'Other Charges').trim() || 'Other Charges',
      discount: safeNum(cc.discount),
      final_amount: cc.final_amount !== undefined ? safeNum(cc.final_amount) : totalCost,
    };
  }

  if (isMulti) {
    const summary = details.summary || {};
    const exp = collectMultidayExpenses(details.days || [], summary);
    const totalRental = exp.base_rental + exp.extra_km_charge + exp.fuel_charge + exp.min_day_adjustment;
    const otherAmt = exp.permit + exp.additional + exp.other + exp.custom_expenses_total + exp.unitemized_additional + exp.night_charge;
    return {
      quotation_number: quotationNumber,
      starting_location: startLoc,
      destination_summary: dests,
      itinerary_names_only: itineraryNamesOnly,
      duration_label: durationLabel,
      total_km: totalKm,
      total_rental: Math.round(totalRental * 100) / 100,
      toll: exp.toll,
      toll_is_estimate: false,
      parking: exp.parking,
      parking_is_estimate: false,
      driver_bata: exp.driver_bata_total,
      other: Math.round(otherAmt * 100) / 100,
      other_label: exp.other > 0 && otherAmt === exp.other ? exp.other_label : 'Other Charges',
      discount: exp.discount_amount,
      final_amount: totalCost,
    };
  }

  const calc = details.calculation || {};
  const ch = extractCharges(calc.additional_charges);
  const totalRental = safeNum(calc.base_rental) + safeNum(calc.extra_km_charge) + safeNum(calc.fuel_charge);
  const otherAmt = ch.permit + ch.additional + ch.other + ch.custom_expenses_total + safeNum(calc.night_charge);
  return {
    quotation_number: quotationNumber,
    starting_location: startLoc,
    destination_summary: dests,
    itinerary_names_only: [],
    duration_label: durationLabel,
    total_km: totalKm,
    total_rental: Math.round(totalRental * 100) / 100,
    toll: ch.toll,
    toll_is_estimate: false,
    parking: ch.parking,
    parking_is_estimate: false,
    driver_bata: safeNum(calc.driver_bata_total),
    other: Math.round(otherAmt * 100) / 100,
    other_label: ch.other > 0 && otherAmt === ch.other ? ch.other_label : 'Other Charges',
    discount: safeNum(calc.discount_amount),
    final_amount: totalCost,
  };
}

export function buildLocalWhatsAppText(payload) {
  const company = payload.company || {};
  const customer = payload.customer || {};
  const details = payload.details || {};
  const isMulti = Boolean(payload.is_multiday);
  const tRaw = String(payload.tour_type || details.tour_type || '').toLowerCase();

  // Strict Customer-Safe WhatsApp message by default (`customer_safe !== false`)
  if (payload.customer_safe !== false) {
    const cview = extractCustomerViewData(payload);
    const tripLabel = tRaw === 'local_sightseeing' || tRaw === 'local' ? 'Local Trip' : (isMulti || tRaw === 'multi_day') ? 'Multi-Day Tour Package' : 'One-Day Trip';
    const lines = [
      `*${String(company.name || 'RITHISH TOURS & TRAVELS').toUpperCase()}*`,
      `_${company.tagline || 'South India Tour Packages & Tourist Vehicle Rentals'}_`,
    ];
    if (company.website) lines.push(`Website: ${company.website}`);
    if (company.phone) lines.push(`Phone: ${company.phone}`);
    lines.push('------------------------');
    if (cview.quotation_number) lines.push(`*Quotation #:* ${cview.quotation_number}`);
    lines.push(
      `*Trip Type:* ${tripLabel}`,
      `*Trip:* ${payload.title || 'Tour Quotation'}`,
      `*Vehicle:* ${payload.vehicle_name || 'Tourist Vehicle'}`,
      `*Duration:* ${cview.duration_label}`
    );
    if (cview.starting_location) lines.push(`*Starting Location:* ${cview.starting_location}`);
    if (cview.final_destination) lines.push(`*Final Destination:* ${cview.final_destination}`);
    if (cview.destination_summary.length) lines.push(`*Destinations:* ${cview.destination_summary.join(', ')}`);
    lines.push(`*Total KM Coverage:* ${formatKm(cview.total_km)} km`);
    if (customer.name) lines.push(`*Customer:* ${customer.name}`);
    if (customer.phone) lines.push(`*Phone:* ${customer.phone}`);
    if (customer.pickup_date) {
      lines.push(
        `*Travel Date:* ${customer.pickup_date}${customer.return_date ? ` to ${customer.return_date}` : ''}${customer.pickup_time ? ` (${customer.pickup_time})` : ''}`
      );
    }
    if (customer.passengers) lines.push(`*Passengers:* ${customer.passengers}`);
    lines.push(
      '------------------------',
      `- Total Rental: ₹${formatINR(cview.total_rental)}`,
      `- ${cview.toll_is_estimate ? 'Toll Charges (Est.)' : 'Toll Charges'}: ₹${formatINR(cview.toll)}`,
      `- ${cview.parking_is_estimate ? 'Parking Charges (Est.)' : 'Parking Charges'}: ₹${formatINR(cview.parking)}`,
      `- Driver Batta: ₹${formatINR(cview.driver_bata)}`
    );
    if (cview.other > 0) lines.push(`- ${cview.other_label}: ₹${formatINR(cview.other)}`);
    if (cview.discount > 0) lines.push(`- Discount: -₹${formatINR(cview.discount)}`);
    lines.push(
      '------------------------',
      `*FINAL TRIP AMOUNT: ₹${formatINR(cview.final_amount)}*`,
      '------------------------'
    );
    if (customer.notes) lines.push(`Note: ${customer.notes}`);
    lines.push(`_${company.terms || 'Toll, parking, inter-state permit & GST extra at actuals.'}_`);
    lines.push(`Thank you for choosing ${company.name || 'Rithish Tours & Travels'}!`);
    return lines.join('\n');
  }

  const tripTypeLabel = tRaw === 'local_sightseeing' ? 'Local Sightseeing' : (isMulti || tRaw === 'multi_day') ? 'Multi-Day Tour Package' : 'One-Day Trip';
  const totalKm = safeNum(payload.total_km);
  const totalCost = safeNum(payload.total_cost);

  const lines = [
    `*${String(company.name || 'RITHISH TOURS & TRAVELS').toUpperCase()}*`,
    `_${company.tagline || 'Official Vehicle Rental & Tour Quotation'}_`,
  ];
  if (company.website) lines.push(`Website: ${company.website}`);
  if (company.phone) lines.push(`Phone: ${company.phone}`);

  lines.push(
    '------------------------',
    `*Trip Type:* ${tripTypeLabel}`,
    `*Trip:* ${payload.title || 'Tour Quotation'}`,
    `*Vehicle:* ${payload.vehicle_name || 'Tourist Vehicle'}`,
    `*Total Distance:* ${formatKm(totalKm)} km`
  );
  if (customer.name) lines.push(`*Customer:* ${customer.name}`);
  if (customer.phone) lines.push(`*Phone:* ${customer.phone}`);
  if (customer.pickup_date) {
    lines.push(
      `*Travel Date:* ${customer.pickup_date}${customer.return_date ? ` to ${customer.return_date}` : ''}${customer.pickup_time ? ` (${customer.pickup_time})` : ''}`
    );
  }
  if (customer.passengers) lines.push(`*Passengers:* ${customer.passengers}`);
  lines.push('------------------------');

  if (!isMulti) {
    const calc = details.calculation || {};
    if (calc.method_label || calc.tariff_method || calc.base_rental !== undefined) {
      const mTag = methodTag(calc.tariff_method, calc.method_label);
      const ch = extractCharges(calc.additional_charges);
      const cDays = calc.chargeable_days || 1;
      const bDays = calc.bata_days ?? cDays;
      lines.push(`*Tariff Breakdown (${mTag}):*`);
      lines.push(`- Days: ${cDays}`);
      if (mTag === 'KM-Based') {
        lines.push(`- Distance Charges: ₹${formatINR(calc.base_rental)}`);
      } else {
        lines.push(`- Base Rent: ₹${formatINR(calc.base_rental)}`);
        if (safeNum(calc.included_distance_km) > 0) {
          const scopeTxt = calc.included_km_scope === 'per_trip' ? 'entire trip' : 'per day';
          lines.push(`- Included KM (${scopeTxt}): ${formatKm(calc.included_distance_km)} km`);
          lines.push(`- Extra KM: ${formatKm(calc.extra_distance_km)} km`);
        }
        if (safeNum(calc.fuel_charge) > 0) lines.push(`- Fuel Charges: ₹${formatINR(calc.fuel_charge)}`);
      }
      if (safeNum(calc.extra_km_charge) > 0) lines.push(`- Extra KM Charges: ₹${formatINR(calc.extra_km_charge)}`);
      lines.push(
        calc.driver_bata_mode === 'total'
          ? `- Driver Batta (Manual Total): ₹${formatINR(calc.driver_bata_total)}`
          : `- Driver Batta (${bDays} day(s)): ₹${formatINR(calc.driver_bata_total)}`
      );
      if (ch.toll > 0) lines.push(`- Toll: ₹${formatINR(ch.toll)}`);
      if (ch.parking > 0) lines.push(`- Parking: ₹${formatINR(ch.parking)}`);
      if (ch.permit > 0) lines.push(`- Permit: ₹${formatINR(ch.permit)}`);
      if (ch.additional > 0) lines.push(`- Additional Charges: ₹${formatINR(ch.additional)}`);
      if (ch.other > 0) lines.push(`- ${ch.other_label}: ₹${formatINR(ch.other)}`);
      ch.custom_expenses.forEach((item) => lines.push(`- ${item.label}: ₹${formatINR(item.amount)}`));
      if (ch.toll + ch.parking + ch.permit + ch.additional + ch.other + ch.custom_expenses_total === 0 && safeNum(calc.additional_charges_total) > 0) {
        lines.push(`- Additional Charges: ₹${formatINR(calc.additional_charges_total)}`);
      }
      if (safeNum(calc.night_charge) > 0) lines.push(`- Night Charge: ₹${formatINR(calc.night_charge)}`);
      if (safeNum(calc.discount_amount) > 0) lines.push(`- Discount: -₹${formatINR(calc.discount_amount)}`);
    }
  } else {
    const summary = details.summary || {};
    const days = details.days || [];
    const daysCount = summary.days_count ?? days.length ?? 1;
    const chargeableDays = summary.chargeable_days ?? daysCount;
    if (days.length > 0) {
      lines.push('*Day-Wise Summary:*');
      days.forEach((d, idx) => {
        const dNum = d.day_number || idx + 1;
        const mTag = methodTag(d.tariff_method, d.method_label);
        lines.push(`- Day ${dNum} (${mTag}, ${formatKm(d.total_distance_km)} km): ₹${formatINR(d.final_amount)}`);
      });
      lines.push('------------------------');
    }
    const exp = collectMultidayExpenses(days, summary);
    lines.push('*Combined Expense Breakdown:*');
    lines.push(`- Duration: ${daysCount} segment(s) (${chargeableDays} chargeable day(s))`);
    if (exp.included_distance_km > 0 || exp.extra_distance_km > 0) {
      lines.push(`- Included KM: ${formatKm(exp.included_distance_km)} km | Extra KM: ${formatKm(exp.extra_distance_km)} km`);
    }
    if (exp.rent_charge_total > 0 && exp.distance_charge_total > 0) {
      lines.push(`- Base Rental Charges: ₹${formatINR(exp.rent_charge_total)}`);
      lines.push(`- Distance Charges (KM-Based): ₹${formatINR(exp.distance_charge_total)}`);
    } else if (exp.distance_charge_total > 0) {
      lines.push(`- Distance Charges (KM-Based): ₹${formatINR(exp.distance_charge_total)}`);
    } else {
      lines.push(`- Base Rental Charges: ₹${formatINR(exp.base_rental)}`);
    }
    if (exp.extra_km_charge > 0) lines.push(`- Extra KM Charges: ₹${formatINR(exp.extra_km_charge)}`);
    if (exp.fuel_charge > 0) lines.push(`- Fuel Charges: ₹${formatINR(exp.fuel_charge)}`);
    lines.push(`- Driver Batta Total: ₹${formatINR(exp.driver_bata_total)}`);
    if (exp.toll > 0) lines.push(`- Toll: ₹${formatINR(exp.toll)}`);
    if (exp.parking > 0) lines.push(`- Parking: ₹${formatINR(exp.parking)}`);
    if (exp.permit > 0) lines.push(`- Permit: ₹${formatINR(exp.permit)}`);
    if (exp.additional > 0) lines.push(`- Additional Charges: ₹${formatINR(exp.additional)}`);
    if (exp.other > 0) lines.push(`- ${exp.other_label}: ₹${formatINR(exp.other)}`);
    exp.custom_expenses.forEach((item) => lines.push(`- ${item.label}: ₹${formatINR(item.amount)}`));
    if (exp.unitemized_additional > 0) lines.push(`- Additional Charges: ₹${formatINR(exp.unitemized_additional)}`);
    if (exp.min_day_adjustment > 0) lines.push(`- Min Billing Day Adjustment: ₹${formatINR(exp.min_day_adjustment)}`);
    if (exp.night_charge > 0) lines.push(`- Night Charges: ₹${formatINR(exp.night_charge)}`);
    if (exp.discount_amount > 0) lines.push(`- Discount: -₹${formatINR(exp.discount_amount)}`);
  }

  lines.push(
    '------------------------',
    `*GRAND TOTAL: ₹${formatINR(totalCost)}*`,
    '------------------------'
  );
  if (customer.notes) lines.push(`Note: ${customer.notes}`);
  lines.push(`_${company.terms || 'Toll, parking, inter-state permit & GST extra at actuals.'}_`);
  lines.push(`Thank you for choosing ${company.name || 'Rithish Tours & Travels'}!`);
  return lines.join('\n');
}

export async function getWhatsAppText(payload) {
  try {
    const { default: apiClient } = await import('./apiClient.js');
    const res = await apiClient.post('/exports/whatsapp', payload, { timeout: 6000 });
    if (res.data?.text) return res.data.text;
  } catch {
    // Seamless local fallback when backend is sleeping/offline
  }
  return buildLocalWhatsAppText(payload);
}

export function openWhatsAppShare(text, phone = '') {
  window.open(buildWhatsAppUrl(text, phone), '_blank', 'noopener,noreferrer');
}

export async function downloadQuotationPdf(payload) {
  const safeName =
    String(payload.title || 'Quotation')
      .replace(/[^A-Za-z0-9._-]+/g, '_')
      .replace(/^[._-]+|[._-]+$/g, '')
      .slice(0, 48) || 'Quotation';

  try {
    const { default: apiClient } = await import('./apiClient.js');
    const res = await apiClient.post('/exports/pdf', payload, {
      responseType: 'blob',
      timeout: 10000,
    });
    const blob = new Blob([res.data], { type: 'application/pdf' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `RTT_${safeName}.pdf`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => window.URL.revokeObjectURL(url), 2000);
    return { source: 'backend' };
  } catch {
    const [{ jsPDF }, logoInfo] = await Promise.all([
      import('jspdf'),
      loadLogoDataUrl(),
    ]);
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });
    const company = payload.company || {};
    const customer = payload.customer || {};
    const details = payload.details || {};
    const pageW = 595.28;
    const pageH = 841.89;
    const margin = 28;
    const maxW = pageW - margin * 2; // 539.28 pt
    let y = 32;

    const drawLaterPageHeader = () => {
      if (logoInfo?.dataUrl) {
        const box = 60;
        const ratio = logoInfo.width / logoInfo.height || 1;
        const drawW = ratio >= 1 ? box : box * ratio;
        const drawH = ratio >= 1 ? box / ratio : box;
        // Centered compact logo (accounts for ~34% top blank white margin in PNG)
        doc.addImage(logoInfo.dataUrl, 'PNG', (pageW - drawW) / 2, -14, drawW, drawH, undefined, 'FAST');
      }
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(15, 41, 66);
      doc.text(String(company.name || 'Rithish Tours & Travels').toUpperCase(), margin, 26);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(100, 116, 139);
      doc.text(`Page ${doc.getNumberOfPages()}`, pageW - margin, 26, { align: 'right' });
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.6);
      doc.line(margin, 40, margin + maxW, 40);
    };

    const ensureSpace = (needed = 18) => {
      if (y + needed > pageH - 28) {
        doc.addPage();
        drawLaterPageHeader();
        y = 54;
      }
    };

    const writePairRow = (label, value, bold = false, bg = null) => {
      ensureSpace(15);
      if (bg) {
        doc.setFillColor(...bg);
        doc.rect(margin, y - 9, maxW, 14, 'F');
      }
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.35);
      doc.rect(margin, y - 9, maxW, 14);
      doc.setFont('helvetica', bold ? 'bold' : 'normal');
      doc.setFontSize(8.0);
      doc.setTextColor(...(bold ? [15, 41, 66] : [30, 41, 59]));
      doc.text(String(label).replaceAll('₹', 'Rs. '), margin + 6, y + 1);
      doc.text(String(value).replaceAll('₹', 'Rs. '), margin + maxW - 6, y + 1, { align: 'right' });
      y += 14;
    };

    // Compact Page 1 Logo (accounts for ~34% top blank white padding inside square PNG)
    if (logoInfo?.dataUrl) {
      const box = 122;
      const ratio = logoInfo.width / logoInfo.height || 1;
      const drawW = ratio >= 1 ? box : box * ratio;
      const drawH = ratio >= 1 ? box / ratio : box;
      doc.addImage(logoInfo.dataUrl, 'PNG', (pageW - drawW) / 2, -34, drawW, drawH, undefined, 'FAST');
      y = 58;
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(15);
    doc.setTextColor(15, 41, 66);
    doc.text(String(company.name || 'RITHISH TOURS & TRAVELS').toUpperCase(), pageW / 2, y, { align: 'center' });
    y += 13;
    doc.setFontSize(8.6);
    doc.setTextColor(180, 83, 9);
    doc.text(String(company.tagline || 'Official Vehicle Distance & Tour Tariff Quotation'), pageW / 2, y, { align: 'center' });
    y += 11;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.6);
    doc.setTextColor(100, 116, 139);
    const contactLine = [company.address, company.phone ? `Phone: ${company.phone}` : '', company.email ? `Email: ${company.email}` : '', company.website].filter(Boolean).join(' | ');
    doc.text(contactLine, pageW / 2, y, { align: 'center' });
    y += 7;
    doc.setDrawColor(180, 83, 9);
    doc.setLineWidth(1.3);
    doc.line(margin, y, margin + maxW, y);
    y += 13;

    // Strict Customer-Safe fallback PDF by default (`customer_safe !== false`)
    if (payload.customer_safe !== false) {
      const cview = extractCustomerViewData(payload);
      const tRaw = String(payload.tour_type || details.tour_type || '').toLowerCase();
      const tripTypeLabel = tRaw === 'local_sightseeing' || tRaw === 'local' ? 'Local Trip' : (payload.is_multiday || tRaw === 'multi_day') ? 'Multi-Day Tour Package' : 'One-Day Trip';

      doc.setFillColor(248, 250, 252);
      const ovH = customer.pickup_address ? 92 : 80;
      doc.rect(margin, y - 9, maxW, ovH, 'F');
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.6);
      doc.rect(margin, y - 9, maxW, ovH);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.0);
      doc.setTextColor(15, 23, 42);
      doc.text(`Quotation #: ${cview.quotation_number || '-'}`, margin + 6, y + 1);
      doc.text(`Trip Type: ${tripTypeLabel}`, margin + maxW / 2 + 6, y + 1);
      y += 12;
      doc.text(`Quotation: ${payload.title || 'Tour Quotation'}`.slice(0, 46), margin + 6, y + 1);
      doc.text(`Duration: ${cview.duration_label}`, margin + maxW / 2 + 6, y + 1);
      y += 12;
      doc.text(`Vehicle: ${payload.vehicle_name || 'Tourist Vehicle'}`, margin + 6, y + 1);
      doc.text(`Passengers: ${customer.passengers || '-'}`, margin + maxW / 2 + 6, y + 1);
      y += 12;
      doc.text(`Customer: ${customer.name || '-'} (${customer.phone || '-'})`, margin + 6, y + 1);
      doc.text(`Dates: ${customer.pickup_date || '-'}${customer.return_date ? ` to ${customer.return_date}` : ''}`, margin + maxW / 2 + 6, y + 1);
      y += 12;
      doc.text(`Start: ${cview.starting_location || '-'}`.slice(0, 46), margin + 6, y + 1);
      doc.text(`Final: ${cview.final_destination || '-'}`.slice(0, 46), margin + maxW / 2 + 6, y + 1);
      y += 12;
      doc.setFont('helvetica', 'bold');
      doc.text(`Total KM Coverage: ${formatKm(cview.total_km)} km`, margin + 6, y + 1);
      doc.setFont('helvetica', 'normal');
      y += 12;
      if (customer.pickup_address) {
        doc.text(`Pickup: ${customer.pickup_address}`.slice(0, 96), margin + 6, y + 1);
        y += 12;
      }
      y += 12;

      if (cview.itinerary_names_only.length > 0) {
        ensureSpace(24);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9.5);
        doc.setTextColor(15, 41, 66);
        doc.text('Destination Summary', margin, y);
        y += 12;
        writePairRow('Day', 'Places Covered', true, [226, 232, 240]);
        cview.itinerary_names_only.forEach((d) => {
          const text = `${d.places.length ? d.places.join(' -> ') : d.title}${d.overnight_halt ? ` (Night Halt: ${d.overnight_halt})` : ''}`;
          const lines = doc.splitTextToSize(text, maxW * 0.80);
          const rowH = Math.max(14, lines.length * 10 + 4);
          ensureSpace(rowH);
          doc.setDrawColor(203, 213, 225);
          doc.rect(margin, y - 9, maxW, rowH);
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(7.8);
          doc.setTextColor(15, 41, 66);
          doc.text(`Day ${d.day_number}`, margin + 6, y + 1);
          doc.setFont('helvetica', 'normal');
          doc.setTextColor(30, 41, 59);
          lines.forEach((ln, li) => doc.text(ln, margin + maxW * 0.16, y + 1 + li * 10));
          y += rowH;
        });
        y += 10;
      } else if (cview.destination_summary.length > 0) {
        ensureSpace(26);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9.5);
        doc.setTextColor(15, 41, 66);
        doc.text('Destination Summary', margin, y);
        y += 12;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.0);
        const lines = doc.splitTextToSize(cview.destination_summary.join(', '), maxW - 12);
        lines.forEach((ln) => { ensureSpace(11); doc.text(ln, margin, y); y += 11; });
        y += 8;
      }

      ensureSpace(160);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(15, 41, 66);
      doc.text('Price Summary', margin, y);
      y += 12;
      writePairRow('Quotation Summary', 'Amount / Coverage', true, [226, 232, 240]);
      writePairRow('Total Trip Distance', `${formatKm(cview.total_km)} km`, true);
      writePairRow('Applicable Base Trip Amount', `Rs. ${formatINR(cview.total_rental)}`);
      writePairRow('Driver Batta', `Rs. ${formatINR(cview.driver_bata)}`);
      writePairRow(cview.toll_is_estimate && cview.toll > 0 ? 'Toll Charges (Estimated)' : 'Toll Charges', `Rs. ${formatINR(cview.toll)}`);
      writePairRow(cview.parking_is_estimate && cview.parking > 0 ? 'Parking Charges (Estimated)' : 'Parking Charges', `Rs. ${formatINR(cview.parking)}`);
      if (cview.other > 0) writePairRow(cview.other_label || 'Other Expenses', `Rs. ${formatINR(cview.other)}`);
      if (cview.discount > 0) writePairRow('Discount', `-Rs. ${formatINR(cview.discount)}`);
      writePairRow('Final Grand Total', `Rs. ${formatINR(cview.final_amount)}`, true, [248, 250, 252]);

      ensureSpace(64);
      y += 6;
      doc.setFillColor(15, 41, 66);
      doc.rect(margin, y, maxW, 28, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(255, 255, 255);
      doc.text('GRAND TOTAL QUOTATION', margin + 10, y + 18);
      doc.setTextColor(253, 230, 138);
      doc.text(`Rs. ${formatINR(cview.final_amount)}`, margin + maxW - 10, y + 18, { align: 'right' });
      y += 38;
      if (customer.notes) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.8);
        doc.setTextColor(51, 65, 85);
        doc.splitTextToSize(`Trip Notes: ${customer.notes}`, maxW).forEach((ln) => { ensureSpace(10.5); doc.text(ln, margin, y); y += 10.5; });
      }
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.3);
      doc.setTextColor(100, 116, 139);
      doc.splitTextToSize(`Terms & Conditions: ${company.terms || 'Toll, parking, permit & GST extra at actuals.'}`, maxW).forEach((ln) => { ensureSpace(9.5); doc.text(ln, margin, y); y += 9.5; });
      doc.save(`RTT_${safeName}.pdf`);
      return { source: 'client_fallback' };
    }

    // Overview box (admin mode: customer_safe === false)
    doc.setFillColor(248, 250, 252);
    doc.rect(margin, y - 9, maxW, customer.pickup_address ? 56 : 44, 'F');
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.6);
    doc.rect(margin, y - 9, maxW, customer.pickup_address ? 56 : 44);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.0);
    doc.setTextColor(15, 23, 42);
    const tRaw = String(payload.tour_type || details.tour_type || '').toLowerCase();
    const tripTypeLabel = tRaw === 'local_sightseeing' ? 'Local Sightseeing' : (payload.is_multiday || tRaw === 'multi_day') ? 'Multi-Day Tour Package' : 'One-Day Trip';
    doc.text(`Quotation: ${payload.title || 'Tour Quotation'}`, margin + 6, y + 1);
    doc.text(`Type: ${tripTypeLabel}`, margin + maxW / 2 + 6, y + 1);
    y += 12;
    doc.text(`Vehicle: ${payload.vehicle_name || 'Tourist Vehicle'}`, margin + 6, y + 1);
    doc.text(`Total Distance: ${formatKm(payload.total_km)} km`, margin + maxW / 2 + 6, y + 1);
    y += 12;
    doc.text(`Customer: ${customer.name || '-'} (${customer.phone || '-'})`, margin + 6, y + 1);
    doc.text(`Date: ${customer.pickup_date || '-'}${customer.return_date ? ` to ${customer.return_date}` : ''} | Pax: ${customer.passengers || '-'}`, margin + maxW / 2 + 6, y + 1);
    y += 12;
    if (customer.pickup_address) {
      doc.text(`Pickup: ${customer.pickup_address}`.slice(0, 100), margin + 6, y + 1);
      y += 12;
    }
    y += 10;

    if (!payload.is_multiday) {
      const calc = details.calculation || {};
      const routeStr = extractRoute(details.stops, details.includeReturn);
      if (routeStr) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9.5);
        doc.setTextColor(15, 41, 66);
        doc.text('Itinerary Route', margin, y);
        y += 11;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        const rLines = doc.splitTextToSize(routeStr, maxW - 10);
        rLines.forEach((line) => { ensureSpace(11); doc.text(line, margin, y); y += 11; });
        y += 5;
      }
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(15, 41, 66);
      doc.text('Tariff & Complete Expense Breakdown', margin, y);
      y += 12;
      const mTag = methodTag(calc.tariff_method, calc.method_label);
      const ch = extractCharges(calc.additional_charges);
      const cDays = calc.chargeable_days || 1;
      const bDays = calc.bata_days ?? cDays;
      writePairRow('Component', 'Amount (INR)', true, [226, 232, 240]);
      writePairRow('Calculation Method', mTag);
      writePairRow('Number of Days', `${cDays} day(s)`);
      writePairRow('Total Distance', `${formatKm(calc.total_distance_km ?? payload.total_km)} km`, true);
      if (mTag === 'KM-Based') {
        writePairRow('Distance Charges', `Rs. ${formatINR(calc.base_rental)}`);
      } else {
        writePairRow('Base Rent', `Rs. ${formatINR(calc.base_rental)}`);
        if (safeNum(calc.included_distance_km) > 0) {
          const scopeTxt = calc.included_km_scope === 'per_trip' ? 'entire trip' : 'per day';
          writePairRow(`Included KM (${scopeTxt})`, `${formatKm(calc.included_distance_km)} km`);
          writePairRow('Extra KM', `${formatKm(calc.extra_distance_km)} km`);
          writePairRow('Extra KM Charges', `Rs. ${formatINR(calc.extra_km_charge)}`);
        } else if (safeNum(calc.extra_km_charge) > 0) {
          writePairRow('Extra KM Charges', `Rs. ${formatINR(calc.extra_km_charge)}`);
        }
        if (safeNum(calc.fuel_charge) > 0) writePairRow('Fuel Charges', `Rs. ${formatINR(calc.fuel_charge)}`);
      }
      writePairRow(
        calc.driver_bata_mode === 'total' ? 'Driver Batta (Manual Total)' : `Driver Batta (${bDays} day(s))`,
        `Rs. ${formatINR(calc.driver_bata_total)}`
      );
      if (ch.toll > 0) writePairRow('Toll Charges', `Rs. ${formatINR(ch.toll)}`);
      if (ch.parking > 0) writePairRow('Parking Charges', `Rs. ${formatINR(ch.parking)}`);
      if (ch.permit > 0) writePairRow('State Permit Charges', `Rs. ${formatINR(ch.permit)}`);
      if (ch.additional > 0) writePairRow('Additional Expenses', `Rs. ${formatINR(ch.additional)}`);
      if (ch.other > 0) writePairRow(ch.other_label, `Rs. ${formatINR(ch.other)}`);
      ch.custom_expenses.forEach((item) => writePairRow(item.label, `Rs. ${formatINR(item.amount)}`));
      if (safeNum(calc.night_charge) > 0) writePairRow('Night Charge', `Rs. ${formatINR(calc.night_charge)}`);
      if (safeNum(calc.discount_amount) > 0) writePairRow('Discount', `-Rs. ${formatINR(calc.discount_amount)}`);
      writePairRow('Overall Trip Total', `Rs. ${formatINR(payload.total_cost)}`, true, [248, 250, 252]);
    } else {
      const summary = details.summary || {};
      const days = details.days || [];
      const daysCount = summary.days_count ?? days.length ?? 1;
      const chargeableDays = summary.chargeable_days ?? daysCount;

      if (days.length > 0) {
        ensureSpace(24);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9.5);
        doc.setTextColor(15, 41, 66);
        doc.text(`Day-Wise Itinerary & Tariff Calculation (${daysCount} Days)`, margin, y);
        y += 12;

        days.forEach((d, idx) => {
          const dNum = d.day_number || idx + 1;
          const mTag = methodTag(d.tariff_method, d.method_label);
          const segDays = d.chargeable_days || d.trip_days || 1;
          const bDays = d.bata_days ?? segDays;
          const dc = extractCharges(d.additional_charges);
          const routeStr = extractRoute(d.stops, d.includeReturn);
          const metaLine = [d.vehicle_name ? `Vehicle: ${d.vehicle_name}` : '', routeStr ? `Route: ${routeStr}` : '', d.overnight_halt ? `Halt: ${d.overnight_halt}` : ''].filter(Boolean).join(' | ');
          const metaWrapped = metaLine ? doc.splitTextToSize(metaLine, maxW - 12) : [];

          const items = [
            [mTag === 'KM-Based' ? 'Distance Charges' : `Base Rent (${segDays}d)`, `Rs. ${formatINR(d.base_rental)}`],
            ...(mTag !== 'KM-Based' && safeNum(d.included_distance_km) > 0
              ? [[`Included KM (${d.included_km_scope === 'per_trip' ? 'entire trip' : 'per day'}): ${formatKm(d.included_distance_km)} km | Extra: ${formatKm(d.extra_distance_km)} km`, `Rs. ${formatINR(d.extra_km_charge)}`]]
              : safeNum(d.extra_km_charge) > 0
                ? [['Extra KM Charges', `Rs. ${formatINR(d.extra_km_charge)}`]]
                : []),
            ...(safeNum(d.fuel_charge) > 0 ? [['Fuel Charges', `Rs. ${formatINR(d.fuel_charge)}`]] : []),
            [d.driver_bata_mode === 'total' ? 'Driver Batta (Manual Total)' : `Driver Batta (${bDays}d)`, `Rs. ${formatINR(d.driver_bata_total)}`],
            ...(dc.toll > 0 ? [['Toll Charges', `Rs. ${formatINR(dc.toll)}`]] : []),
            ...(dc.parking > 0 ? [['Parking Charges', `Rs. ${formatINR(dc.parking)}`]] : []),
            ...(dc.permit > 0 ? [['State Permit Charges', `Rs. ${formatINR(dc.permit)}`]] : []),
            ...(dc.additional > 0 ? [['Additional Charges', `Rs. ${formatINR(dc.additional)}`]] : []),
            ...(dc.other > 0 ? [[dc.other_label, `Rs. ${formatINR(dc.other)}`]] : []),
            ...dc.custom_expenses.map((item) => [item.label, `Rs. ${formatINR(item.amount)}`]),
            ...(safeNum(d.night_charge) > 0 ? [['Night Charge', `Rs. ${formatINR(d.night_charge)}`]] : []),
            ...(safeNum(d.discount_amount) > 0 ? [['Discount', `-Rs. ${formatINR(d.discount_amount)}`]] : []),
          ];
          const blockHeight = 14 + metaWrapped.length * 10 + items.length * 12.5 + 14 + 6;
          ensureSpace(blockHeight);

          // Day header row
          writePairRow(`Day ${dNum}: ${d.title || `Day ${dNum}`}`, `${mTag}  |  ${segDays}d  |  ${formatKm(d.total_distance_km)} km`, true, [226, 232, 240]);
          if (metaWrapped.length > 0) {
            const mh = metaWrapped.length * 10 + 3;
            doc.setFillColor(248, 250, 252);
            doc.rect(margin, y - 9, maxW, mh, 'F');
            doc.setDrawColor(203, 213, 225);
            doc.rect(margin, y - 9, maxW, mh);
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(7.1);
            doc.setTextColor(100, 116, 139);
            metaWrapped.forEach((line, lIdx) => {
              doc.text(line, margin + 6, y + lIdx * 10);
            });
            y += mh;
          }
          items.forEach(([k, v]) => {
            doc.setDrawColor(203, 213, 225);
            doc.setLineWidth(0.3);
            doc.rect(margin, y - 9, maxW, 12.5);
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(7.6);
            doc.setTextColor(30, 41, 59);
            doc.text(k, margin + 6, y);
            doc.text(v, margin + maxW - 6, y, { align: 'right' });
            y += 12.5;
          });
          writePairRow(`Day ${dNum} Total`, `Rs. ${formatINR(d.final_amount)}`, true, [248, 250, 252]);
          y += 5;
        });
      }

      // Combined Expense Summary + Grand Total kept together so banner never orphans
      const exp = collectMultidayExpenses(days, summary);
      ensureSpace(235);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(15, 41, 66);
      doc.text('Complete Expense Breakdown Summary', margin, y);
      y += 12;
      writePairRow('Combined Expense Component', 'Amount (INR)', true, [226, 232, 240]);
      writePairRow('Trip Duration', `${daysCount} segment(s) (${chargeableDays} chargeable day(s))`);
      writePairRow('Total Distance', `${formatKm(summary.total_coverage_km ?? summary.total_distance_km ?? payload.total_km)} km`, true);
      if (exp.included_distance_km > 0 || exp.extra_distance_km > 0) {
        writePairRow(`Included KM: ${formatKm(exp.included_distance_km)} km | Extra KM`, `${formatKm(exp.extra_distance_km)} km`);
      }
      if (exp.rent_charge_total > 0 && exp.distance_charge_total > 0) {
        writePairRow('Base Rental Charges', `Rs. ${formatINR(exp.rent_charge_total)}`);
        writePairRow('Distance Charges (KM-Based)', `Rs. ${formatINR(exp.distance_charge_total)}`);
      } else if (exp.distance_charge_total > 0) {
        writePairRow('Distance Charges (KM-Based)', `Rs. ${formatINR(exp.distance_charge_total)}`);
      } else {
        writePairRow('Base Rental Charges', `Rs. ${formatINR(exp.base_rental)}`);
      }
      if (exp.extra_km_charge > 0) writePairRow('Extra KM Charges', `Rs. ${formatINR(exp.extra_km_charge)}`);
      if (exp.fuel_charge > 0) writePairRow('Fuel Charges', `Rs. ${formatINR(exp.fuel_charge)}`);
      writePairRow('Driver Batta Total', `Rs. ${formatINR(exp.driver_bata_total)}`);
      writePairRow('Toll Charges', `Rs. ${formatINR(exp.toll)}`);
      writePairRow('Parking Charges', `Rs. ${formatINR(exp.parking)}`);
      if (exp.permit > 0) writePairRow('State Permit Charges', `Rs. ${formatINR(exp.permit)}`);
      writePairRow('Additional Expenses', `Rs. ${formatINR(exp.additional)}`);
      writePairRow(exp.other_label, `Rs. ${formatINR(exp.other)}`);
      if (exp.custom_expenses_total > 0) {
        writePairRow(
          exp.custom_expenses.length === 1 ? exp.custom_expenses[0].label : `Custom Expenses (${exp.custom_expenses.length} items)`,
          `Rs. ${formatINR(exp.custom_expenses_total)}`
        );
      }
      if (exp.unitemized_additional > 0) writePairRow('Other Applicable Charges', `Rs. ${formatINR(exp.unitemized_additional)}`);
      if (exp.min_day_adjustment > 0) writePairRow('Minimum Billing Day Adjustment', `Rs. ${formatINR(exp.min_day_adjustment)}`);
      if (exp.night_charge > 0) writePairRow('Night Charges', `Rs. ${formatINR(exp.night_charge)}`);
      if (exp.discount_amount > 0) writePairRow('Discount', `-Rs. ${formatINR(exp.discount_amount)}`);
      writePairRow('Overall Trip Total', `Rs. ${formatINR(payload.total_cost)}`, true, [248, 250, 252]);
    }

    // Grand Total + Terms kept together
    ensureSpace(64);
    y += 4;
    doc.setFillColor(15, 41, 66);
    doc.rect(margin, y, maxW, 28, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(255, 255, 255);
    doc.text('GRAND TOTAL QUOTATION', margin + 10, y + 18);
    doc.setTextColor(253, 230, 138);
    doc.text(`Rs. ${formatINR(payload.total_cost)}`, margin + maxW - 10, y + 18, { align: 'right' });
    y += 38;

    if (customer.notes) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.8);
      doc.setTextColor(51, 65, 85);
      const nLines = doc.splitTextToSize(`Trip Notes: ${customer.notes}`, maxW);
      nLines.forEach((line) => { ensureSpace(10.5); doc.text(line, margin, y); y += 10.5; });
    }
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.3);
    doc.setTextColor(100, 116, 139);
    const tLines = doc.splitTextToSize(`Terms & Conditions: ${company.terms || 'Toll, parking, permit & GST extra at actuals.'}`, maxW);
    tLines.forEach((line) => { ensureSpace(9.5); doc.text(line, margin, y); y += 9.5; });

    doc.save(`RTT_${safeName}.pdf`);
    return { source: 'client_fallback' };
  }
}
