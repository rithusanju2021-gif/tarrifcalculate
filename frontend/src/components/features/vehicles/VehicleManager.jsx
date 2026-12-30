import React, { useState, useMemo } from 'react';
import {
  Plus,
  Edit2,
  Trash2,
  ToggleLeft,
  ToggleRight,
  Car,
  Search,
  RotateCcw,
  Check,
  X,
  Download,
  Loader2,
  SlidersHorizontal,
} from 'lucide-react';
import apiClient from '../../../services/apiClient';
import { useVehicleStore, EMPTY_VEHICLE_TARIFF } from '../../../store/useVehicleStore';
import ConfirmModal from '../../common/ConfirmModal';

function toNullableNum(raw) {
  if (raw === '' || raw === null || raw === undefined) return null;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function fmtOpt(val) {
  return val === null || val === undefined || val === '' ? 'Not set' : `₹${Number(val).toLocaleString('en-IN')}`;
}

/**
 * Vehicle Names & Optional Vehicle-Specific Tariff Profiles.
 * NO seating capacity displayed. Zero invented rates — leave blank to stay unconfigured
 * (triggers a clear warning in calculator) or click "Load Backend Defaults" explicitly.
 */
export default function VehicleManager() {
  const {
    vehicles,
    addVehicle,
    updateVehicle,
    toggleVehicleActive,
    deleteVehicle,
    mergeBackendCatalogDefaults,
    resetPredefinedVehicles,
  } = useVehicleStore();

  const [searchQuery, setSearchQuery] = useState('');
  const [newName, setNewName] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [editName, setEditName] = useState('');
  const [editTariff, setEditTariff] = useState({ ...EMPTY_VEHICLE_TARIFF });
  const [isLoadingDefaults, setIsLoadingDefaults] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [pendingDelete, setPendingDelete] = useState(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const flash = (msg) => {
    setNotice(msg);
    setTimeout(() => setNotice(''), 3500);
  };

  const filteredVehicles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return vehicles;
    return vehicles.filter((v) => v.name.toLowerCase().includes(q));
  }, [vehicles, searchQuery]);

  const handleAdd = (e) => {
    e.preventDefault();
    const clean = newName.trim();
    if (!clean) {
      setError('Enter a vehicle name.');
      return;
    }
    if (vehicles.some((v) => v.name.trim().toLowerCase() === clean.toLowerCase())) {
      setError(`"${clean}" is already in your vehicle list.`);
      return;
    }
    setError('');
    addVehicle({ name: clean });
    setNewName('');
    flash(`Added "${clean}". Click edit to configure its tariff profile.`);
  };

  const startEdit = (v) => {
    setEditingId(v.id);
    setEditName(v.name);
    setEditTariff({ ...EMPTY_VEHICLE_TARIFF, ...(v.tariff || {}) });
    setError('');
  };

  const handleSaveEdit = (id) => {
    const clean = editName.trim();
    if (!clean) {
      setError('Vehicle name cannot be empty.');
      return;
    }
    setError('');
    updateVehicle(id, {
      name: clean,
      tariff: {
        ...editTariff,
        local_tariff_method: editTariff.local_tariff_method || null,
        local_rent: toNullableNum(editTariff.local_rent),
        local_included_km: toNullableNum(editTariff.local_included_km),
        local_extra_km_rate: toNullableNum(editTariff.local_extra_km_rate),
        local_fuel_cost_per_km: toNullableNum(editTariff.local_fuel_cost_per_km),
        local_km_rate: toNullableNum(editTariff.local_km_rate),
        local_driver_bata: toNullableNum(editTariff.local_driver_bata),
        day_rent: toNullableNum(editTariff.day_rent),
        included_km: toNullableNum(editTariff.included_km),
        extra_km_rate: toNullableNum(editTariff.extra_km_rate),
        km_rate: toNullableNum(editTariff.km_rate),
        min_km_per_day: toNullableNum(editTariff.min_km_per_day),
        fuel_cost_per_km: toNullableNum(editTariff.fuel_cost_per_km),
        driver_bata: toNullableNum(editTariff.driver_bata),
        one_day_driver_bata: toNullableNum(editTariff.one_day_driver_bata),
        multi_day_driver_bata: toNullableNum(editTariff.multi_day_driver_bata),
        min_billing_days: Math.max(1, parseInt(editTariff.min_billing_days, 10) || 1),
      },
    });
    setEditingId(null);
    setEditName('');
    flash(`Saved "${clean}" tariff configuration.`);
  };

  const handleLoadBackendDefaults = async () => {
    setIsLoadingDefaults(true);
    setError('');
    try {
      const res = await apiClient.get('/vehicles/defaults', { timeout: 8000 });
      const list = Array.isArray(res.data?.vehicles) ? res.data.vehicles : Array.isArray(res.data) ? res.data : [];
      if (list.length === 0) {
        setError('Backend returned no default vehicles.');
      } else {
        const count = mergeBackendCatalogDefaults(list);
        flash(`Loaded existing backend catalog tariff rates for ${count} vehicle(s).`);
      }
    } catch {
      setError('Backend is offline/unreachable — could not load /api/vehicles/defaults. You can enter rates manually below.');
    } finally {
      setIsLoadingDefaults(false);
    }
  };

  return (
    <div className="page-wrapper" style={{ maxWidth: '1040px' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '12px', marginBottom: '14px' }}>
        <div>
          <span className="badge badge-live" style={{ marginBottom: '4px' }}>Vehicles &amp; Tariff Profiles</span>
          <h1 style={{ fontSize: '1.35rem', fontWeight: 800 }}>Vehicle List &amp; Vehicle-Specific Rates</h1>
          <p style={{ fontSize: '0.83rem', color: 'var(--text-muted)' }}>
            Configure vehicle-specific rates once for automatic Local, One-Day &amp; Multi-Day pricing. Unconfigured rates trigger a warning instead of silently using ₹0.
          </p>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
          <button type="button" className="btn-secondary" onClick={handleLoadBackendDefaults} disabled={isLoadingDefaults}>
            {isLoadingDefaults ? <Loader2 size={14} className="spin" /> : <Download size={14} />}
            Load Backend Catalog Rates
          </button>
          <button type="button" className="btn-secondary" onClick={() => setConfirmReset(true)}>
            <RotateCcw size={14} /> Reset Names
          </button>
        </div>
      </div>

      {notice && <div className="alert-bar alert-success" role="status"><Check size={15} /> <span>{notice}</span></div>}
      {error && <div className="alert-bar alert-error" role="alert"><X size={15} /> <span>{error}</span></div>}

      {/* Add Vehicle */}
      <form onSubmit={handleAdd} className="card" style={{ marginBottom: '14px' }}>
        <label className="label-text" htmlFor="new-veh-name">Add New Vehicle</label>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
          <input
            id="new-veh-name"
            type="text"
            className="input-field"
            style={{ flex: '1 1 220px' }}
            placeholder="e.g. Toyota Glanza / Luxury Coach"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
          />
          <button type="submit" className="btn-primary">
            <Plus size={15} /> Add Vehicle
          </button>
        </div>
      </form>

      {/* Search */}
      <div style={{ position: 'relative', marginBottom: '12px' }}>
        <Search size={15} color="var(--text-muted)" style={{ position: 'absolute', left: '11px', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
        <input
          type="text"
          className="input-field"
          style={{ paddingLeft: '34px' }}
          placeholder="Search vehicles..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
        />
      </div>

      {/* Vehicle Cards */}
      {filteredVehicles.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: '32px 18px', color: 'var(--text-muted)' }}>
          <Car size={28} color="var(--accent-gold)" style={{ margin: '0 auto 8px' }} />
          No matching vehicles found.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {filteredVehicles.map((v) => {
            const isEditing = editingId === v.id;
            const t = v.tariff || {};
            const hasAnyRate = [t.day_rent, t.local_rent, t.km_rate, t.driver_bata].some((x) => x !== null && x !== undefined);
            return (
              <div
                key={v.id}
                className="card"
                style={{ padding: '14px', opacity: v.is_active ? 1 : 0.6 }}
              >
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0, flex: '1 1 200px' }}>
                    <Car size={16} color="var(--accent-gold)" style={{ flexShrink: 0 }} />
                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '6px' }}>
                        <span style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-heading)' }}>{v.name}</span>
                        {!v.is_active && <span className="badge badge-manual">Hidden</span>}
                        <span className={`badge ${hasAnyRate ? 'badge-live' : 'badge-gold'}`} style={{ fontSize: '0.62rem' }}>
                          {hasAnyRate ? 'Configured' : 'Rates Not Set'}
                        </span>
                      </div>
                      {!isEditing && (
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '3px', display: 'flex', flexWrap: 'wrap', gap: '4px 12px' }}>
                          <span>Rent: <strong>{fmtOpt(t.day_rent)}</strong></span>
                          <span>Incl. KM: <strong>{t.included_km != null ? `${t.included_km} km` : 'Not set'}</strong></span>
                          <span>Extra/KM: <strong>{fmtOpt(t.extra_km_rate)}</strong></span>
                          <span>Per-KM: <strong>{fmtOpt(t.km_rate)}</strong></span>
                          <span>Bata/Day: <strong>{fmtOpt(t.driver_bata)}</strong></span>
                        </div>
                      )}
                    </div>
                  </div>

                  {!isEditing && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexShrink: 0 }}>
                      <button type="button" className="btn-icon" title={v.is_active ? 'Hide' : 'Show'} aria-label={v.is_active ? `Hide ${v.name}` : `Show ${v.name}`} onClick={() => toggleVehicleActive(v.id)}>
                        {v.is_active ? <ToggleRight size={18} color="var(--accent-emerald)" /> : <ToggleLeft size={18} />}
                      </button>
                      <button type="button" className="btn-secondary" style={{ minHeight: '32px', padding: '4px 10px', fontSize: '0.75rem' }} aria-label={`Edit ${v.name}`} onClick={() => startEdit(v)}>
                        <Edit2 size={13} /> Edit Rates
                      </button>
                      <button type="button" className="btn-icon" style={{ color: 'var(--accent-rose)' }} title="Delete vehicle" aria-label={`Delete ${v.name}`} onClick={() => setPendingDelete(v)}>
                        <Trash2 size={14} />
                      </button>
                    </div>
                  )}
                </div>

                {isEditing && (
                  <div className="card-inset" style={{ marginTop: '12px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '10px', fontWeight: 700, fontSize: '0.84rem', color: 'var(--text-heading)' }}>
                      <SlidersHorizontal size={14} color="var(--accent-gold)" /> Configure &ldquo;{v.name}&rdquo; (blank = unconfigured warning)
                    </div>
                    <div className="grid-form-auto" style={{ marginBottom: '10px' }}>
                      <div>
                        <label className="label-text">Vehicle Name</label>
                        <input type="text" className="input-field" value={editName} onChange={(e) => setEditName(e.target.value)} />
                      </div>
                      <div>
                        <label className="label-text">Local Method</label>
                        <select className="input-field" value={editTariff.local_tariff_method || ''} onChange={(e) => setEditTariff((p) => ({ ...p, local_tariff_method: e.target.value || null }))}>
                          <option value="">Use Central Default</option>
                          <option value="legacy_fuel">Auto (≤ Threshold: Day Rent + Fuel | &gt; Threshold: Per-KM)</option>
                          <option value="day_rent_fuel">Day Rent + Fuel/KM</option>
                          <option value="km_wise">KM-Based</option>
                          <option value="day_rent">Day Rent + Incl./Extra KM</option>
                        </select>
                      </div>
                      <div>
                        <label className="label-text">Local Rent (₹)</label>
                        <input type="number" min="0" step="50" className="input-field tabular" placeholder="Uses Day Rent if blank" value={editTariff.local_rent ?? ''} onChange={(e) => setEditTariff((p) => ({ ...p, local_rent: e.target.value }))} />
                      </div>
                      <div>
                        <label className="label-text">Local Threshold KM</label>
                        <input type="number" min="0" step="10" className="input-field tabular" placeholder="Default 300" value={editTariff.local_included_km ?? ''} onChange={(e) => setEditTariff((p) => ({ ...p, local_included_km: e.target.value }))} />
                      </div>
                      <div>
                        <label className="label-text">Local Fuel/KM (₹)</label>
                        <input type="number" min="0" step="0.5" className="input-field tabular" placeholder="Uses Fuel/KM if blank" value={editTariff.local_fuel_cost_per_km ?? ''} onChange={(e) => setEditTariff((p) => ({ ...p, local_fuel_cost_per_km: e.target.value }))} />
                      </div>
                      <div>
                        <label className="label-text">Local Extra/KM (₹)</label>
                        <input type="number" min="0" step="0.5" className="input-field tabular" placeholder="Central default" value={editTariff.local_extra_km_rate ?? ''} onChange={(e) => setEditTariff((p) => ({ ...p, local_extra_km_rate: e.target.value }))} />
                      </div>
                      <div>
                        <label className="label-text">Local KM Rate (₹)</label>
                        <input type="number" min="0" step="0.5" className="input-field tabular" placeholder="Uses KM Rate if blank" value={editTariff.local_km_rate ?? ''} onChange={(e) => setEditTariff((p) => ({ ...p, local_km_rate: e.target.value }))} />
                      </div>
                      <div>
                        <label className="label-text">Local Batta / Day (₹)</label>
                        <input type="number" min="0" step="50" className="input-field tabular" placeholder="Uses Batta if blank" value={editTariff.local_driver_bata ?? ''} onChange={(e) => setEditTariff((p) => ({ ...p, local_driver_bata: e.target.value }))} />
                      </div>
                      <div>
                        <label className="label-text">Day Rent (₹)</label>
                        <input type="number" min="0" step="50" className="input-field tabular" placeholder="Default ₹1,600" value={editTariff.day_rent ?? ''} onChange={(e) => setEditTariff((p) => ({ ...p, day_rent: e.target.value }))} />
                      </div>
                      <div>
                        <label className="label-text">Included KM Threshold / Day</label>
                        <input type="number" min="0" step="10" className="input-field tabular" placeholder="Default 300" value={editTariff.included_km ?? ''} onChange={(e) => setEditTariff((p) => ({ ...p, included_km: e.target.value }))} />
                      </div>
                      <div>
                        <label className="label-text">Extra KM Rate (₹)</label>
                        <input type="number" min="0" step="0.5" className="input-field tabular" placeholder="Default ₹11" value={editTariff.extra_km_rate ?? ''} onChange={(e) => setEditTariff((p) => ({ ...p, extra_km_rate: e.target.value }))} />
                      </div>
                      <div>
                        <label className="label-text">Per-KM Rate (₹)</label>
                        <input type="number" min="0" step="0.5" className="input-field tabular" placeholder="Default ₹16" value={editTariff.km_rate ?? ''} onChange={(e) => setEditTariff((p) => ({ ...p, km_rate: e.target.value }))} />
                      </div>
                      <div>
                        <label className="label-text">Fuel Charge / KM (₹)</label>
                        <input type="number" min="0" step="0.5" className="input-field tabular" placeholder="Default ₹11" value={editTariff.fuel_cost_per_km ?? ''} onChange={(e) => setEditTariff((p) => ({ ...p, fuel_cost_per_km: e.target.value }))} />
                      </div>
                      <div>
                        <label className="label-text">Driver Batta / Day (₹)</label>
                        <input type="number" min="0" step="50" className="input-field tabular" placeholder="Default ₹200" value={editTariff.driver_bata ?? ''} onChange={(e) => setEditTariff((p) => ({ ...p, driver_bata: e.target.value }))} />
                      </div>
                      <div>
                        <label className="label-text">1-Day Batta (₹)</label>
                        <input type="number" min="0" step="50" className="input-field tabular" placeholder="Uses Batta if blank" value={editTariff.one_day_driver_bata ?? ''} onChange={(e) => setEditTariff((p) => ({ ...p, one_day_driver_bata: e.target.value }))} />
                      </div>
                      <div>
                        <label className="label-text">Multi-Day Batta (₹)</label>
                        <input type="number" min="0" step="50" className="input-field tabular" placeholder="Uses Batta if blank" value={editTariff.multi_day_driver_bata ?? ''} onChange={(e) => setEditTariff((p) => ({ ...p, multi_day_driver_bata: e.target.value }))} />
                      </div>
                      <div>
                        <label className="label-text">Min Billing Days</label>
                        <input type="number" min="1" step="1" className="input-field tabular" value={editTariff.min_billing_days ?? 1} onChange={(e) => setEditTariff((p) => ({ ...p, min_billing_days: e.target.value }))} />
                      </div>
                      <div>
                        <label className="label-text">One-Day Method</label>
                        <select className="input-field" value={editTariff.one_day_tariff_method || 'legacy_fuel'} onChange={(e) => setEditTariff((p) => ({ ...p, one_day_tariff_method: e.target.value }))}>
                          <option value="legacy_fuel">Auto (≤ Threshold: Day Rent + Fuel | &gt; Threshold: Per-KM)</option>
                          <option value="day_rent_fuel">Day Rent + Fuel/KM</option>
                          <option value="km_wise">Per-KM Basis</option>
                          <option value="day_rent">Day Rent + Incl./Extra KM</option>
                        </select>
                      </div>
                      <div>
                        <label className="label-text">Multi-Day Method</label>
                        <select className="input-field" value={editTariff.multi_day_tariff_method || 'legacy_fuel'} onChange={(e) => setEditTariff((p) => ({ ...p, multi_day_tariff_method: e.target.value }))}>
                          <option value="legacy_fuel">Auto (≤ Threshold: Day Rent + Fuel | &gt; Threshold: Per-KM)</option>
                          <option value="day_rent_fuel">Day Rent + Fuel/KM</option>
                          <option value="km_wise">Per-KM Basis</option>
                          <option value="day_rent">Day Rent + Incl./Extra KM</option>
                        </select>
                      </div>
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                      <button type="button" className="btn-primary" style={{ minHeight: '36px', fontSize: '0.8rem' }} onClick={() => handleSaveEdit(v.id)}>
                        <Check size={14} /> Save Vehicle
                      </button>
                      <button type="button" className="btn-secondary" style={{ minHeight: '36px', fontSize: '0.8rem' }} onClick={() => setEditingId(null)}>
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <ConfirmModal
        open={Boolean(pendingDelete)}
        title="Delete Vehicle"
        message={`Remove "${pendingDelete?.name}" from your vehicle list?`}
        confirmLabel="Delete"
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => { if (pendingDelete) deleteVehicle(pendingDelete.id); setPendingDelete(null); }}
      />

      <ConfirmModal
        open={confirmReset}
        title="Restore Predefined Vehicle Names"
        message="Reset the list back to the 11 standard vehicle names? Saved vehicle-specific tariff rates will be cleared back to unconfigured."
        confirmLabel="Restore Names"
        onCancel={() => setConfirmReset(false)}
        onConfirm={() => { resetPredefinedVehicles(); setConfirmReset(false); flash('Restored predefined vehicle names.'); }}
      />
    </div>
  );
}
