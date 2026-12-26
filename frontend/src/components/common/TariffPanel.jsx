import React, { useState } from 'react';
import { Settings, RotateCcw, BarChart3, ChevronDown, ChevronUp } from 'lucide-react';
import { parseNonNeg } from '../../utils/validators';
import { compareTariffMethods, formatIndianCurrency } from '../../store/pricingEngine';

const METHOD_OPTIONS = [
  { id: 'day_rent', label: 'Day-Rent', sub: 'Incl + Extra' },
  { id: 'per_km', label: 'Per-KM Min', sub: 'Min × Rate' },
  { id: 'per_km_flat', label: 'Per-KM Flat', sub: 'Actual × Rate' },
  { id: 'fixed_daily', label: 'Fixed Daily', sub: 'No Extra KM' },
  { id: 'hybrid', label: 'Hybrid', sub: 'Full Mix' },
  { id: 'custom', label: 'Custom', sub: 'Base+KM' },
  { id: 'legacy_fuel', label: 'RTT Fuel', sub: 'Legacy M1/2' },
];

export default function TariffPanel({
  config,
  onChangeConfig,
  onChangeMethod,
  onChangeLegacySubMethod,
  onResetDefaults,
  vehicleName = 'Selected Vehicle',
  actualKm = 0,
  additionalCharges = null,
  onChangeAdditionalCharges = null,
  showMinDays = true,
  title = 'Tariff Configuration',
}) {
  const [showCompare, setShowCompare] = useState(false);
  const method = config.tariff_method || 'day_rent';
  const incKm = Number(config.included_km) || 0;
  const isLegacyAuto1 = Number(actualKm) <= incKm;

  const comparisons = showCompare
    ? compareTariffMethods({
        actual_km: actualKm,
        trip_days: 1,
        ...config,
        additional_charges: additionalCharges,
        vehicle_name: vehicleName,
      })
    : [];

  return (
    <div className="card no-print">
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
          marginBottom: '12px',
          paddingBottom: '10px',
          borderBottom: '1px solid var(--border-subtle)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
          <Settings size={16} color="var(--accent-gold)" />
          <h3 style={{ fontSize: '0.94rem', fontWeight: 700 }}>{title}</h3>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <button
            type="button"
            onClick={() => setShowCompare((v) => !v)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              fontSize: '0.73rem',
              fontWeight: 700,
              color: 'var(--text-gold)',
            }}
          >
            <BarChart3 size={12} />
            <span>Compare</span>
            {showCompare ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
          </button>
          {onResetDefaults && (
            <button
              type="button"
              onClick={onResetDefaults}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                fontSize: '0.73rem',
                fontWeight: 600,
                color: 'var(--text-muted)',
              }}
              title={`Reset overrides to ${vehicleName} defaults`}
            >
              <RotateCcw size={12} />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      <div style={{ marginBottom: '12px' }}>
        <div className="label-text">Calculation Method (Methods A–H)</div>
        <div className="method-grid">
          {METHOD_OPTIONS.map((opt) => {
            const active = method === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeMethod(opt.id)}
                aria-pressed={active}
                style={{
                  padding: '8px 6px',
                  borderRadius: 'var(--radius-md)',
                  border: active ? '1.5px solid var(--accent-gold)' : '1px solid var(--border-medium)',
                  background: active ? 'var(--accent-gold-subtle)' : 'var(--bg-surface-elevated)',
                  textAlign: 'center',
                  minHeight: '44px',
                }}
              >
                <div style={{ fontSize: '0.76rem', fontWeight: 700, color: active ? 'var(--text-gold)' : 'var(--text-heading)' }}>
                  {opt.label}
                </div>
                <div style={{ fontSize: '0.64rem', color: 'var(--text-muted)' }}>{opt.sub}</div>
              </button>
            );
          })}
        </div>
      </div>

      {showCompare && (
        <div className="card-inset" style={{ marginBottom: '12px' }}>
          <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '6px' }}>
            Method Comparison ({Number(actualKm || 0).toFixed(2)} km — click Use to apply; never auto-changes)
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
            {comparisons.map((row) => {
              const isCurrent = row.tariff_method === method;
              return (
                <div
                  key={`cmp-m-${row.tariff_method}`}
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '6px',
                    padding: '6px 8px',
                    borderRadius: 'var(--radius-sm)',
                    background: isCurrent ? 'var(--accent-gold-subtle)' : 'var(--bg-surface)',
                    border: '1px solid var(--border-subtle)',
                    fontSize: '0.76rem',
                  }}
                >
                  <div style={{ minWidth: 0, flex: '1 1 130px' }}>
                    <strong>{METHOD_OPTIONS.find((m) => m.id === row.tariff_method)?.label || row.tariff_method}</strong>
                    <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                      Base {formatIndianCurrency(row.base_rental)} • Extra {formatIndianCurrency(row.extra_km_charge)}
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <strong className="tabular" style={{ color: 'var(--text-heading)' }}>
                      {formatIndianCurrency(row.final_amount)}
                    </strong>
                    <button
                      type="button"
                      className={isCurrent ? 'btn-primary' : 'btn-secondary'}
                      style={{ minHeight: '28px', padding: '2px 8px', fontSize: '0.7rem' }}
                      onClick={() => onChangeMethod(row.tariff_method)}
                    >
                      {isCurrent ? 'Active' : 'Use'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="grid-form-auto">
        {(method === 'day_rent' || method === 'hybrid' || method === 'fixed_daily' || method === 'custom') && (
          <div>
            <label className="label-text">Base Day Rent (₹)</label>
            <input type="number" min="0" step="50" className="input-field tabular" value={config.day_rent ?? ''} onChange={(e) => onChangeConfig({ day_rent: parseNonNeg(e.target.value, 0) })} />
          </div>
        )}

        {(method === 'day_rent' || method === 'hybrid' || method === 'custom') && (
          <>
            <div>
              <label className="label-text">Included KM / Day</label>
              <input type="number" min="0" step="10" className="input-field tabular" value={config.included_km ?? ''} onChange={(e) => onChangeConfig({ included_km: parseNonNeg(e.target.value, 0) })} />
            </div>
            <div>
              <label className="label-text">Extra KM Rate (₹)</label>
              <input type="number" min="0" step="0.5" className="input-field tabular" value={config.extra_km_rate ?? ''} onChange={(e) => onChangeConfig({ extra_km_rate: parseNonNeg(e.target.value, 0) })} />
            </div>
          </>
        )}

        {(method === 'per_km' || method === 'per_km_flat' || method === 'custom') && (
          <div>
            <label className="label-text">Per-KM Rate (₹)</label>
            <input type="number" min="0" step="0.5" className="input-field tabular" value={config.km_rate ?? ''} onChange={(e) => onChangeConfig({ km_rate: parseNonNeg(e.target.value, 0) })} />
          </div>
        )}

        {method === 'per_km' && (
          <div>
            <label className="label-text">Min KM / Day</label>
            <input type="number" min="0" step="10" className="input-field tabular" value={config.min_km_per_day ?? ''} onChange={(e) => onChangeConfig({ min_km_per_day: parseNonNeg(e.target.value, 0) })} />
          </div>
        )}

        {method === 'custom' && (
          <div>
            <label className="label-text">Custom Base Fee (₹)</label>
            <input type="number" min="0" step="50" className="input-field tabular" value={config.custom_base_fee ?? 0} onChange={(e) => onChangeConfig({ custom_base_fee: parseNonNeg(e.target.value, 0) })} />
          </div>
        )}

        {method === 'legacy_fuel' && (
          <>
            <div>
              <label className="label-text">Day Rent (₹)</label>
              <input type="number" min="0" step="50" className="input-field tabular" value={config.day_rent ?? ''} onChange={(e) => onChangeConfig({ day_rent: parseNonNeg(e.target.value, 0) })} />
            </div>
            <div>
              <label className="label-text">Fuel / KM (₹)</label>
              <input type="number" min="0" step="0.5" className="input-field tabular" value={config.fuel_cost_per_km ?? ''} onChange={(e) => onChangeConfig({ fuel_cost_per_km: parseNonNeg(e.target.value, 0) })} />
            </div>
            <div>
              <label className="label-text">Included Limit (KM)</label>
              <input type="number" min="0" step="10" className="input-field tabular" value={config.included_km ?? ''} onChange={(e) => onChangeConfig({ included_km: parseNonNeg(e.target.value, 0) })} />
            </div>
            <div>
              <label className="label-text">Full KM Rate (M2)</label>
              <input type="number" min="0" step="0.5" className="input-field tabular" value={config.km_rate ?? ''} onChange={(e) => onChangeConfig({ km_rate: parseNonNeg(e.target.value, 0) })} />
            </div>
          </>
        )}

        <div>
          <label className="label-text">Driver Bata / Day (₹)</label>
          <input type="number" min="0" step="50" className="input-field tabular" value={config.driver_bata ?? ''} onChange={(e) => onChangeConfig({ driver_bata: parseNonNeg(e.target.value, 0) })} />
        </div>

        <div>
          <label className="label-text">Night Charge (₹)</label>
          <input type="number" min="0" step="50" className="input-field tabular" value={config.night_charge ?? 0} onChange={(e) => onChangeConfig({ night_charge: parseNonNeg(e.target.value, 0) })} />
        </div>

        <div>
          <label className="label-text">Discount (₹)</label>
          <input type="number" min="0" step="50" className="input-field tabular" value={config.discount ?? 0} onChange={(e) => onChangeConfig({ discount: parseNonNeg(e.target.value, 0) })} />
        </div>

        {showMinDays && (
          <div>
            <label className="label-text">Min Billing Days</label>
            <input type="number" min="1" step="1" className="input-field tabular" value={config.min_billing_days ?? 1} onChange={(e) => onChangeConfig({ min_billing_days: Math.max(1, parseInt(e.target.value, 10) || 1) })} />
          </div>
        )}
      </div>

      {method === 'legacy_fuel' && onChangeLegacySubMethod && (
        <div className="card-inset" style={{ marginTop: '11px' }}>
          <div style={{ fontSize: '0.73rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '6px' }}>
            Legacy RTT Sub-Method
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
            {[
              { val: null, label: `Auto (${isLegacyAuto1 ? 'M1' : 'M2'})` },
              { val: 1, label: 'Force M1 (Rent+Fuel)' },
              { val: 2, label: 'Force M2 (Full KM)' },
            ].map((opt) => (
              <button
                key={String(opt.val)}
                type="button"
                className={config.legacy_sub_method === opt.val ? 'btn-primary' : 'btn-secondary'}
                style={{ fontSize: '0.74rem', minHeight: '32px', padding: '4px 9px' }}
                onClick={() => onChangeLegacySubMethod(opt.val)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {additionalCharges && onChangeAdditionalCharges && (
        <div style={{ marginTop: '12px', paddingTop: '11px', borderTop: '1px solid var(--border-subtle)' }}>
          <div className="label-text" style={{ marginBottom: '7px' }}>Additional Charges (Optional, ₹)</div>
          <div className="grid-form-auto">
            <div>
              <label className="label-text" style={{ fontWeight: 600 }}>Toll</label>
              <input type="number" min="0" step="10" className="input-field tabular" value={additionalCharges.toll} onChange={(e) => onChangeAdditionalCharges({ toll: parseNonNeg(e.target.value, 0) })} />
            </div>
            <div>
              <label className="label-text" style={{ fontWeight: 600 }}>Parking</label>
              <input type="number" min="0" step="10" className="input-field tabular" value={additionalCharges.parking} onChange={(e) => onChangeAdditionalCharges({ parking: parseNonNeg(e.target.value, 0) })} />
            </div>
            <div>
              <label className="label-text" style={{ fontWeight: 600 }}>State Permit</label>
              <input type="number" min="0" step="50" className="input-field tabular" value={additionalCharges.permit} onChange={(e) => onChangeAdditionalCharges({ permit: parseNonNeg(e.target.value, 0) })} />
            </div>
            <div>
              <label className="label-text" style={{ fontWeight: 600 }}>Other</label>
              <input type="number" min="0" step="10" className="input-field tabular" value={additionalCharges.other} onChange={(e) => onChangeAdditionalCharges({ other: parseNonNeg(e.target.value, 0) })} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
