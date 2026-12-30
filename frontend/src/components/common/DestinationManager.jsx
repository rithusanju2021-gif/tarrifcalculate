import React, { useState, useMemo } from 'react';
import { MapPin, Plus, Edit2, Trash2, Check, X, Search } from 'lucide-react';
import {
  useDestinationStore,
  groupDestinationsByState,
} from '../../store/useDestinationStore';
import ConfirmModal from './ConfirmModal';

const STATE_OPTIONS = [
  'Tamil Nadu',
  'Kerala',
  'Karnataka',
  'Andhra Pradesh',
  'Telangana',
  'Puducherry',
  'Custom',
];

export default function DestinationManager() {
  const customDestinations = useDestinationStore((s) => s.customDestinations);
  const getAllDestinations = useDestinationStore((s) => s.getAllDestinations);
  const addCustomDestination = useDestinationStore((s) => s.addCustomDestination);
  const updateCustomDestination = useDestinationStore((s) => s.updateCustomDestination);
  const deleteCustomDestination = useDestinationStore((s) => s.deleteCustomDestination);

  const [search, setSearch] = useState('');
  const [name, setName] = useState('');
  const [stateVal, setStateVal] = useState('Tamil Nadu');
  const [lat, setLat] = useState('');
  const [lng, setLng] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [pendingDelete, setPendingDelete] = useState(null);

  const all = useMemo(() => {
    void customDestinations;
    return getAllDestinations();
  }, [customDestinations, getAllDestinations]);

  const grouped = useMemo(() => groupDestinationsByState(all, search), [all, search]);

  const resetForm = () => {
    setName('');
    setStateVal('Tamil Nadu');
    setLat('');
    setLng('');
    setEditingId(null);
  };

  const handleSave = (e) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    const res = editingId
      ? updateCustomDestination(editingId, { name, state: stateVal, lat, lng })
      : addCustomDestination({ name, state: stateVal, lat, lng });
    if (!res.ok) {
      setErr(res.error);
      return;
    }
    setMsg(editingId ? 'Custom destination updated.' : `Added "${name.trim()}" to destinations.`);
    resetForm();
    setTimeout(() => setMsg(''), 3000);
  };

  const startEdit = (item) => {
    setEditingId(item.id);
    setName(item.name);
    setStateVal(item.state || 'Tamil Nadu');
    setLat(item.lat ?? '');
    setLng(item.lng ?? '');
    setErr('');
  };

  return (
    <div className="card" style={{ marginBottom: '16px' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: '10px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
          <MapPin size={16} color="var(--accent-gold)" />
          <h2 style={{ fontSize: '0.98rem', fontWeight: 700 }}>
            Destination Database (Tamil Nadu &amp; Kerala + Custom)
          </h2>
        </div>
        <span className="badge badge-gold">{all.length} destinations ({customDestinations.length} custom)</span>
      </div>
      <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '10px' }}>
        Predefined names have no fixed routes, distances, or tariffs. Add, edit, or remove custom destinations below.
      </p>

      {msg && <div className="alert-bar alert-success" role="status"><Check size={15} /> <span>{msg}</span></div>}
      {err && <div className="alert-bar alert-error" role="alert"><X size={15} /> <span>{err}</span></div>}

      <form onSubmit={handleSave} className="card-inset" style={{ marginBottom: '12px' }}>
        <div className="label-text" style={{ marginBottom: '6px' }}>
          {editingId ? 'Edit Custom Destination' : 'Add Custom Destination'}
        </div>
        <div className="grid-form-auto" style={{ marginBottom: '8px' }}>
          <div>
            <label className="label-text" htmlFor="cdest-name" style={{ fontWeight: 600 }}>Destination Name</label>
            <input id="cdest-name" type="text" className="input-field" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Valparai / Bekal Resort" />
          </div>
          <div>
            <label className="label-text" htmlFor="cdest-state" style={{ fontWeight: 600 }}>State / Group</label>
            <select id="cdest-state" className="input-field" value={stateVal} onChange={(e) => setStateVal(e.target.value)}>
              {STATE_OPTIONS.map((st) => (
                <option key={st} value={st}>{st}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label-text" htmlFor="cdest-lat" style={{ fontWeight: 600 }}>Latitude (optional)</label>
            <input id="cdest-lat" type="number" step="any" className="input-field tabular" value={lat} onChange={(e) => setLat(e.target.value)} placeholder="Optional" />
          </div>
          <div>
            <label className="label-text" htmlFor="cdest-lng" style={{ fontWeight: 600 }}>Longitude (optional)</label>
            <input id="cdest-lng" type="number" step="any" className="input-field tabular" value={lng} onChange={(e) => setLng(e.target.value)} placeholder="Optional" />
          </div>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
          <button type="submit" className="btn-primary" style={{ minHeight: '36px', fontSize: '0.8rem' }}>
            <Plus size={14} /> {editingId ? 'Save Changes' : 'Add Destination'}
          </button>
          {editingId && (
            <button type="button" className="btn-secondary" style={{ minHeight: '36px', fontSize: '0.8rem' }} onClick={resetForm}>
              Cancel
            </button>
          )}
        </div>
      </form>

      <div style={{ position: 'relative', marginBottom: '10px' }}>
        <Search size={14} color="var(--text-muted)" style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
        <input
          type="text"
          className="input-field"
          style={{ paddingLeft: '32px', minHeight: '38px', fontSize: '0.82rem' }}
          placeholder="Filter destinations by name or state..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <div style={{ maxHeight: '280px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '10px' }}>
        {grouped.map((g) => (
          <div key={g.state}>
            <div style={{ fontSize: '0.72rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-gold)', marginBottom: '5px' }}>
              {g.state} ({g.items.length})
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
              {g.items.map((item) => (
                <div
                  key={item.id}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    padding: '4px 9px',
                    borderRadius: '999px',
                    border: item.isCustom ? '1px solid var(--accent-purple)' : '1px solid var(--border-subtle)',
                    background: item.isCustom ? 'var(--bg-surface-elevated)' : 'var(--card-inner-bg)',
                    fontSize: '0.76rem',
                  }}
                >
                  <span>{item.name}</span>
                  {item.isCustom && (
                    <>
                      <button
                        type="button"
                        aria-label={`Edit ${item.name}`}
                        onClick={() => startEdit(item)}
                        style={{ color: 'var(--text-gold)', display: 'inline-flex', padding: '1px' }}
                      >
                        <Edit2 size={11} />
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${item.name}`}
                        onClick={() => setPendingDelete(item)}
                        style={{ color: 'var(--accent-rose)', display: 'inline-flex', padding: '1px' }}
                      >
                        <Trash2 size={11} />
                      </button>
                    </>
                  )}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      <ConfirmModal
        open={Boolean(pendingDelete)}
        title="Delete Custom Destination"
        message={`Remove "${pendingDelete?.name}" from your saved custom destinations?`}
        confirmLabel="Delete"
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete) {
            deleteCustomDestination(pendingDelete.id);
            if (editingId === pendingDelete.id) resetForm();
          }
          setPendingDelete(null);
        }}
      />
    </div>
  );
}
