import React, { useState } from 'react';
import { Settings, RotateCcw, BarChart3, ChevronDown, ChevronUp, CopyCheck, Plus, Trash2 } from 'lucide-react';
import { parseNonNeg } from '../../utils/validators';
import {
  calculateTripTariff,
  formatIndianCurrency,
  normalizeToTwoMethods,
} from '../../store/pricingEngine';

const TWO_METHOD_OPTIONS = [
  { id: 'km_wise', label: 'Kilometer-Based', sub: 'Total KM × Rate/KM' },
  { id: 'day_rent', label: 'Day-Rent-Based', sub: 'Rent + Extra KM' },
];

export default function TariffPanel({
  config,
  onChangeConfig,
  onChangeMethod,
  onChangeTripDays = null,
  onChangeBataDays = null,
  onChangeIncludedKmScope = null,
  onChangeDriverBataMode = null,
  onChangeManualBataTotal = null,
  onResetDefaults,
  onApplyToAllDays = null,
  vehicleName = '',
  actualKm = 0,
  additionalCharges = null,
  onChangeAdditionalCharges = null,
  onAddCustomExpense = null,
  onUpdateCustomExpense = null,
  onRemoveCustomExpense = null,
  expensesTitle = 'Additional Charges & Expenses (₹)',
  showTripDays = true,
  daysLabel = 'Number of Rental Days',
  title = 'Tariff Configuration',
}) {
  const [showCompare, setShowCompare] = useState(false);
  const [newExpLabel, setNewExpLabel] = useState('');
  const [newExpAmount, setNewExpAmount] = useState('');

  const method = normalizeToTwoMethods(config.tariff_method);
  const bataMode = config.driver_bata_mode === 'total' ? 'total' : 'daily';
  const incScope = config.included_km_scope === 'per_trip' ? 'per_trip' : 'per_day';
  const effectiveDays = Math.max(1, parseInt(config.trip_days, 10) || 1);
  const effectiveBataDays =
    config.bata_days !== undefined && config.bata_days !== null
      ? Math.max(0, parseInt(config.bata_days, 10) || 0)
      : effectiveDays;

  const kmPreview = showCompare
    ? calculateTripTariff({
        ...config,
        actual_km: actualKm,
        trip_days: effectiveDays,
        bata_days: effectiveBataDays,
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
        bata_days: effectiveBataDays,
        included_km_scope: incScope,
        tariff_method: 'day_rent',
        additional_charges: additionalCharges,
        vehicle_name: vehicleName,
      })
    : null;

  const comparisons = showCompare
    ? [
        { id: 'km_wise', label: 'Kilometer-Based', calc: kmPreview },
        { id: 'day_rent', label: 'Day-Rent-Based', calc: dayRentPreview },
      ]
    : [];

  const customExpenses = Array.isArray(additionalCharges?.custom_expenses)
    ? additionalCharges.custom_expenses
    : [];

  const handleAddExpenseRow = () => {
    if (!onAddCustomExpense) return;
    const lbl = newExpLabel.trim() || 'Additional Expense';
    const amt = parseNonNeg(newExpAmount, 0);
    onAddCustomExpense(lbl, amt);
    setNewExpLabel('');
    setNewExpAmount('');
  };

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
              title="Reset tariff inputs"
            >
              <RotateCcw size={12} />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {/* Method Selector (Exactly Two Methods) */}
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
            Side-by-Side Comparison ({Number(actualKm || 0).toFixed(2)} km, {effectiveDays} day(s))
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
                        ? `Distance ${formatIndianCurrency(row.calc.base_rental)}`
                        : `Rent ${formatIndianCurrency(row.calc.base_rental)} • Extra KM ${formatIndianCurrency(row.calc.extra_km_charge)}`}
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

      {/* Primary Method Inputs */}
      <div className="grid-form-auto">
        {method === 'km_wise' ? (
          <div>
            <label className="label-text">Rate per KM (₹)</label>
            <input
              type="number"
              min="0"
              step="0.5"
              className="input-field tabular"
              value={config.km_rate ?? 0}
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
                value={config.day_rent ?? 0}
                onChange={(e) => onChangeConfig({ day_rent: parseNonNeg(e.target.value, 0) })}
              />
            </div>
            {showTripDays && onChangeTripDays && (
              <div>
                <label className="label-text">{daysLabel}</label>
                <input
                  type="number"
                  min="1"
                  step="1"
                  className="input-field tabular"
                  value={effectiveDays}
                  onChange={(e) => onChangeTripDays(Math.max(1, parseInt(e.target.value, 10) || 1))}
                />
              </div>
            )}
            <div>
              <label className="label-text">
                Included KM ({incScope === 'per_trip' ? 'Entire Trip' : 'Per Day'})
              </label>
              <input
                type="number"
                min="0"
                step="10"
                className="input-field tabular"
                value={config.included_km ?? 0}
                onChange={(e) => onChangeConfig({ included_km: parseNonNeg(e.target.value, 0) })}
              />
            </div>
            <div>
              <label className="label-text">Extra KM / Fuel Rate (₹)</label>
              <input
                type="number"
                min="0"
                step="0.5"
                className="input-field tabular"
                value={config.extra_km_rate ?? 0}
                onChange={(e) => onChangeConfig({ extra_km_rate: parseNonNeg(e.target.value, 0) })}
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

      {/* Included KM Scope Toggle (Day-Rent only) */}
      {method === 'day_rent' && onChangeIncludedKmScope && (
        <div className="card-inset" style={{ marginTop: '11px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
          <span className="label-text" style={{ marginBottom: 0 }}>Included KM Applies To</span>
          <div style={{ display: 'inline-flex', gap: '5px' }}>
            <button
              type="button"
              className={incScope === 'per_day' ? 'btn-primary' : 'btn-secondary'}
              style={{ minHeight: '28px', padding: '2px 10px', fontSize: '0.72rem' }}
              aria-pressed={incScope === 'per_day'}
              onClick={() => onChangeIncludedKmScope('per_day')}
            >
              Per Day (× {effectiveDays})
            </button>
            <button
              type="button"
              className={incScope === 'per_trip' ? 'btn-primary' : 'btn-secondary'}
              style={{ minHeight: '28px', padding: '2px 10px', fontSize: '0.72rem' }}
              aria-pressed={incScope === 'per_trip'}
              onClick={() => onChangeIncludedKmScope('per_trip')}
            >
              Entire Trip
            </button>
          </div>
        </div>
      )}

      {/* Driver Batta Section */}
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
              Per Day × Days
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
          <>
            <div className="grid-form-2">
              <div>
                <label className="label-text" style={{ fontWeight: 600 }}>Bata per Day (₹)</label>
                <input
                  type="number"
                  min="0"
                  step="50"
                  className="input-field tabular"
                  value={config.driver_bata ?? 0}
                  onChange={(e) => onChangeConfig({ driver_bata: parseNonNeg(e.target.value, 0) })}
                />
              </div>
              <div>
                <label className="label-text" style={{ fontWeight: 600 }}>Bata Days (0 = none)</label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  className="input-field tabular"
                  value={effectiveBataDays}
                  onChange={(e) => onChangeBataDays?.(e.target.value)}
                />
              </div>
            </div>
            <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', marginTop: '4px' }}>
              Calculated: {effectiveBataDays} day(s) × {formatIndianCurrency(config.driver_bata ?? 0)} ={' '}
              <strong>{formatIndianCurrency(effectiveBataDays * (Number(config.driver_bata) || 0))}</strong> (Manual Total ignored).
            </div>
          </>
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
              Applied once — per-day bata rate and bata days are ignored (never double-counted).
            </div>
          </div>
        )}
      </div>

      {/* Standard + Dynamic User-Defined Expenses */}
      {additionalCharges && onChangeAdditionalCharges && (
        <div style={{ marginTop: '12px', paddingTop: '11px', borderTop: '1px solid var(--border-subtle)' }}>
          <div className="label-text" style={{ marginBottom: '7px' }}>{expensesTitle}</div>
          <div className="grid-form-auto">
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
                placeholder="e.g. Permit / Entry Fee"
              />
            </div>
          </div>

          {onAddCustomExpense && (
            <div style={{ marginTop: '10px', paddingTop: '9px', borderTop: '1px dashed var(--border-subtle)' }}>
              <div className="label-text" style={{ marginBottom: '6px' }}>Custom User-Defined Expenses</div>
              {customExpenses.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '8px' }}>
                  {customExpenses.map((ex) => (
                    <div key={ex.id} style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center' }}>
                      <input
                        type="text"
                        className="input-field"
                        style={{ flex: '1 1 130px', minHeight: '34px', fontSize: '0.8rem' }}
                        value={ex.label}
                        placeholder="Expense name"
                        onChange={(e) => onUpdateCustomExpense?.(ex.id, { label: e.target.value })}
                      />
                      <input
                        type="number"
                        min="0"
                        step="10"
                        className="input-field tabular"
                        style={{ width: '100px', minHeight: '34px', fontSize: '0.8rem' }}
                        value={ex.amount}
                        onChange={(e) => onUpdateCustomExpense?.(ex.id, { amount: parseNonNeg(e.target.value, 0) })}
                      />
                      <button
                        type="button"
                        className="btn-icon"
                        style={{ color: 'var(--accent-rose)', width: '34px', height: '34px' }}
                        aria-label={`Remove expense ${ex.label || 'item'}`}
                        onClick={() => onRemoveCustomExpense?.(ex.id)}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center' }}>
                <input
                  type="text"
                  className="input-field"
                  style={{ flex: '1 1 130px', minHeight: '36px', fontSize: '0.8rem' }}
                  placeholder="Expense name (e.g. State Permit)"
                  value={newExpLabel}
                  onChange={(e) => setNewExpLabel(e.target.value)}
                />
                <input
                  type="number"
                  min="0"
                  step="10"
                  className="input-field tabular"
                  style={{ width: '100px', minHeight: '36px', fontSize: '0.8rem' }}
                  placeholder="₹ Amount"
                  value={newExpAmount}
                  onChange={(e) => setNewExpAmount(e.target.value)}
                />
                <button
                  type="button"
                  className="btn-secondary"
                  style={{ minHeight: '36px', fontSize: '0.76rem', padding: '4px 10px' }}
                  onClick={handleAddExpenseRow}
                >
                  <Plus size={13} /> Add Expense
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
