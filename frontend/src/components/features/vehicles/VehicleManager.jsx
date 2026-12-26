import React, { useState, useEffect, useMemo } from 'react';
import {
  Plus,
  Edit2,
  Trash2,
  ToggleLeft,
  ToggleRight,
  Users,
  X,
  RotateCcw,
  Car,
  Search,
  Copy,
  BarChart3,
} from 'lucide-react';
import { useVehicleStore } from '../../../store/useVehicleStore';
import { calculateTripTariff } from '../../../store/pricingEngine';
import { validateVehicleForm } from '../../../utils/validators';
import { formatINR } from '../../../services/exportService';
import ConfirmModal from '../../common/ConfirmModal';

const EMPTY_FORM = {
  id: null,
  name: '',
  vehicle_type: 'Sedan',
  seating_capacity: 4,
  day_rent: 2500,
  included_km: 250,
  extra_km_rate: 14,
  km_rate: 14,
  one_way_km_rate: '',
  round_trip_km_rate: '',
  min_km_per_day: 250,
  fuel_cost_per_km: 12,
  driver_bata: 400,
  night_charge: 0,
  discount: 0,
  custom_base_fee: 0,
  min_billing_days: 1,
  one_day_tariff_method: 'day_rent',
  multi_day_tariff_method: 'per_km',
  notes: '',
};

const METHOD_LABELS = {
  day_rent: 'Day-Rent',
  per_km: 'Per-KM Min',
  per_km_flat: 'Per-KM Flat',
  fixed_daily: 'Fixed Daily',
  hybrid: 'Hybrid',
  custom: 'Custom',
  legacy_fuel: 'RTT Fuel',
};

