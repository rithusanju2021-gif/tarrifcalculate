import React from 'react';
import { Settings, RotateCcw } from 'lucide-react';

function parseNonNeg(raw, fallback = 0) {
  if (raw === '') return fallback;
  const n = parseFloat(raw);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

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
  const method = config.tariff_method || 'day_rent';
  const incKm = Number(config.included_km) || 0;
  const isLegacyAuto1 = Number(actualKm) <= incKm;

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

      <div style={{ marginBottom: '12px' }}>
        <div className="label-text">Calculation Method</div>
        <div className="method-grid">
          {[
            { id: 'day_rent', label: 'Day-Rent', sub: 'Rent + Extra' },
            { id: 'per_km', label: 'Per-KM', sub: 'Min × Rate' },
            { id: 'legacy_fuel', label: 'RTT Fuel', sub: 'Legacy M1/2' },
          ].map((opt) => {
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
                }}
              >
                <div style={{ fontSize: '0.79rem', fontWeight: 700, color: active ? 'var(--text-gold)' : 'var(--text-heading)' }}>
                  {opt.label}
                </div>
                <div style={{ fontSize: '0.67rem', color: 'var(--text-muted)' }}>{opt.sub}</div>
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid-form-auto">
        {method === 'day_rent' && (
          <>
            <div>
              <label className="label-text">Base Day Rent (₹)</label>
              <input type="number" min="0" step="50" className="input-field tabular" value={config.day_rent ?? ''} onChange={(e) => onChangeConfig({ day_rent: parseNonNeg(e.target.value, 0) })} />
            </div>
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

        {method === 'per_km' && (
          <>
            <div>
              <label className="label-text">Per-KM Rate (₹)</label>
              <input type="number" min="0" step="0.5" className="input-field tabular" value={config.km_rate ?? ''} onChange={(e) => onChangeConfig({ km_rate: parseNonNeg(e.target.value, 0) })} />
            </div>
            <div>
              <label className="label-text">Min KM / Day</label>
              <input type="number" min="0" step="10" className="input-field tabular" value={config.min_km_per_day ?? ''} onChange={(e) => onChangeConfig({ min_km_per_day: parseNonNeg(e.target.value, 0) })} />
            </div>
          </>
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
