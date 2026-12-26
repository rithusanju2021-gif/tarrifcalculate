import React, { useEffect } from 'react';
import { X, Printer, FileDown, Copy, MessageCircle, Check } from 'lucide-react';
import { formatINR, formatKm } from '../../services/exportService';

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
  const isMulti = Boolean(payload.is_multiday);

  return (
    <div className="modal-backdrop no-print" role="dialog" aria-modal="true" aria-label="Quotation Preview" onClick={onClose}>
      <div className="modal-panel" style={{ maxWidth: '780px' }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
          <h2 style={{ fontSize: '1.08rem', fontWeight: 800 }}>Quotation Preview</h2>
          <button type="button" className="btn-icon" onClick={onClose} aria-label="Close preview">
            <X size={16} />
          </button>
        </div>

        {/* Branded Preview Sheet */}
        <div className="preview-sheet">
          <div style={{ textAlign: 'center', borderBottom: '2px solid #b45309', paddingBottom: '10px', marginBottom: '12px' }}>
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
            <div style={{ fontSize: '0.74rem', color: '#64748b', marginTop: '2px', overflowWrap: 'anywhere' }}>
              {[company.address, company.phone && `Phone: ${company.phone}`, company.email, company.website].filter(Boolean).join(' | ')}
            </div>
          </div>

          <div className="grid-form-2" style={{ background: '#f8fafc', padding: '10px', borderRadius: '6px', border: '1px solid #e2e8f0', marginBottom: '12px', gap: '6px' }}>
            <div><strong>Trip Type:</strong> {isMulti ? 'Multi-Day Tour Package' : 'One-Day Trip'}</div>
            <div><strong>Trip:</strong> {payload.title}</div>
            <div><strong>Vehicle:</strong> {payload.vehicle_name}{payload.seating_capacity ? ` (${payload.seating_capacity} Seater)` : ''}</div>
            <div><strong>Travel Date:</strong> {customer.pickup_date || '—'}{customer.return_date ? ` to ${customer.return_date}` : ''}</div>
            <div><strong>Customer:</strong> {customer.name || '—'} {customer.phone ? `(${customer.phone})` : ''}</div>
            <div><strong>Total Coverage KM:</strong> <span className="tabular" style={{ fontWeight: 700 }}>{Number(payload.total_km || 0).toFixed(2)} km</span></div>
          </div>

          {!isMulti ? (
            <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '6px', padding: '10px', marginBottom: '12px', fontSize: '0.8rem', color: '#334155', display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <div style={{ fontWeight: 700, color: '#0f2942', marginBottom: '2px' }}>Rental &amp; Tariff Breakdown</div>
              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}><span>Method</span><strong>{calc.method_label || 'Day-Rent Method'}</strong></div>
              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}><span>Duration / Chargeable Days</span><strong>{calc.chargeable_days || 1} day(s)</strong></div>
              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}><span>Total Coverage KM</span><strong className="tabular">{formatKm(calc.total_distance_km ?? payload.total_km)} km</strong></div>
              {Number(calc.included_distance_km) > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}><span>Included / Min Billable KM</span><strong className="tabular">{formatKm(calc.included_distance_km)} km</strong></div>
              )}
              {Number(calc.extra_distance_km) > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}><span>Extra KM</span><strong className="tabular">{formatKm(calc.extra_distance_km)} km</strong></div>
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}><span>Base Rental / KM Charge</span><strong className="tabular">₹{formatINR(calc.base_rental)}</strong></div>
              {Number(calc.extra_km_charge) > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}><span>Extra KM Charges</span><strong className="tabular">₹{formatINR(calc.extra_km_charge)}</strong></div>
              )}
              {Number(calc.fuel_charge) > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}><span>Fuel Charge</span><strong className="tabular">₹{formatINR(calc.fuel_charge)}</strong></div>
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}><span>Driver Bata</span><strong className="tabular">₹{formatINR(calc.driver_bata_total)}</strong></div>
              {Number(calc.additional_charges_total) > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}><span>Other Applicable Charges</span><strong className="tabular">₹{formatINR(calc.additional_charges_total)}</strong></div>
              )}
              {Number(calc.night_charge) > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}><span>Night Charge</span><strong className="tabular">₹{formatINR(calc.night_charge)}</strong></div>
              )}
              {Number(calc.discount_amount) > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px', color: '#047857' }}><span>Discount</span><strong className="tabular">−₹{formatINR(calc.discount_amount)}</strong></div>
              )}
            </div>
          ) : (
            details.summary && (
              <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '6px', padding: '10px', marginBottom: '12px', fontSize: '0.8rem', color: '#334155', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <div style={{ fontWeight: 700, color: '#0f2942', marginBottom: '2px' }}>Package Rental &amp; Tariff Breakdown</div>
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}><span>Duration</span><strong>{details.summary.days_count} day(s) ({details.summary.chargeable_days} chargeable)</strong></div>
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}><span>Total Coverage KM</span><strong className="tabular">{formatKm(details.summary.total_coverage_km ?? details.summary.total_distance_km ?? payload.total_km)} km</strong></div>
                {Number(details.summary.included_distance_km) > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}><span>Included / Min Billable KM</span><strong className="tabular">{formatKm(details.summary.included_distance_km)} km</strong></div>
                )}
                {Number(details.summary.extra_distance_km) > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}><span>Extra KM</span><strong className="tabular">{formatKm(details.summary.extra_distance_km)} km</strong></div>
                )}
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}><span>Base Rental Total</span><strong className="tabular">₹{formatINR(details.summary.base_rental)}</strong></div>
                {Number(details.summary.extra_km_charge) > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}><span>Extra KM Charges</span><strong className="tabular">₹{formatINR(details.summary.extra_km_charge)}</strong></div>
                )}
                {Number(details.summary.fuel_charge) > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}><span>Fuel Charges</span><strong className="tabular">₹{formatINR(details.summary.fuel_charge)}</strong></div>
                )}
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}><span>Driver Bata Total</span><strong className="tabular">₹{formatINR(details.summary.driver_bata_total)}</strong></div>
                {Number(details.summary.min_day_adjustment) > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}><span>Min Billing Day Adjustment</span><strong className="tabular">₹{formatINR(details.summary.min_day_adjustment)}</strong></div>
                )}
                {Number(details.summary.additional_charges_total) > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}><span>Other Applicable Charges</span><strong className="tabular">₹{formatINR(details.summary.additional_charges_total)}</strong></div>
                )}
                {Number(details.summary.night_charge) > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}><span>Night Charges</span><strong className="tabular">₹{formatINR(details.summary.night_charge)}</strong></div>
                )}
                {Number(details.summary.discount_amount) > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px', color: '#047857' }}><span>Discount</span><strong className="tabular">−₹{formatINR(details.summary.discount_amount)}</strong></div>
                )}
              </div>
            )
          )}

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '6px 10px', background: '#0f2942', color: '#ffffff', padding: '10px 14px', borderRadius: '6px', marginBottom: '10px' }}>
            <span style={{ fontWeight: 700, fontSize: '0.84rem' }}>GRAND TOTAL QUOTATION</span>
            <span className="tabular" style={{ fontWeight: 800, fontSize: '1.12rem', color: '#fde68a' }}>
              ₹{formatINR(payload.total_cost)}
            </span>
          </div>

          <div style={{ fontSize: '0.73rem', color: '#64748b', overflowWrap: 'anywhere' }}>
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
