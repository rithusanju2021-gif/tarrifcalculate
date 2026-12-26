import React, { useEffect } from 'react';
import { X, Printer, FileDown, Copy, MessageCircle, Check } from 'lucide-react';
import { formatINR, formatKm } from '../../services/exportService';
import { getMethodShortLabel } from '../../store/pricingEngine';

function extractRoute(stops = [], includeReturn = false) {
  const names = (stops || []).map((s) => String(s?.name || '').trim()).filter(Boolean);
  if (!names.length) return '';
  if (includeReturn && names.length >= 2) names.push(names[0]);
  return names.join(' → ');
}

export default function QuotationPreviewModal({
  open,
  payload,
  onClose,
  onDownloadPdf,
  onPrint,
  onCopyWhatsApp,
  onOpenWhatsApp,
  isDownloadingPdf = false,
  isCopied = false,
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open || !payload) return null;

  const company = payload.company || {};
  const customer = payload.customer || {};
  const details = payload.details || {};
  const calc = details.calculation || {};
  const charges = calc.additional_charges || {};
  const isMulti = Boolean(payload.is_multiday);
  const tRaw = String(payload.tour_type || details.tour_type || '').toLowerCase();
  const tripTypeLabel = tRaw === 'local_sightseeing' ? 'Local Sightseeing' : (isMulti || tRaw === 'multi_day') ? 'Multi-Day Tour Package' : 'One-Day Trip';
  const days = details.days || [];
  const summary = details.summary || {};
  const pkgCharges = summary.package_additional_charges || {};

  return (
    <div className="modal-backdrop no-print" role="dialog" aria-modal="true" aria-label="Quotation Preview" onClick={onClose}>
      <div className="modal-panel" style={{ maxWidth: '790px' }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
          <h2 style={{ fontSize: '1.08rem', fontWeight: 800 }}>Quotation Preview</h2>
          <button type="button" className="btn-icon" onClick={onClose} aria-label="Close preview">
            <X size={16} />
          </button>
        </div>

        {/* Branded Preview Sheet */}
        <div className="preview-sheet">
          <div style={{ textAlign: 'center', borderBottom: '2px solid #b45309', paddingBottom: '8px', marginBottom: '10px' }}>
            <img
              src="/Centered%20Rithish%20Tours%20Logo.png"
              alt="Rithish Tours & Travels"
              className="preview-logo-img"
            />
            <div style={{ fontSize: 'clamp(1.02rem, 4vw, 1.18rem)', fontWeight: 800, color: '#0f2942' }}>
              {String(company.name || 'Rithish Tours & Travels').toUpperCase()}
            </div>
            <div style={{ fontSize: '0.84rem', fontWeight: 600, color: '#b45309' }}>
              {company.tagline || 'Official Vehicle Distance & Tour Tariff Quotation'}
            </div>
            <div style={{ fontSize: '0.73rem', color: '#64748b', marginTop: '2px', overflowWrap: 'anywhere' }}>
              {[company.address, company.phone && `Phone: ${company.phone}`, company.email, company.website].filter(Boolean).join(' | ')}
            </div>
          </div>

          <div className="grid-form-2" style={{ background: '#f8fafc', padding: '9px', borderRadius: '6px', border: '1px solid #e2e8f0', marginBottom: '10px', gap: '5px', fontSize: '0.79rem' }}>
            <div><strong>Trip Type:</strong> {tripTypeLabel}</div>
            <div><strong>Quotation:</strong> {payload.title}</div>
            <div><strong>Vehicle:</strong> {payload.vehicle_name}</div>
            <div><strong>Travel Date:</strong> {customer.pickup_date || '—'}{customer.return_date ? ` to ${customer.return_date}` : ''}</div>
            <div><strong>Customer:</strong> {customer.name || '—'} {customer.phone ? `(${customer.phone})` : ''}</div>
            <div><strong>Total Distance:</strong> <span className="tabular" style={{ fontWeight: 700 }}>{formatKm(payload.total_km)} km</span></div>
          </div>

          {!isMulti ? (
            <>
              {extractRoute(details.stops, details.includeReturn) && (
                <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '6px', padding: '8px 10px', marginBottom: '10px', fontSize: '0.78rem', color: '#334155' }}>
                  <strong>Itinerary:</strong> {extractRoute(details.stops, details.includeReturn)}
                </div>
              )}
              <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '6px', padding: '10px', marginBottom: '10px', fontSize: '0.79rem', color: '#334155', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <div style={{ fontWeight: 700, color: '#0f2942', marginBottom: '2px' }}>Tariff &amp; Complete Expense Breakdown</div>
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}><span>Method</span><strong>{getMethodShortLabel(calc.tariff_method)}</strong></div>
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}><span>Number of Days</span><strong className="tabular">{calc.chargeable_days || 1} day(s)</strong></div>
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}><span>Total Distance</span><strong className="tabular">{formatKm(calc.total_distance_km ?? payload.total_km)} km</strong></div>
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}><span>{calc.tariff_method === 'km_wise' || calc.tariff_method === 'per_km' || calc.tariff_method === 'per_km_flat' ? 'Distance Charges' : 'Base Rent'}</span><strong className="tabular">₹{formatINR(calc.base_rental)}</strong></div>
                {Number(calc.included_distance_km) > 0 && (
                  <>
                    <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}>
                      <span>Included KM ({calc.included_km_scope === 'per_trip' ? 'entire trip' : 'per day'})</span>
                      <strong className="tabular">{formatKm(calc.included_distance_km)} km</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}>
                      <span>Extra KM</span>
                      <strong className="tabular">{formatKm(calc.extra_distance_km)} km</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}>
                      <span>Extra KM Charges</span>
                      <strong className="tabular">₹{formatINR(calc.extra_km_charge)}</strong>
                    </div>
                  </>
                )}
                {Number(calc.included_distance_km) <= 0 && Number(calc.extra_km_charge) > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}><span>Extra KM Charges</span><strong className="tabular">₹{formatINR(calc.extra_km_charge)}</strong></div>
                )}
                {Number(calc.fuel_charge) > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}><span>Fuel Charges</span><strong className="tabular">₹{formatINR(calc.fuel_charge)}</strong></div>
                )}
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}>
                  <span>Driver Batta {calc.driver_bata_mode === 'total' ? '(Manual Total)' : `(${calc.bata_days ?? calc.chargeable_days ?? 1} day(s))`}</span>
                  <strong className="tabular">₹{formatINR(calc.driver_bata_total)}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}><span>Toll</span><strong className="tabular">₹{formatINR(charges.toll)}</strong></div>
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}><span>Parking</span><strong className="tabular">₹{formatINR(charges.parking)}</strong></div>
                {Number(charges.permit) > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}><span>State Permit</span><strong className="tabular">₹{formatINR(charges.permit)}</strong></div>
                )}
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}><span>Additional Charges</span><strong className="tabular">₹{formatINR(charges.additional)}</strong></div>
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}><span>{charges.other_label || 'Other Expenses'}</span><strong className="tabular">₹{formatINR(charges.other)}</strong></div>
                {(charges.custom_expenses || []).filter((it) => Number(it.amount) > 0).map((it, idx) => (
                  <div key={it.id || `pv-ce-${idx}`} style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}>
                    <span>{it.label || `Custom Expense ${idx + 1}`}</span>
                    <strong className="tabular">₹{formatINR(it.amount)}</strong>
                  </div>
                ))}
                {Number(calc.night_charge) > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}><span>Night Charge</span><strong className="tabular">₹{formatINR(calc.night_charge)}</strong></div>
                )}
                {Number(calc.discount_amount) > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px', color: '#047857' }}><span>Discount</span><strong className="tabular">−₹{formatINR(calc.discount_amount)}</strong></div>
                )}
              </div>
            </>
          ) : (
            <>
              {days.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '7px', marginBottom: '10px' }}>
                  <div style={{ fontWeight: 700, color: '#0f2942', fontSize: '0.82rem' }}>Day-Wise Itinerary &amp; Tariff Breakdown</div>
                  {days.map((d, idx) => {
                    const dc = d.additional_charges || {};
                    const routeStr = extractRoute(d.stops, d.includeReturn);
                    return (
                      <div key={`pv-day-${d.id || d.day_number || idx}`} style={{ border: '1px solid #cbd5e1', borderRadius: '6px', padding: '7px 9px', background: '#ffffff', fontSize: '0.75rem' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px', fontWeight: 700, color: '#0f2942', marginBottom: '2px' }}>
                          <span>Day {d.day_number || idx + 1}: {d.title || `Day ${d.day_number || idx + 1}`}</span>
                          <span style={{ color: '#b45309' }}>{getMethodShortLabel(d.tariff_method)} • {d.chargeable_days || d.trip_days || 1}d • {formatKm(d.total_distance_km)} km</span>
                        </div>
                        {(d.vehicle_name || routeStr || d.overnight_halt) && (
                          <div style={{ color: '#64748b', fontSize: '0.7rem', marginBottom: '3px' }}>
                            {[d.vehicle_name ? `Vehicle: ${d.vehicle_name}` : '', routeStr ? `Route: ${routeStr}` : '', d.overnight_halt ? `Halt: ${d.overnight_halt}` : ''].filter(Boolean).join(' | ')}
                          </div>
                        )}
                        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '4px 12px', color: '#334155' }}>
                          <span>
                            {d.tariff_method === 'km_wise' || d.tariff_method === 'per_km' || d.tariff_method === 'per_km_flat' ? 'Distance Charges' : 'Base Rent'}: ₹{formatINR(d.base_rental)}
                            {Number(d.included_distance_km) > 0 ? ` • Incl: ${formatKm(d.included_distance_km)} km (${d.included_km_scope === 'per_trip' ? 'trip' : 'day'}) • Extra: ${formatKm(d.extra_distance_km)} km (₹${formatINR(d.extra_km_charge)})` : ''}
                            {Number(d.included_distance_km) <= 0 && Number(d.extra_km_charge) > 0 ? ` • Extra KM: ₹${formatINR(d.extra_km_charge)}` : ''}
                            {Number(d.fuel_charge) > 0 ? ` • Fuel: ₹${formatINR(d.fuel_charge)}` : ''}
                            {` • Batta${d.driver_bata_mode === 'total' ? ' (Total)' : ` (${d.bata_days ?? d.chargeable_days ?? 1}d)`}: ₹${formatINR(d.driver_bata_total)}`}
                            {Number(dc.toll) > 0 ? ` • Toll: ₹${formatINR(dc.toll)}` : ''}
                            {Number(dc.parking) > 0 ? ` • Parking: ₹${formatINR(dc.parking)}` : ''}
                            {Number(dc.additional) > 0 ? ` • Addl: ₹${formatINR(dc.additional)}` : ''}
                            {Number(dc.other) > 0 ? ` • ${dc.other_label || 'Other'}: ₹${formatINR(dc.other)}` : ''}
                            {(dc.custom_expenses || []).filter((it) => Number(it.amount) > 0).map((it) => ` • ${it.label || 'Expense'}: ₹${formatINR(it.amount)}`).join('')}
                          </span>
                          <strong className="tabular" style={{ color: '#0f2942' }}>Day Total: ₹{formatINR(d.final_amount)}</strong>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '6px', padding: '10px', marginBottom: '10px', fontSize: '0.79rem', color: '#334155', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <div style={{ fontWeight: 700, color: '#0f2942', marginBottom: '2px' }}>Complete Expense Breakdown</div>
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}><span>Duration</span><strong>{summary.days_count || days.length} segment(s) ({summary.chargeable_days || days.length} chargeable day(s))</strong></div>
                {(Number(summary.included_distance_km) > 0 || Number(summary.extra_distance_km) > 0) && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}>
                    <span>Included KM / Extra KM</span>
                    <strong className="tabular">{formatKm(summary.included_distance_km)} km / {formatKm(summary.extra_distance_km)} km</strong>
                  </div>
                )}
                {(Number(summary.rent_charge_total) > 0 || Number(summary.distance_charge_total) > 0) ? (
                  <>
                    {Number(summary.rent_charge_total) > 0 && (
                      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}><span>Base Rental Charges</span><strong className="tabular">₹{formatINR(summary.rent_charge_total)}</strong></div>
                    )}
                    {Number(summary.distance_charge_total) > 0 && (
                      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}><span>Distance Charges (KM-Based)</span><strong className="tabular">₹{formatINR(summary.distance_charge_total)}</strong></div>
                    )}
                  </>
                ) : (
                  <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}><span>Base Rental Charges</span><strong className="tabular">₹{formatINR(summary.base_rental)}</strong></div>
                )}
                {Number(summary.extra_km_charge) > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}><span>Extra KM Charges</span><strong className="tabular">₹{formatINR(summary.extra_km_charge)}</strong></div>
                )}
                {Number(summary.fuel_charge) > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}><span>Fuel Charges</span><strong className="tabular">₹{formatINR(summary.fuel_charge)}</strong></div>
                )}
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}><span>Driver Batta Total</span><strong className="tabular">₹{formatINR(summary.driver_bata_total)}</strong></div>
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}><span>Toll</span><strong className="tabular">₹{formatINR(summary.toll_total ?? pkgCharges.toll ?? 0)}</strong></div>
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}><span>Parking</span><strong className="tabular">₹{formatINR(summary.parking_total ?? pkgCharges.parking ?? 0)}</strong></div>
                {Number(summary.permit_total ?? pkgCharges.permit ?? 0) > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}><span>State Permit</span><strong className="tabular">₹{formatINR(summary.permit_total ?? pkgCharges.permit)}</strong></div>
                )}
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}><span>Additional Charges</span><strong className="tabular">₹{formatINR(summary.additional_fee_total ?? pkgCharges.additional ?? 0)}</strong></div>
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}><span>{pkgCharges.other_label || 'Other Expenses'}</span><strong className="tabular">₹{formatINR(summary.other_total ?? pkgCharges.other ?? 0)}</strong></div>
                {Number(summary.custom_expenses_total ?? pkgCharges.custom_expenses_total ?? 0) > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}>
                    <span>Custom Expenses</span>
                    <strong className="tabular">₹{formatINR(summary.custom_expenses_total ?? pkgCharges.custom_expenses_total)}</strong>
                  </div>
                )}
                {Number(summary.min_day_adjustment) > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}><span>Min Billing Day Adjustment</span><strong className="tabular">₹{formatINR(summary.min_day_adjustment)}</strong></div>
                )}
                {Number(summary.night_charge) > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}><span>Night Charges</span><strong className="tabular">₹{formatINR(summary.night_charge)}</strong></div>
                )}
                {Number(summary.discount_amount) > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px', color: '#047857' }}><span>Discount</span><strong className="tabular">−₹{formatINR(summary.discount_amount)}</strong></div>
                )}
              </div>
            </>
          )}

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '6px 10px', background: '#0f2942', color: '#ffffff', padding: '10px 14px', borderRadius: '6px', marginBottom: '8px' }}>
            <span style={{ fontWeight: 700, fontSize: '0.84rem' }}>GRAND TOTAL QUOTATION</span>
            <span className="tabular" style={{ fontWeight: 800, fontSize: '1.12rem', color: '#fde68a' }}>
              ₹{formatINR(payload.total_cost)}
            </span>
          </div>

          <div style={{ fontSize: '0.72rem', color: '#64748b', overflowWrap: 'anywhere' }}>
            <strong>Terms:</strong> {company.terms}
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', justifyContent: 'flex-end' }}>
          <button type="button" className="btn-secondary" style={{ flex: '1 1 120px' }} onClick={onPrint}>
            <Printer size={15} /> Print
          </button>
          <button type="button" className="btn-secondary" style={{ flex: '1 1 140px' }} onClick={onCopyWhatsApp}>
            {isCopied ? <Check size={15} color="var(--accent-emerald)" /> : <Copy size={15} />}
            {isCopied ? 'Copied!' : 'Copy WhatsApp'}
          </button>
          <button type="button" className="btn-secondary" style={{ flex: '1 1 145px' }} onClick={onOpenWhatsApp}>
            <MessageCircle size={15} color="var(--accent-emerald)" /> Open WhatsApp
          </button>
          <button type="button" className="btn-primary" style={{ flex: '1 1 145px' }} onClick={onDownloadPdf} disabled={isDownloadingPdf}>
            <FileDown size={15} /> Download PDF
          </button>
        </div>
      </div>
    </div>
  );
}