export default function VehicleManager() {
  const {
    vehicles,
    addVehicle,
    updateVehicle,
    duplicateVehicle,
    toggleVehicleActive,
    deleteVehicle,
    resetDefaultVehicles,
  } = useVehicleStore();

  const [searchQuery, setSearchQuery] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  const [sampleKm, setSampleKm] = useState(385);
  const [sampleDays, setSampleDays] = useState(1);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formErrors, setFormErrors] = useState([]);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    if (!modalOpen && !compareOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setModalOpen(false);
        setCompareOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [modalOpen, compareOpen]);

  const filteredVehicles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return vehicles;
    return vehicles.filter(
      (v) =>
        v.name.toLowerCase().includes(q) ||
        v.vehicle_type.toLowerCase().includes(q) ||
        String(v.seating_capacity).includes(q)
    );
  }, [vehicles, searchQuery]);

  const openAdd = () => {
    setForm(EMPTY_FORM);
    setFormErrors([]);
    setModalOpen(true);
  };

  const openEdit = (v) => {
    setForm({
      id: v.id,
      name: v.name,
      vehicle_type: v.vehicle_type,
      seating_capacity: v.seating_capacity,
      day_rent: v.tariff.day_rent,
      included_km: v.tariff.included_km,
      extra_km_rate: v.tariff.extra_km_rate,
      km_rate: v.tariff.km_rate,
      one_way_km_rate: v.tariff.one_way_km_rate ?? '',
      round_trip_km_rate: v.tariff.round_trip_km_rate ?? '',
      min_km_per_day: v.tariff.min_km_per_day,
      fuel_cost_per_km: v.tariff.fuel_cost_per_km,
      driver_bata: v.tariff.driver_bata,
      night_charge: v.tariff.night_charge ?? 0,
      discount: v.tariff.discount ?? 0,
      custom_base_fee: v.tariff.custom_base_fee ?? 0,
      min_billing_days: v.tariff.min_billing_days,
      one_day_tariff_method: v.tariff.one_day_tariff_method,
      multi_day_tariff_method: v.tariff.multi_day_tariff_method,
      notes: v.tariff.notes || '',
    });
    setFormErrors([]);
    setModalOpen(true);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const errs = validateVehicleForm({
      ...form,
      seating_capacity: Number(form.seating_capacity),
      min_billing_days: Number(form.min_billing_days),
    });
    if (errs.length > 0) {
      setFormErrors(errs);
      return;
    }
    const payload = {
      name: form.name.trim(),
      vehicle_type: form.vehicle_type,
      seating_capacity: Number(form.seating_capacity),
      tariff: {
        day_rent: Number(form.day_rent),
        included_km: Number(form.included_km),
        extra_km_rate: Number(form.extra_km_rate),
        km_rate: Number(form.km_rate),
        one_way_km_rate: form.one_way_km_rate === '' ? null : Number(form.one_way_km_rate),
        round_trip_km_rate: form.round_trip_km_rate === '' ? null : Number(form.round_trip_km_rate),
        min_km_per_day: Number(form.min_km_per_day),
        fuel_cost_per_km: Number(form.fuel_cost_per_km),
        driver_bata: Number(form.driver_bata),
        night_charge: Number(form.night_charge) || 0,
        discount: Number(form.discount) || 0,
        custom_base_fee: Number(form.custom_base_fee) || 0,
        min_billing_days: Number(form.min_billing_days),
        one_day_tariff_method: form.one_day_tariff_method,
        multi_day_tariff_method: form.multi_day_tariff_method,
        notes: form.notes.trim(),
      },
    };
    if (form.id) updateVehicle(form.id, payload);
    else addVehicle(payload);
    setModalOpen(false);
  };

  return (
    <div className="page-wrapper">
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '12px', marginBottom: '14px' }}>
        <div>
          <span className="badge badge-live" style={{ marginBottom: '4px' }}>Fleet Management</span>
          <h1 style={{ fontSize: '1.35rem', fontWeight: 800 }}>Vehicles &amp; Configurable Tariffs</h1>
          <p style={{ fontSize: '0.83rem', color: 'var(--text-muted)' }}>Search, add, edit, duplicate, toggle, or compare configured vehicle rates side-by-side.</p>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '7px' }}>
          <button type="button" className="btn-secondary" onClick={() => setCompareOpen(true)}>
            <BarChart3 size={15} /> Compare Tariffs
          </button>
          <button type="button" className="btn-secondary" onClick={() => setConfirmReset(true)}>
            <RotateCcw size={14} /> Reset
          </button>
          <button type="button" className="btn-primary" onClick={openAdd}>
            <Plus size={15} /> Add Vehicle
          </button>
        </div>
      </div>

      {/* Vehicle Search Bar */}
      <div style={{ position: 'relative', maxWidth: '380px', marginBottom: '16px' }}>
        <Search size={15} color="var(--text-muted)" style={{ position: 'absolute', left: '11px', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
        <input
          type="text"
          className="input-field"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search vehicles by name, type, or seats..."
          style={{ paddingLeft: '34px' }}
          aria-label="Search vehicles"
        />
      </div>

      {filteredVehicles.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: '36px 20px' }}>
          <Car size={30} color="var(--accent-gold)" style={{ margin: '0 auto 10px' }} />
          <h3>{vehicles.length === 0 ? 'No vehicles configured' : 'No matching vehicles'}</h3>
          <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)', marginTop: '5px' }}>
            {vehicles.length === 0 ? 'Restore the starter fleet or add a custom vehicle.' : 'Try a different search keyword.'}
          </p>
        </div>
      ) : (
        <div className="grid-cards">
          {filteredVehicles.map((v) => (
            <div key={v.id} className="card" style={{ opacity: v.is_active ? 1 : 0.62, display: 'flex', flexDirection: 'column', gap: '11px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                <div>
                  <h2 style={{ fontSize: '1.01rem', fontWeight: 800 }}>{v.name}</h2>
                  <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '6px', marginTop: '2px' }}>
                    <span style={{ color: 'var(--text-gold)', fontWeight: 600 }}>{v.vehicle_type}</span>
                    <span>•</span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}><Users size={12} /> {v.seating_capacity} Seats</span>
                  </div>
                </div>
                <button type="button" onClick={() => toggleVehicleActive(v.id)} aria-label={v.is_active ? `Disable ${v.name}` : `Enable ${v.name}`} style={{ color: v.is_active ? 'var(--accent-emerald)' : 'var(--text-muted)' }}>
                  {v.is_active ? <ToggleRight size={26} /> : <ToggleLeft size={26} />}
                </button>
              </div>

              <div className="card-inset" style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '7px', fontSize: '0.79rem' }}>
                <div><div style={{ fontSize: '0.66rem', color: 'var(--text-muted)' }}>DAY RENT</div><strong className="tabular">₹{formatINR(v.tariff.day_rent)}</strong></div>
                <div><div style={{ fontSize: '0.66rem', color: 'var(--text-muted)' }}>INCLUDED KM</div><strong className="tabular" style={{ color: 'var(--text-gold)' }}>{v.tariff.included_km} km</strong></div>
                <div><div style={{ fontSize: '0.66rem', color: 'var(--text-muted)' }}>EXTRA / KM</div><strong className="tabular">₹{v.tariff.extra_km_rate}/km</strong></div>
                <div><div style={{ fontSize: '0.66rem', color: 'var(--text-muted)' }}>PER-KM (MIN {v.tariff.min_km_per_day})</div><strong className="tabular">₹{v.tariff.km_rate}/km</strong></div>
                <div><div style={{ fontSize: '0.66rem', color: 'var(--text-muted)' }}>DRIVER BATA</div><strong className="tabular">₹{formatINR(v.tariff.driver_bata)}</strong></div>
                <div><div style={{ fontSize: '0.66rem', color: 'var(--text-muted)' }}>MIN DAYS</div><strong className="tabular">{v.tariff.min_billing_days} day(s)</strong></div>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
                <span className="badge badge-live">1D: {METHOD_LABELS[v.tariff.one_day_tariff_method]}</span>
                <span className="badge badge-purple">MD: {METHOD_LABELS[v.tariff.multi_day_tariff_method]}</span>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', marginTop: 'auto', paddingTop: '8px', borderTop: '1px solid var(--border-subtle)', gap: '6px' }}>
                <div style={{ display: 'flex', gap: '6px' }}>
                  <button type="button" className="btn-secondary" style={{ minHeight: '32px', fontSize: '0.76rem', padding: '4px 10px' }} onClick={() => openEdit(v)}>
                    <Edit2 size={12} /> Edit
                  </button>
                  <button type="button" className="btn-secondary" style={{ minHeight: '32px', fontSize: '0.76rem', padding: '4px 10px' }} onClick={() => duplicateVehicle(v.id)} title={`Duplicate ${v.name}`}>
                    <Copy size={12} /> Copy
                  </button>
                </div>
                <button type="button" className="btn-icon" style={{ color: 'var(--accent-rose)' }} onClick={() => setPendingDelete(v)} aria-label={`Delete ${v.name}`}>
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Tariff Comparison Modal */}
      {compareOpen && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Tariff Comparison" onClick={() => setCompareOpen(false)}>
          <div className="modal-panel" style={{ maxWidth: '820px' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <h2 style={{ fontSize: '1.1rem', fontWeight: 800 }}>Fleet Tariff Comparison</h2>
              <button type="button" className="btn-icon" onClick={() => setCompareOpen(false)} aria-label="Close comparison"><X size={16} /></button>
            </div>
            <div className="card-inset" style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'flex-end', marginBottom: '12px' }}>
              <div style={{ flex: '1 1 120px', minWidth: 0 }}>
                <label className="label-text" htmlFor="cmp-sample-km">Sample Total KM</label>
                <input id="cmp-sample-km" type="number" min="0" step="10" className="input-field tabular" value={sampleKm} onChange={(e) => setSampleKm(Math.max(0, Number(e.target.value) || 0))} />
              </div>
              <div style={{ flex: '1 1 110px', minWidth: 0 }}>
                <label className="label-text" htmlFor="cmp-sample-days">Sample Days</label>
                <input id="cmp-sample-days" type="number" min="1" step="1" className="input-field tabular" value={sampleDays} onChange={(e) => setSampleDays(Math.max(1, parseInt(e.target.value, 10) || 1))} />
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                Computed dynamically from each vehicle&apos;s configured rates (Day-Rent vs Per-KM).
              </div>
            </div>
            <div className="desktop-only-table data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Vehicle</th>
                    <th>Seats</th>
                    <th>Day-Rent</th>
                    <th>Per-KM Min</th>
                    <th>Fixed Daily</th>
                    <th>Hybrid</th>
                  </tr>
                </thead>
                <tbody>
                  {vehicles.filter((v) => v.is_active).map((v) => {
                    const dr = calculateTripTariff({ actual_km: sampleKm, trip_days: sampleDays, tariff_method: 'day_rent', ...v.tariff });
                    const pk = calculateTripTariff({ actual_km: sampleKm, trip_days: sampleDays, tariff_method: 'per_km', ...v.tariff });
                    const fx = calculateTripTariff({ actual_km: sampleKm, trip_days: sampleDays, tariff_method: 'fixed_daily', ...v.tariff });
                    const hy = calculateTripTariff({ actual_km: sampleKm, trip_days: sampleDays, tariff_method: 'hybrid', ...v.tariff });
                    return (
                      <tr key={`cmp-${v.id}`}>
                        <td style={{ fontWeight: 700 }}>{v.name}</td>
                        <td className="tabular">{v.seating_capacity}</td>
                        <td className="tabular">₹{formatINR(dr.final_amount)}</td>
                        <td className="tabular">₹{formatINR(pk.final_amount)}</td>
                        <td className="tabular">₹{formatINR(fx.final_amount)}</td>
                        <td className="tabular">₹{formatINR(hy.final_amount)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="mobile-only-cards">
              {vehicles.filter((v) => v.is_active).map((v) => {
                const dr = calculateTripTariff({ actual_km: sampleKm, trip_days: sampleDays, tariff_method: 'day_rent', ...v.tariff });
                const pk = calculateTripTariff({ actual_km: sampleKm, trip_days: sampleDays, tariff_method: 'per_km', ...v.tariff });
                const fx = calculateTripTariff({ actual_km: sampleKm, trip_days: sampleDays, tariff_method: 'fixed_daily', ...v.tariff });
                const hy = calculateTripTariff({ actual_km: sampleKm, trip_days: sampleDays, tariff_method: 'hybrid', ...v.tariff });
                return (
                  <div key={`mcmp-${v.id}`} className="card-inset" style={{ fontSize: '0.78rem' }}>
                    <div style={{ fontWeight: 700, marginBottom: '5px' }}>{v.name} ({v.seating_capacity} Seats)</div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '6px' }}>
                      <div><div style={{ fontSize: '0.64rem', color: 'var(--text-muted)' }}>DAY-RENT</div><strong className="tabular">₹{formatINR(dr.final_amount)}</strong></div>
                      <div><div style={{ fontSize: '0.64rem', color: 'var(--text-muted)' }}>PER-KM</div><strong className="tabular">₹{formatINR(pk.final_amount)}</strong></div>
                      <div><div style={{ fontSize: '0.64rem', color: 'var(--text-muted)' }}>FIXED</div><strong className="tabular">₹{formatINR(fx.final_amount)}</strong></div>
                      <div><div style={{ fontSize: '0.64rem', color: 'var(--text-muted)' }}>HYBRID</div><strong className="tabular">₹{formatINR(hy.final_amount)}</strong></div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Vehicle Modal */}
      {modalOpen && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={() => setModalOpen(false)}>
          <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <h2 style={{ fontSize: '1.1rem', fontWeight: 800 }}>{form.id ? `Edit Vehicle: ${form.name}` : 'Add New Vehicle'}</h2>
              <button type="button" className="btn-icon" onClick={() => setModalOpen(false)} aria-label="Close modal"><X size={16} /></button>
            </div>

            {formErrors.length > 0 && (
              <div className="alert-bar alert-error" style={{ flexDirection: 'column', gap: '3px' }}>
                {formErrors.map((err, i) => <div key={i}>• {err}</div>)}
              </div>
            )}

            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '11px' }}>
              <div>
                <label className="label-text">Vehicle Name *</label>
                <input type="text" required className="input-field" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Force Urbania" />
              </div>

              <div className="grid-form-2">
                <div>
                  <label className="label-text">Category</label>
                  <select className="input-field" value={form.vehicle_type} onChange={(e) => setForm({ ...form, vehicle_type: e.target.value })}>
                    <option value="Sedan">Sedan</option>
                    <option value="SUV / MUV">SUV / MUV</option>
                    <option value="SUV">SUV</option>
                    <option value="Luxury SUV">Luxury SUV</option>
                    <option value="Van">Van</option>
                    <option value="Luxury Van">Luxury Van</option>
                    <option value="Minibus">Minibus</option>
                    <option value="Bus">Bus</option>
                  </select>
                </div>
                <div>
                  <label className="label-text">Seating Capacity</label>
                  <input type="number" min="1" max="80" className="input-field tabular" value={form.seating_capacity} onChange={(e) => setForm({ ...form, seating_capacity: e.target.value })} />
                </div>
              </div>

              <div className="grid-form-2">
                <div><label className="label-text">Base Day Rent (₹)</label><input type="number" min="0" step="50" className="input-field tabular" value={form.day_rent} onChange={(e) => setForm({ ...form, day_rent: e.target.value })} /></div>
                <div><label className="label-text">Included KM / Day</label><input type="number" min="0" step="10" className="input-field tabular" value={form.included_km} onChange={(e) => setForm({ ...form, included_km: e.target.value })} /></div>
                <div><label className="label-text">Extra KM Rate (₹)</label><input type="number" min="0" step="0.5" className="input-field tabular" value={form.extra_km_rate} onChange={(e) => setForm({ ...form, extra_km_rate: e.target.value })} /></div>
                <div><label className="label-text">Per-KM Rate (₹)</label><input type="number" min="0" step="0.5" className="input-field tabular" value={form.km_rate} onChange={(e) => setForm({ ...form, km_rate: e.target.value })} /></div>
                <div><label className="label-text">Min KM / Day (Per-KM)</label><input type="number" min="0" step="10" className="input-field tabular" value={form.min_km_per_day} onChange={(e) => setForm({ ...form, min_km_per_day: e.target.value })} /></div>
                <div><label className="label-text">Driver Bata / Day (₹)</label><input type="number" min="0" step="50" className="input-field tabular" value={form.driver_bata} onChange={(e) => setForm({ ...form, driver_bata: e.target.value })} /></div>
                <div><label className="label-text">Min Billing Days</label><input type="number" min="1" step="1" className="input-field tabular" value={form.min_billing_days} onChange={(e) => setForm({ ...form, min_billing_days: e.target.value })} /></div>
                <div><label className="label-text">Fuel / KM (Legacy RTT)</label><input type="number" min="0" step="0.5" className="input-field tabular" value={form.fuel_cost_per_km} onChange={(e) => setForm({ ...form, fuel_cost_per_km: e.target.value })} /></div>
                <div><label className="label-text">One-Way KM Rate (opt.)</label><input type="number" min="0" step="0.5" className="input-field tabular" placeholder="Default KM rate" value={form.one_way_km_rate} onChange={(e) => setForm({ ...form, one_way_km_rate: e.target.value })} /></div>
                <div><label className="label-text">Round-Trip KM Rate (opt.)</label><input type="number" min="0" step="0.5" className="input-field tabular" placeholder="Default KM rate" value={form.round_trip_km_rate} onChange={(e) => setForm({ ...form, round_trip_km_rate: e.target.value })} /></div>
                <div><label className="label-text">Default Night Charge (₹)</label><input type="number" min="0" step="50" className="input-field tabular" value={form.night_charge} onChange={(e) => setForm({ ...form, night_charge: e.target.value })} /></div>
                <div><label className="label-text">Default Discount (₹)</label><input type="number" min="0" step="50" className="input-field tabular" value={form.discount} onChange={(e) => setForm({ ...form, discount: e.target.value })} /></div>
                <div><label className="label-text">Custom Base Fee (₹)</label><input type="number" min="0" step="50" className="input-field tabular" value={form.custom_base_fee} onChange={(e) => setForm({ ...form, custom_base_fee: e.target.value })} /></div>
              </div>

              <div className="grid-form-2">
                <div>
                  <label className="label-text">Default One-Day Method</label>
                  <select className="input-field" value={form.one_day_tariff_method} onChange={(e) => setForm({ ...form, one_day_tariff_method: e.target.value })}>
                    <option value="day_rent">Day-Rent (Incl. KM + Extra)</option>
                    <option value="per_km">Per-KM (Min Billing)</option>
                    <option value="per_km_flat">Per-KM Flat (No Min)</option>
                    <option value="fixed_daily">Fixed Daily Rental</option>
                    <option value="hybrid">Hybrid Pricing</option>
                    <option value="custom">Custom Formula</option>
                    <option value="legacy_fuel">Legacy RTT Fuel/KM</option>
                  </select>
                </div>
                <div>
                  <label className="label-text">Default Multi-Day Method</label>
                  <select className="input-field" value={form.multi_day_tariff_method} onChange={(e) => setForm({ ...form, multi_day_tariff_method: e.target.value })}>
                    <option value="per_km">Per-KM (Min Billing)</option>
                    <option value="day_rent">Day-Rent (Incl. KM + Extra)</option>
                    <option value="per_km_flat">Per-KM Flat (No Min)</option>
                    <option value="fixed_daily">Fixed Daily Rental</option>
                    <option value="hybrid">Hybrid Pricing</option>
                    <option value="custom">Custom Formula</option>
                    <option value="legacy_fuel">Legacy RTT Fuel/KM</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="label-text">Notes</label>
                <input type="text" className="input-field" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Optional luggage / comfort note" />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '6px' }}>
                <button type="button" className="btn-secondary" onClick={() => setModalOpen(false)}>Cancel</button>
                <button type="submit" className="btn-primary">{form.id ? 'Save Changes' : 'Add Vehicle'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(pendingDelete)}
        title="Delete Vehicle"
        message={`Delete "${pendingDelete?.name}" from your configured fleet?`}
        confirmLabel="Delete"
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => { if (pendingDelete) deleteVehicle(pendingDelete.id); setPendingDelete(null); }}
      />

      <ConfirmModal
        open={confirmReset}
        title="Reset Fleet to Defaults"
        message="This will overwrite your current vehicle list and tariff edits with the 8 starter vehicles. Continue?"
        confirmLabel="Reset Fleet"
        onCancel={() => setConfirmReset(false)}
        onConfirm={async () => { await resetDefaultVehicles(); setConfirmReset(false); }}
      />
    </div>
  );
}
