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
} from 'lucide-react';
import { useVehicleStore } from '../../../store/useVehicleStore';
import ConfirmModal from '../../common/ConfirmModal';

/**
 * Vehicle Names Manager — stores VEHICLE NAMES ONLY.
 * Zero seating capacity, zero rates, zero included KM, zero driver batta, zero fuel rates.
 */
export default function VehicleManager() {
  const {
    vehicles,
    addVehicle,
    updateVehicle,
    toggleVehicleActive,
    deleteVehicle,
    resetPredefinedVehicles,
  } = useVehicleStore();

  const [searchQuery, setSearchQuery] = useState('');
  const [newName, setNewName] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [editName, setEditName] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [pendingDelete, setPendingDelete] = useState(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const flash = (msg) => {
    setNotice(msg);
    setTimeout(() => setNotice(''), 3000);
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
    flash(`Added "${clean}".`);
  };

  const handleSaveEdit = (id) => {
    const clean = editName.trim();
    if (!clean) {
      setError('Vehicle name cannot be empty.');
      return;
    }
    setError('');
    updateVehicle(id, { name: clean });
    setEditingId(null);
    setEditName('');
    flash('Vehicle name updated.');
  };

  return (
    <div className="page-wrapper" style={{ maxWidth: '920px' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '12px', marginBottom: '14px' }}>
        <div>
          <span className="badge badge-live" style={{ marginBottom: '4px' }}>Vehicle List</span>
          <h1 style={{ fontSize: '1.35rem', fontWeight: 800 }}>Predefined &amp; Custom Vehicle Names</h1>
          <p style={{ fontSize: '0.83rem', color: 'var(--text-muted)' }}>
            Names only — seating capacity and fixed tariff rates are intentionally excluded. Enter applicable rates manually for every calculation.
          </p>
        </div>
        <button type="button" className="btn-secondary" onClick={() => setConfirmReset(true)}>
          <RotateCcw size={14} /> Restore Default Names
        </button>
      </div>

      {notice && <div className="alert-bar alert-success" role="status"><Check size={15} /> <span>{notice}</span></div>}
      {error && <div className="alert-bar alert-error" role="alert"><X size={15} /> <span>{error}</span></div>}

      {/* Add Vehicle Form */}
      <form onSubmit={handleAdd} className="card" style={{ marginBottom: '14px' }}>
        <label className="label-text" htmlFor="new-veh-name">Add New Vehicle Name</label>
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
          placeholder="Search vehicle names..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
        />
      </div>

      {/* Vehicle Name Cards */}
      {filteredVehicles.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: '32px 18px', color: 'var(--text-muted)' }}>
          <Car size={28} color="var(--accent-gold)" style={{ margin: '0 auto 8px' }} />
          No matching vehicle names found.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {filteredVehicles.map((v) => {
            const isEditing = editingId === v.id;
            return (
              <div
                key={v.id}
                className="card"
                style={{
                  padding: '12px 14px',
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '10px',
                  opacity: v.is_active ? 1 : 0.6,
                }}
              >
                {isEditing ? (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', flex: '1 1 220px', alignItems: 'center' }}>
                    <input
                      type="text"
                      className="input-field"
                      style={{ flex: '1 1 160px', minHeight: '36px' }}
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      autoFocus
                    />
                    <button type="button" className="btn-primary" style={{ minHeight: '36px', fontSize: '0.78rem' }} onClick={() => handleSaveEdit(v.id)}>
                      <Check size={13} /> Save
                    </button>
                    <button type="button" className="btn-secondary" style={{ minHeight: '36px', fontSize: '0.78rem' }} onClick={() => { setEditingId(null); setEditName(''); }}>
                      Cancel
                    </button>
                  </div>
                ) : (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0, flex: '1 1 180px' }}>
                    <Car size={16} color="var(--accent-gold)" style={{ flexShrink: 0 }} />
                    <span style={{ fontWeight: 700, fontSize: '0.94rem', color: 'var(--text-heading)', wordBreak: 'break-word' }}>
                      {v.name}
                    </span>
                    {!v.is_active && <span className="badge badge-manual">Hidden</span>}
                  </div>
                )}

                {!isEditing && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexShrink: 0 }}>
                    <button
                      type="button"
                      className="btn-icon"
                      title={v.is_active ? 'Hide from dropdowns' : 'Show in dropdowns'}
                      aria-label={v.is_active ? `Hide ${v.name}` : `Show ${v.name}`}
                      onClick={() => toggleVehicleActive(v.id)}
                    >
                      {v.is_active ? <ToggleRight size={18} color="var(--accent-emerald)" /> : <ToggleLeft size={18} />}
                    </button>
                    <button
                      type="button"
                      className="btn-icon"
                      title="Edit name"
                      aria-label={`Edit ${v.name}`}
                      onClick={() => { setEditingId(v.id); setEditName(v.name); }}
                    >
                      <Edit2 size={14} />
                    </button>
                    <button
                      type="button"
                      className="btn-icon"
                      style={{ color: 'var(--accent-rose)' }}
                      title="Delete vehicle"
                      aria-label={`Delete ${v.name}`}
                      onClick={() => setPendingDelete(v)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <ConfirmModal
        open={Boolean(pendingDelete)}
        title="Delete Vehicle Name"
        message={`Remove "${pendingDelete?.name}" from your vehicle list?`}
        confirmLabel="Delete"
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => { if (pendingDelete) deleteVehicle(pendingDelete.id); setPendingDelete(null); }}
      />

      <ConfirmModal
        open={confirmReset}
        title="Restore Predefined Vehicle Names"
        message="Reset the list back to the 11 standard vehicle names (Swift Dzire through Other / Custom Vehicle)?"
        confirmLabel="Restore Defaults"
        onCancel={() => setConfirmReset(false)}
        onConfirm={() => { resetPredefinedVehicles(); setConfirmReset(false); flash('Restored predefined vehicle names.'); }}
      />
    </div>
  );
}
