import React, { useState } from 'react';
import { Settings, RotateCcw, BarChart3, ChevronDown, ChevronUp, CopyCheck } from 'lucide-react';
import { parseNonNeg } from '../../utils/validators';
import {
  calculateTripTariff,
  formatIndianCurrency,
  normalizeToTwoMethods,
} from '../../store/pricingEngine';

const TWO_METHOD_OPTIONS = [
  { id: 'km_wise', label: 'KM-Wise', sub: 'Total KM × Rate/KM' },
  { id: 'day_rent_fuel', label: 'Day-Rent', sub: 'Days × Rent + Fuel/KM' },
];

export default function TariffPanel({
  config,
  onChangeConfig,
  onChangeMethod,
  onChangeTripDays = null,
  onChangeDriverBataMode = null,
  onChangeManualBataTotal = null,
  onResetDefaults,
  onApplyToAllDays = null,
  vehicleName = 'Selected Vehicle',
  actualKm = 0,
  additionalCharges = null,
  onChangeAdditionalCharges = null,
  expensesTitle = 'Additional Charges & Expenses (₹)',
  showTripDays = false,
  title = 'Tariff Configuration',
}) {
  const [showCompare, setShowCompare] = useState(false);
  const method = normalizeToTwoMethods(config.tariff_method);
  const bataMode = config.driver_bata_mode === 'total' ? 'total' : 'daily';
  const effectiveDays = Math.max(1, parseInt(config.trip_days, 10) || 1);

  const kmWisePreview = showCompare
    ? calculateTripTariff({
        ...config,
        actual_km: actualKm,
        trip_days: effectiveDays,
        tariff_method: 'km_wise',
        additional_charges: additionalCharges,
        vehicle_name: vehicleName,
      })
    : null;

  const dayRentPreview = showCompare
    ? calculateTripTariff({
        ...config,
        actual_km: actualKm,
        trip_days: effectiveDays,
        tariff_method: 'day_rent_fuel',
        additional_charges: additionalCharges,
        vehicle_name: vehicleName,
      })
    : null;

  const comparisons = showCompare
    ? [
        { id: 'km_wise', label: 'KM-Wise', calc: kmWisePreview },
        { id: 'day_rent_fuel', label: 'Day-Rent', calc: dayRentPreview },
      ]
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
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '10px' }}>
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
        <div className="label-text">Calculation Method</div>
        <div className="grid-form-2">
          {TWO_METHOD_OPTIONS.map((opt) => {
            const active = method === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeMethod(opt.id)}
                aria-pressed={active}
                style={{
                  padding: '10px 8px',
                  borderRadius: 'var(--radius-md)',
                  border: active ? '1.5px solid var(--accent-gold)' : '1px solid var(--border-medium)',
                  background: active ? 'var(--accent-gold-subtle)' : 'var(--bg-surface-elevated)',
                  textAlign: 'center',
                  minHeight: '48px',
                }}
              >
                <div style={{ fontSize: '0.84rem', fontWeight: 800, color: active ? 'var(--text-gold)' : 'var(--text-heading)' }}>
                  {opt.label}
                </div>
                <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>{opt.sub}</div>
              </button>
            );
          })}
        </div>
      </div>

      {onApplyToAllDays && (
        <button
          type="button"
          className="btn-secondary"
          style={{ width: '100%', marginBottom: '12px', fontSize: '0.78rem', minHeight: '36px' }}
          onClick={onApplyToAllDays}
        >
          <CopyCheck size={14} color="var(--accent-gold)" />
          <span>Apply This Method &amp; Rates to All Days</span>
        </button>
      )}

      {showCompare && (
        <div className="card-inset" style={{ marginBottom: '12px' }}>
          <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '6px' }}>
            Compare KM-Wise vs Day-Rent ({Number(actualKm || 0).toFixed(2)} km, {effectiveDays} day(s))
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
            {comparisons.map((row) => {
              const isCurrent = row.id === method;
              return (
                <div
                  key={`cmp-m-${row.id}`}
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
                    <strong>{row.label}</strong>
                    <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                      {row.id === 'km_wise'
                        ? `KM Charges ${formatIndianCurrency(row.calc.base_rental)}`
                        : `Rent ${formatIndianCurrency(row.calc.base_rental)} • Fuel ${formatIndianCurrency(row.calc.fuel_charge)}`}
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <strong className="tabular" style={{ color: 'var(--text-heading)' }}>
                      {formatIndianCurrency(row.calc.final_amount)}
                    </strong>
                    <button
                      type="button"
                      className={isCurrent ? 'btn-primary' : 'btn-secondary'}
                      style={{ minHeight: '28px', padding: '2px 8px', fontSize: '0.7rem' }}
                      onClick={() => onChangeMethod(row.id)}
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
        {showTripDays && onChangeTripDays && (
          <div>
            <label className="label-text" htmlFor="tp-trip-days">Number of Days</label>
            <input
              id="tp-trip-days"
              type="number"
              min="1"
              step="1"
              className="input-field tabular"
              value={effectiveDays}
              onChange={(e) => onChangeTripDays(Math.max(1, parseInt(e.target.value, 10) || 1))}
            />
          </div>
        )}

        {method === 'km_wise' ? (
          <div>
            <label className="label-text">Rate per KM (₹)</label>
            <input
              type="number"
              min="0"
              step="0.5"
              className="input-field tabular"
              value={config.km_rate ?? ''}
              onChange={(e) => onChangeConfig({ km_rate: parseNonNeg(e.target.value, 0) })}
            />
          </div>
        ) : (
          <>
            <div>
              <label className="label-text">Daily Vehicle Rent (₹)</label>
              <input
                type="number"
                min="0"
                step="50"
                className="input-field tabular"
                value={config.day_rent ?? ''}
                onChange={(e) => onChangeConfig({ day_rent: parseNonNeg(e.target.value, 0) })}
              />
            </div>
            <div>
              <label className="label-text">Fuel Charge / KM (₹)</label>
              <input
                type="number"
                min="0"
                step="0.5"
                className="input-field tabular"
                value={config.fuel_cost_per_km ?? ''}
                onChange={(e) => onChangeConfig({ fuel_cost_per_km: parseNonNeg(e.target.value, 0) })}
              />
            </div>
          </>
        )}

        <div>
          <label className="label-text">Night Charge (₹)</label>
          <input
            type="number"
            min="0"
            step="50"
            className="input-field tabular"
            value={config.night_charge ?? 0}
            onChange={(e) => onChangeConfig({ night_charge: parseNonNeg(e.target.value, 0) })}
          />
        </div>

        <div>
          <label className="label-text">Discount (₹)</label>
          <input
            type="number"
            min="0"
            step="50"
            className="input-field tabular"
            value={config.discount ?? 0}
            onChange={(e) => onChangeConfig({ discount: parseNonNeg(e.target.value, 0) })}
          />
        </div>
      </div>

      {/* Mutually exclusive Driver Batta mode */}
      <div className="card-inset" style={{ marginTop: '12px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '6px', marginBottom: '7px' }}>
          <span className="label-text" style={{ marginBottom: 0 }}>Driver Batta Mode</span>
          <div style={{ display: 'inline-flex', gap: '4px' }}>
            <button
              type="button"
              className={bataMode === 'daily' ? 'btn-primary' : 'btn-secondary'}
              style={{ minHeight: '28px', padding: '2px 9px', fontSize: '0.72rem' }}
              aria-pressed={bataMode === 'daily'}
              onClick={() => onChangeDriverBataMode?.('daily')}
            >
              Per Day
            </button>
            <button
              type="button"
              className={bataMode === 'total' ? 'btn-primary' : 'btn-secondary'}
              style={{ minHeight: '28px', padding: '2px 9px', fontSize: '0.72rem' }}
              aria-pressed={bataMode === 'total'}
              onClick={() => onChangeDriverBataMode?.('total')}
            >
              Manual Total
            </button>
          </div>
        </div>
        {bataMode === 'daily' ? (
          <div>
            <label className="label-text" style={{ fontWeight: 600 }}>Driver Batta per Day (₹)</label>
            <input
              type="number"
              min="0"
              step="50"
              className="input-field tabular"
              value={config.driver_bata ?? ''}
              onChange={(e) => onChangeConfig({ driver_bata: parseNonNeg(e.target.value, 0) })}
            />
            <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', marginTop: '3px' }}>
              Calculated as {effectiveDays} day(s) × ₹{Number(config.driver_bata || 0).toFixed(2)} = {formatIndianCurrency(effectiveDays * (Number(config.driver_bata) || 0))} (Manual Total ignored).
            </div>
          </div>
        ) : (
          <div>
            <label className="label-text" style={{ fontWeight: 600 }}>Manual Total Driver Batta (₹)</label>
            <input
              type="number"
              min="0"
              step="50"
              className="input-field tabular"
              value={config.manual_driver_bata_total ?? 0}
              onChange={(e) => onChangeManualBataTotal?.(parseNonNeg(e.target.value, 0))}
            />
            <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', marginTop: '3px' }}>
              Exact flat driver batta applied once (Per-Day rate ignored — never double-counted).
            </div>
          </div>
        )}
      </div>

      {additionalCharges && onChangeAdditionalCharges && (
        <div style={{ marginTop: '12px', paddingTop: '11px', borderTop: '1px solid var(--border-subtle)' }}>
          <div className="label-text" style={{ marginBottom: '7px' }}>{expensesTitle}</div>
          <div className="grid-form-auto">
            <div>
              <label className="label-text" style={{ fontWeight: 600 }}>Additional Charges</label>
              <input
                type="number"
                min="0"
                step="10"
                className="input-field tabular"
                value={additionalCharges.additional ?? 0}
                onChange={(e) => onChangeAdditionalCharges({ additional: parseNonNeg(e.target.value, 0) })}
              />
            </div>
            <div>
              <label className="label-text" style={{ fontWeight: 600 }}>Toll</label>
              <input
                type="number"
                min="0"
                step="10"
                className="input-field tabular"
                value={additionalCharges.toll ?? 0}
                onChange={(e) => onChangeAdditionalCharges({ toll: parseNonNeg(e.target.value, 0) })}
              />
            </div>
            <div>
              <label className="label-text" style={{ fontWeight: 600 }}>Parking</label>
              <input
                type="number"
                min="0"
                step="10"
                className="input-field tabular"
                value={additionalCharges.parking ?? 0}
                onChange={(e) => onChangeAdditionalCharges({ parking: parseNonNeg(e.target.value, 0) })}
              />
            </div>
            <div>
              <label className="label-text" style={{ fontWeight: 600 }}>Other Expenses</label>
              <input
                type="number"
                min="0"
                step="10"
                className="input-field tabular"
                value={additionalCharges.other ?? 0}
                onChange={(e) => onChangeAdditionalCharges({ other: parseNonNeg(e.target.value, 0) })}
              />
            </div>
            <div>
              <label className="label-text" style={{ fontWeight: 600 }}>Other Label</label>
              <input
                type="text"
                className="input-field"
                value={additionalCharges.other_label ?? 'Other Expenses'}
                onChange={(e) => onChangeAdditionalCharges({ other_label: e.target.value })}
                placeholder="e.g. Hill Entry"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
