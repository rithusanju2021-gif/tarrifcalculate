/** Quotation PDF & WhatsApp export service (v3.1).
 *
 * Upgrades:
 *  - AUD-003: Full multi-day summary breakdown across WhatsApp, PDF & Preview.
 *  - AUD-004: Standardized 2-decimal KM precision matching tariff formulas.
 *  - AUD-012: Lazy dynamic `import('jspdf')` so initial load drops ~630 kB.
 *  - AUD-015: Fallback jsPDF now includes customer email, pickup_time, passengers & pickup_address.
 *  - AUD-021: Unified WhatsApp template matching backend quotation_service.py identically.
 *  - AUD-030: Prepends India country code '91' for 10-digit Indian phone numbers in wa.me links.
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

export function buildWhatsAppUrl(text, phone = '') {
  let digits = String(phone || '').replace(/\D/g, '');
  if (digits.length === 10) {
    digits = `91${digits}`;
  }
  const base = digits ? `https://wa.me/${digits}` : 'https://wa.me/';
  return `${base}?text=${encodeURIComponent(text)}`;
}

export function buildLocalWhatsAppText(payload) {
  const company = payload.company || {};
  const customer = payload.customer || {};
  const details = payload.details || {};
  const isMulti = Boolean(payload.is_multiday);
  const totalKm = Number(payload.total_km) || 0;
  const totalCost = Number(payload.total_cost) || 0;

  const lines = [
    `*${String(company.name || 'RITHISH TOURS & TRAVELS').toUpperCase()}*`,
    `_${company.tagline || 'Official Vehicle Rental & Tour Quotation'}_`,
  ];
  if (company.website) lines.push(`Website: ${company.website}`);
  if (company.phone) lines.push(`Phone: ${company.phone}`);

  lines.push(
    '------------------------',
    `*Trip Type:* ${isMulti ? 'Multi-Day Tour Package' : 'One-Day Trip'}`,
    `*Trip:* ${payload.title || 'Tour Quotation'}`,
    `*Vehicle:* ${payload.vehicle_name || 'Tourist Vehicle'}`,
    `*Total Coverage KM:* ${formatKm(totalKm)} km`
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
    if (calc.method_label || calc.base_rental !== undefined) {
      lines.push(`*Rental Breakdown (${calc.method_label || 'Day-Rent Method'}):*`);
      lines.push(`- Chargeable Days: ${calc.chargeable_days || 1}`);
      if (Number(calc.included_distance_km) > 0) lines.push(`- Included / Min KM: ${formatKm(calc.included_distance_km)} km`);
      if (Number(calc.extra_distance_km) > 0) lines.push(`- Extra KM: ${formatKm(calc.extra_distance_km)} km`);
      lines.push(`- Base Rental / KM Charge: ₹${formatINR(calc.base_rental)}`);
      if (Number(calc.extra_km_charge) > 0) lines.push(`- Extra KM Charge: ₹${formatINR(calc.extra_km_charge)}`);
      if (Number(calc.fuel_charge) > 0) lines.push(`- Fuel Charge: ₹${formatINR(calc.fuel_charge)}`);
      lines.push(`- Driver Bata: ₹${formatINR(calc.driver_bata_total)}`);
      if (Number(calc.additional_charges_total) > 0) lines.push(`- Other Applicable Charges: ₹${formatINR(calc.additional_charges_total)}`);
      if (Number(calc.night_charge) > 0) lines.push(`- Night Charge: ₹${formatINR(calc.night_charge)}`);
      if (Number(calc.discount_amount) > 0) lines.push(`- Discount: -₹${formatINR(calc.discount_amount)}`);
    }
  } else {
    const summary = details.summary || {};
    const daysCount = summary.days_count ?? (details.days || []).length ?? 1;
    const chargeableDays = summary.chargeable_days ?? daysCount;
    lines.push('*Rental Breakdown:*');
    lines.push(`- Duration: ${daysCount} day(s) (${chargeableDays} chargeable)`);
    if (Number(summary.included_distance_km) > 0) lines.push(`- Included / Min KM: ${formatKm(summary.included_distance_km)} km`);
    if (Number(summary.extra_distance_km) > 0) lines.push(`- Extra KM: ${formatKm(summary.extra_distance_km)} km`);
    lines.push(`- Base Rental Total: ₹${formatINR(summary.base_rental)}`);
    if (Number(summary.extra_km_charge) > 0) lines.push(`- Extra KM Charges: ₹${formatINR(summary.extra_km_charge)}`);
    if (Number(summary.fuel_charge) > 0) lines.push(`- Fuel Charges: ₹${formatINR(summary.fuel_charge)}`);
    lines.push(`- Driver Bata Total: ₹${formatINR(summary.driver_bata_total)}`);
    if (Number(summary.min_day_adjustment) > 0) lines.push(`- Min Billing Day Adjustment: ₹${formatINR(summary.min_day_adjustment)}`);
    if (Number(summary.night_charge) > 0) lines.push(`- Night Charges: ₹${formatINR(summary.night_charge)}`);
    if (Number(summary.additional_charges_total) > 0) lines.push(`- Other Applicable Charges: ₹${formatINR(summary.additional_charges_total)}`);
    if (Number(summary.discount_amount) > 0) lines.push(`- Discount: -₹${formatINR(summary.discount_amount)}`);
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
    // Lazy-load jsPDF only when needed (keeps initial bundle lean — fixes AUD-012)
    const [{ jsPDF }, logoInfo] = await Promise.all([
      import('jspdf'),
      loadLogoDataUrl(),
    ]);
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });
    const company = payload.company || {};
    const customer = payload.customer || {};
    const details = payload.details || {};
    const pageW = 595.28;
    const margin = 36;
    const maxW = 523;
    let y = 44;

    const drawLaterPageHeader = () => {
      if (logoInfo?.dataUrl) {
        const box = 48;
        const ratio = logoInfo.width / logoInfo.height || 1;
        const drawW = ratio >= 1 ? box : box * ratio;
        const drawH = ratio >= 1 ? box / ratio : box;
        doc.addImage(logoInfo.dataUrl, 'PNG', margin, 2, drawW, drawH, undefined, 'FAST');
      }
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text(
        `${company.name || 'Rithish Tours & Travels'} — Page ${doc.getNumberOfPages()}`,
        pageW - margin,
        29,
        { align: 'right' }
      );
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.6);
      doc.line(margin, 44, margin + maxW, 44);
    };

    const ensureSpace = (needed = 22) => {
      if (y + needed > 792) {
        doc.addPage();
        drawLaterPageHeader();
        y = 62;
      }
    };

    const writeWrapped = (text, size = 9.2, style = 'normal', color = [30, 41, 59], gap = 13) => {
      doc.setFont('helvetica', style);
      doc.setFontSize(size);
      doc.setTextColor(...color);
      const clean = String(text || '').replaceAll('₹', 'Rs. ');
      const lines = doc.splitTextToSize(clean, maxW);
      lines.forEach((line) => {
        ensureSpace(gap);
        doc.text(line, margin, y);
        y += gap;
      });
    };

    if (logoInfo?.dataUrl) {
      const box = 138;
      const ratio = logoInfo.width / logoInfo.height || 1;
      const drawW = ratio >= 1 ? box : box * ratio;
      const drawH = ratio >= 1 ? box / ratio : box;
      doc.addImage(logoInfo.dataUrl, 'PNG', (pageW - drawW) / 2, 0, drawW, drawH, undefined, 'FAST');
      y = 104;
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(logoInfo?.dataUrl ? 14 : 17);
    doc.setTextColor(15, 41, 66);
    doc.text(
      String(company.name || 'RITHISH TOURS & TRAVELS').toUpperCase(),
      logoInfo?.dataUrl ? pageW / 2 : margin,
      y,
      logoInfo?.dataUrl ? { align: 'center' } : undefined
    );
    y += 16;
    writeWrapped(company.tagline || 'Vehicle Distance & Tour Tariff Quotation', 9.5, 'bold', [180, 83, 9], 13);
    writeWrapped(
      [company.address, company.phone ? `Phone: ${company.phone}` : '', company.email ? `Email: ${company.email}` : '', company.website]
        .filter(Boolean)
        .join(' | '),
      8.2,
      'normal',
      [100, 116, 139],
      11
    );
    y += 4;
    doc.setDrawColor(180, 83, 9);
    doc.setLineWidth(1.3);
    doc.line(margin, y, margin + maxW, y);
    y += 17;

    writeWrapped(`Trip: ${payload.title || 'Tour Quotation'}`, 10.5, 'bold', [15, 23, 42], 14);
    writeWrapped(
      `Vehicle: ${payload.vehicle_name || 'Tourist Vehicle'} | Type: ${payload.is_multiday ? 'Multi-Day Tour Package' : 'One-Day Trip'} | Total Coverage KM: ${formatKm(payload.total_km)} km`,
      9,
      'normal',
      [30, 41, 59],
      13
    );
    writeWrapped(
      `Customer: ${customer.name || '-'} | Phone: ${customer.phone || '-'} | Email: ${customer.email || '-'}`,
      8.8,
      'normal',
      [51, 65, 85],
      12.5
    );
    writeWrapped(
      `Date: ${customer.pickup_date || '-'}${customer.return_date ? ` to ${customer.return_date}` : ''}${customer.pickup_time ? ` (${customer.pickup_time})` : ''} | Passengers: ${customer.passengers || '-'}`,
      8.8,
      'normal',
      [51, 65, 85],
      12.5
    );
    if (customer.pickup_address) {
      writeWrapped(`Pickup Point: ${customer.pickup_address}`, 8.6, 'normal', [51, 65, 85], 12.5);
    }
    y += 8;

    if (!payload.is_multiday) {
      const calc = details.calculation || {};
      writeWrapped('Rental & Tariff Breakdown', 10.8, 'bold', [15, 41, 66], 15);
      writeWrapped(`Method: ${calc.method_label || 'Day-Rent Method'}`, 8.8, 'bold', [30, 41, 59], 12.5);
      writeWrapped(`Duration / Chargeable Days: ${calc.chargeable_days || 1} day(s)`, 8.8);
      writeWrapped(`Total Coverage KM: ${formatKm(calc.total_distance_km ?? payload.total_km)} km`, 8.8, 'bold', [15, 41, 66], 12.5);
      if (Number(calc.included_distance_km) > 0) writeWrapped(`Included / Min Billable KM: ${formatKm(calc.included_distance_km)} km`, 8.8);
      if (Number(calc.extra_distance_km) > 0) writeWrapped(`Extra KM: ${formatKm(calc.extra_distance_km)} km`, 8.8);
      writeWrapped(`Base Rental / KM Charge: Rs. ${formatINR(calc.base_rental)}`, 8.8);
      if (Number(calc.extra_km_charge) > 0) writeWrapped(`Extra KM Charges: Rs. ${formatINR(calc.extra_km_charge)}`, 8.8);
      if (Number(calc.fuel_charge) > 0) writeWrapped(`Fuel Charge: Rs. ${formatINR(calc.fuel_charge)}`, 8.8);
      writeWrapped(`Driver Bata: Rs. ${formatINR(calc.driver_bata_total)}`, 8.8);
      if (Number(calc.additional_charges_total) > 0) writeWrapped(`Other Applicable Charges: Rs. ${formatINR(calc.additional_charges_total)}`, 8.8);
      if (Number(calc.night_charge) > 0) writeWrapped(`Night Charge: Rs. ${formatINR(calc.night_charge)}`, 8.8);
      if (Number(calc.discount_amount) > 0) writeWrapped(`Discount: -Rs. ${formatINR(calc.discount_amount)}`, 8.8);
    } else {
      const summary = details.summary || {};
      const daysCount = summary.days_count ?? (details.days || []).length ?? 1;
      const chargeableDays = summary.chargeable_days ?? daysCount;
      writeWrapped('Package Rental & Tariff Breakdown', 10.8, 'bold', [15, 41, 66], 15);
      writeWrapped(`Duration: ${daysCount} day(s) (${chargeableDays} chargeable day(s))`, 8.8);
      writeWrapped(`Total Coverage KM: ${formatKm(summary.total_coverage_km ?? summary.total_distance_km ?? payload.total_km)} km`, 8.8, 'bold', [15, 41, 66], 12.5);
      if (Number(summary.included_distance_km) > 0) writeWrapped(`Included / Min Billable KM: ${formatKm(summary.included_distance_km)} km`, 8.8);
      if (Number(summary.extra_distance_km) > 0) writeWrapped(`Extra KM: ${formatKm(summary.extra_distance_km)} km`, 8.8);
      writeWrapped(`Base Rental Total: Rs. ${formatINR(summary.base_rental)}`, 8.8);
      if (Number(summary.extra_km_charge) > 0) writeWrapped(`Extra KM Charges: Rs. ${formatINR(summary.extra_km_charge)}`, 8.8);
      if (Number(summary.fuel_charge) > 0) writeWrapped(`Fuel Charges: Rs. ${formatINR(summary.fuel_charge)}`, 8.8);
      writeWrapped(`Driver Bata Total: Rs. ${formatINR(summary.driver_bata_total)}`, 8.8);
      if (Number(summary.min_day_adjustment) > 0) writeWrapped(`Minimum Billing Day Adjustment: Rs. ${formatINR(summary.min_day_adjustment)}`, 8.8);
      if (Number(summary.additional_charges_total) > 0) writeWrapped(`Other Applicable Charges: Rs. ${formatINR(summary.additional_charges_total)}`, 8.8);
      if (Number(summary.night_charge) > 0) writeWrapped(`Night Charges: Rs. ${formatINR(summary.night_charge)}`, 8.8);
      if (Number(summary.discount_amount) > 0) writeWrapped(`Discount: -Rs. ${formatINR(summary.discount_amount)}`, 8.8);
    }

    y += 10;
    ensureSpace(36);
    doc.setFillColor(15, 41, 66);
    doc.rect(margin, y, maxW, 30, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(253, 230, 138);
    doc.text(`GRAND TOTAL QUOTATION:  Rs. ${formatINR(payload.total_cost)}`, margin + 12, y + 19);
    y += 42;

    if (customer.notes) writeWrapped(`Trip Notes: ${customer.notes}`, 8.3, 'normal', [51, 65, 85], 11.5);
    writeWrapped(`Terms: ${company.terms || 'Toll, parking, permit & GST extra at actuals.'}`, 7.8, 'normal', [100, 116, 139], 10.5);

    doc.save(`RTT_${safeName}.pdf`);
    return { source: 'client_fallback' };
  }
}
