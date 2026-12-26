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
            <div style={{ fontSize: 'clamp(1.05rem, 4vw, 1.25rem)', fontWeight: 800, color: '#0f2942' }}>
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
            <div><strong>Trip:</strong> {payload.title}</div>
            <div><strong>Vehicle:</strong> {payload.vehicle_name}</div>
            <div><strong>Customer:</strong> {customer.name || '—'} {customer.phone ? `(${customer.phone})` : ''}</div>
            <div><strong>Travel Date:</strong> {customer.pickup_date || '—'}{customer.return_date ? ` to ${customer.return_date}` : ''}</div>
            <div><strong>Passengers:</strong> {customer.passengers || '—'}</div>
            <div><strong>Total Distance:</strong> <span className="tabular">{Number(payload.total_km || 0).toFixed(2)} km</span></div>
          </div>

          {!isMulti ? (
            <>
              <div className="desktop-only-table data-table-wrap" style={{ marginBottom: '12px' }}>
                <table className="data-table" style={{ color: '#0f172a' }}>
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Route Leg</th>
                      <th>Distance</th>
                      <th>Source</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(details.legs || []).map((leg, i) => (
                      <tr key={`pv-${i}`}>
                        <td>{i + 1}</td>
                        <td>{leg.from} → {leg.to}</td>
                        <td className="tabular">{Number(leg.distance_km || 0).toFixed(2)} km</td>
                        <td>{leg.source}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="mobile-only-cards" style={{ marginBottom: '12px' }}>
                {(details.legs || []).map((leg, i) => (
                  <div key={`pvm-${i}`} style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '6px', padding: '8px 10px', fontSize: '0.78rem', color: '#0f172a' }}>
                    <div style={{ fontWeight: 700, wordBreak: 'break-word' }}>{i + 1}. {leg.from} → {leg.to}</div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px', marginTop: '2px', color: '#475569' }}>
                      <span className="tabular" style={{ fontWeight: 700, color: '#92400e' }}>{Number(leg.distance_km || 0).toFixed(2)} km</span>
                      <span>{leg.source}</span>
                    </div>
                  </div>
                ))}
              </div>
              {calc.explanation_lines?.length > 0 && (
                <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '6px', padding: '10px', marginBottom: '12px' }}>
                  <div style={{ fontWeight: 700, marginBottom: '4px', color: '#0f2942' }}>Calculation Explanation</div>
                  {calc.explanation_lines.map((ln, idx) => (
                    <div key={`ex-${idx}`} style={{ fontSize: '0.8rem', color: '#334155' }}>{ln}</div>
                  ))}
                </div>
              )}
            </>
          ) : (
            <>
              <div className="desktop-only-table data-table-wrap" style={{ marginBottom: '12px' }}>
                <table className="data-table" style={{ color: '#0f172a' }}>
                  <thead>
                    <tr>
                      <th>Day</th>
                      <th>Route</th>
                      <th>Halt</th>
                      <th>KM</th>
                      <th style={{ textAlign: 'right' }}>Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(details.days || []).map((d, i) => (
                      <tr key={`pvd-${i}`}>
                        <td style={{ fontWeight: 700 }}>Day {d.day_number || i + 1}</td>
                        <td>{(d.stops || []).map((s) => s.name).join(' → ') || d.title}</td>
                        <td>{d.overnight_halt || '—'}</td>
                        <td className="tabular">{formatKm(d.total_distance_km ?? d.actual_km)}</td>
                        <td className="tabular" style={{ textAlign: 'right', fontWeight: 700 }}>₹{formatINR(d.final_amount ?? d.total_cost)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="mobile-only-cards" style={{ marginBottom: '12px' }}>
                {(details.days || []).map((d, i) => (
                  <div key={`pvdm-${i}`} style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '6px', padding: '8px 10px', fontSize: '0.78rem', color: '#0f172a' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px', fontWeight: 700 }}>
                      <span>Day {d.day_number || i + 1}</span>
                      <span className="tabular">₹{formatINR(d.final_amount ?? d.total_cost)}</span>
                    </div>
                    <div style={{ wordBreak: 'break-word', color: '#334155', marginTop: '2px' }}>
                      {(d.stops || []).map((s) => s.name).join(' → ') || d.title}
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px', marginTop: '2px', color: '#64748b', fontSize: '0.73rem' }}>
                      <span>Halt: {d.overnight_halt || '—'}</span>
                      <span className="tabular">{formatKm(d.total_distance_km ?? d.actual_km)} km</span>
                    </div>
                  </div>
                ))}
              </div>
              {details.summary && (
                <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '6px', padding: '10px', marginBottom: '12px', fontSize: '0.8rem', color: '#334155', display: 'flex', flexDirection: 'column', gap: '3px' }}>
                  <div style={{ fontWeight: 700, color: '#0f2942', marginBottom: '2px' }}>Package Tariff Summary</div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Chargeable Days</span><strong>{details.summary.chargeable_days} (travel: {details.summary.days_count})</strong></div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Base Rental Total</span><strong className="tabular">₹{formatINR(details.summary.base_rental)}</strong></div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Extra KM Charges</span><strong className="tabular">₹{formatINR(details.summary.extra_km_charge)}</strong></div>
                  {Number(details.summary.fuel_charge) > 0 && (
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Fuel Charges</span><strong className="tabular">₹{formatINR(details.summary.fuel_charge)}</strong></div>
                  )}
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Driver Bata Total</span><strong className="tabular">₹{formatINR(details.summary.driver_bata_total)}</strong></div>
                  {Number(details.summary.min_day_adjustment) > 0 && (
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Min Billing Day Adjustment</span><strong className="tabular">₹{formatINR(details.summary.min_day_adjustment)}</strong></div>
                  )}
                  {Number(details.summary.additional_charges_total) > 0 && (
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Package Additional Charges</span><strong className="tabular">₹{formatINR(details.summary.additional_charges_total)}</strong></div>
                  )}
                  {Number(details.summary.night_charge) > 0 && (
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Night Charges</span><strong className="tabular">₹{formatINR(details.summary.night_charge)}</strong></div>
                  )}
                  {Number(details.summary.discount_amount) > 0 && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: '#047857' }}><span>Discount</span><strong className="tabular">−₹{formatINR(details.summary.discount_amount)}</strong></div>
                  )}
                </div>
              )}
            </>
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
