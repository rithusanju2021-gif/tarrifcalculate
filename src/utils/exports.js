import { jsPDF } from 'jspdf';
import apiClient from '../api/client';
import { formatIndianCurrency } from '../store/pricingEngine';

export function formatINR(val) {
  return formatIndianCurrency(val, '');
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
    `*Trip:* ${payload.title || 'Tour Quotation'}`,
    `*Vehicle:* ${payload.vehicle_name || 'Tourist Vehicle'}`,
    `*Total Distance:* ${totalKm.toFixed(2)} km`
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
    const legs = details.legs || [];
    if (legs.length > 0) {
      lines.push('*Route Breakdown:*');
      legs.forEach((leg, i) => {
        lines.push(`  ${i + 1}. ${leg.from} -> ${leg.to} (${Number(leg.distance_km || 0).toFixed(1)} km, ~${Math.round(Number(leg.duration_min || 0))} min)`);
      });
      lines.push('');
    }
    const calc = details.calculation || {};
    if (calc.explanation_lines?.length) {
      lines.push('*Calculation Explanation:*');
      calc.explanation_lines.forEach((ln) => lines.push(`- ${ln}`));
    } else if (calc.method_label) {
      lines.push(`*Tariff Method:* ${calc.method_label}`);
      lines.push(`- Base Rental: ₹${formatINR(calc.base_rental)}`);
      if (Number(calc.extra_km_charge) > 0) lines.push(`- Extra KM Charge: ₹${formatINR(calc.extra_km_charge)}`);
      if (Number(calc.fuel_charge) > 0) lines.push(`- Fuel Charge: ₹${formatINR(calc.fuel_charge)}`);
      lines.push(`- Driver Bata: ₹${formatINR(calc.driver_bata_total)}`);
      if (Number(calc.additional_charges_total) > 0) lines.push(`- Additional Charges: ₹${formatINR(calc.additional_charges_total)}`);
    }
  } else {
    const days = details.days || [];
    lines.push('*Day-Wise Itinerary:*');
    days.forEach((day, i) => {
      const route = (day.stops || []).map((s) => s.name).filter(Boolean).join(' -> ') || day.title || `Day ${i + 1}`;
      const halt = day.overnight_halt ? ` | Halt: ${day.overnight_halt}` : '';
      lines.push(`*Day ${day.day_number || i + 1}:* ${route}${halt}`);
      lines.push(`   ${Number(day.total_distance_km || day.actual_km || 0).toFixed(1)} km | ₹${formatINR(day.final_amount || day.total_cost)}`);
    });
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
    const res = await apiClient.post('/exports/whatsapp', payload, { timeout: 6000 });
    if (res.data?.text) return res.data.text;
  } catch {
    // Seamless local fallback when backend is sleeping/offline
  }
  return buildLocalWhatsAppText(payload);
}

export function openWhatsAppShare(text, phone = '') {
  const digits = String(phone || '').replace(/\D/g, '');
  const base = digits ? `https://wa.me/${digits}` : 'https://wa.me/';
  window.open(`${base}?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
}

export async function downloadQuotationPdf(payload) {
  const safeName =
    String(payload.title || 'Quotation')
      .replace(/[^A-Za-z0-9._-]+/g, '_')
      .replace(/^[._-]+|[._-]+$/g, '')
      .slice(0, 48) || 'Quotation';

  try {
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
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });
    const company = payload.company || {};
    const customer = payload.customer || {};
    const details = payload.details || {};
    const margin = 36;
    const maxW = 523;
    let y = 44;

    const ensureSpace = (needed = 22) => {
      if (y + needed > 792) {
        doc.addPage();
        y = 42;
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

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(17);
    doc.setTextColor(15, 41, 66);
    doc.text(String(company.name || 'RITHISH TOURS & TRAVELS').toUpperCase(), margin, y);
    y += 17;
    writeWrapped(company.tagline || 'Vehicle Distance & Tour Tariff Quotation', 9.5, 'bold', [180, 83, 9], 13);
    writeWrapped(
      [company.address, company.phone ? `Phone: ${company.phone}` : '', company.website].filter(Boolean).join(' | '),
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
      `Vehicle: ${payload.vehicle_name || 'Tourist Vehicle'} | Type: ${payload.is_multiday ? 'Multi-Day Tour' : 'One-Day Trip'} | Total Distance: ${Number(payload.total_km || 0).toFixed(2)} km`,
      9,
      'normal',
      [30, 41, 59],
      13
    );
    if (customer.name || customer.phone || customer.pickup_date) {
      writeWrapped(
        `Customer: ${customer.name || '-'} | Phone: ${customer.phone || '-'} | Date: ${customer.pickup_date || '-'}${customer.return_date ? ` to ${customer.return_date}` : ''}`,
        8.8,
        'normal',
        [51, 65, 85],
        13
      );
    }
    y += 8;

    if (!payload.is_multiday) {
      writeWrapped('Route Legs & Distances', 10.8, 'bold', [15, 41, 66], 15);
      (details.legs || []).forEach((leg, i) => {
        writeWrapped(
          `${i + 1}. ${leg.from} -> ${leg.to} : ${Number(leg.distance_km || 0).toFixed(2)} km (~${Math.round(Number(leg.duration_min || 0))} min) [${leg.source || 'LIVE'}]`,
          8.8,
          'normal',
          [30, 41, 59],
          12.5
        );
      });
      y += 8;
      const calc = details.calculation || {};
      writeWrapped('Calculation Explanation', 10.8, 'bold', [15, 41, 66], 15);
      if (calc.explanation_lines?.length) {
        calc.explanation_lines.forEach((ln) => writeWrapped(`- ${ln}`, 8.8, 'normal', [30, 41, 59], 12.5));
      } else {
        writeWrapped(`Method: ${calc.method_label || 'Day-Rent Method'}`, 8.8, 'bold', [30, 41, 59], 12.5);
        writeWrapped(`Base Rental: Rs. ${formatINR(calc.base_rental)} | Extra KM Charge: Rs. ${formatINR(calc.extra_km_charge)} | Driver Bata: Rs. ${formatINR(calc.driver_bata_total)}`, 8.8, 'normal', [30, 41, 59], 12.5);
      }
    } else {
      writeWrapped('Day-Wise Itinerary', 10.8, 'bold', [15, 41, 66], 15);
      (details.days || []).forEach((day, i) => {
        const route = (day.stops || []).map((s) => s.name).filter(Boolean).join(' -> ') || day.title || `Day ${i + 1}`;
        writeWrapped(
          `Day ${day.day_number || i + 1}: ${route} | Halt: ${day.overnight_halt || '-'} | ${Number(day.total_distance_km || day.actual_km || 0).toFixed(1)} km | Rs. ${formatINR(day.final_amount || day.total_cost)}`,
          8.6,
          'normal',
          [30, 41, 59],
          12.5
        );
      });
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
