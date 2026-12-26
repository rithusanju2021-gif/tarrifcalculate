import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Car, ChevronDown, X, Search } from 'lucide-react';
import { useVehicleStore } from '../../store/useVehicleStore';

/**
 * Reusable searchable vehicle name dropdown across Local Sightseeing,
 * One-Day Trip & Multi-Day Tour.
 *
 * Strictly displays VEHICLE NAMES ONLY — NO seating capacity, NO rates,
 * NO included KM, NO driver batta, and NO fuel rates.
 */
export default function VehicleSelect({
  value = '',
  onChange,
  inputId,
  label = 'Vehicle Name (Search or Type)',
  placeholder = 'Select or search vehicle...',
}) {
  const vehicles = useVehicleStore((s) => s.vehicles);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(-1);
  const wrapRef = useRef(null);

  useEffect(() => {
    const onOutside = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const activeList = useMemo(() => vehicles.filter((v) => v.is_active), [vehicles]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return activeList;
    return activeList.filter((v) => v.name.toLowerCase().includes(q));
  }, [activeList, query]);

  const choose = (name) => {
    if (name === 'Other / Custom Vehicle') {
      onChange?.('');
    } else {
      onChange?.(name);
    }
    setQuery('');
    setOpen(false);
    setActiveIdx(-1);
  };

  return (
    <div ref={wrapRef} style={{ position: 'relative', width: '100%' }}>
      {label && (
        <label className="label-text" htmlFor={inputId}>
          {label}
        </label>
      )}
      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 }}>
        <Car size={16} color="var(--accent-gold)" style={{ flexShrink: 0 }} />
        <div style={{ position: 'relative', flex: 1, minWidth: 0 }}>
          <input
            id={inputId}
            type="text"
            role="combobox"
            aria-expanded={open}
            aria-autocomplete="list"
            className="input-field"
            value={open ? query : value}
            onFocus={() => {
              setQuery('');
              setOpen(true);
              setActiveIdx(0);
            }}
            onClick={() => {
              if (!open) {
                setQuery('');
                setOpen(true);
                setActiveIdx(0);
              }
            }}
            onChange={(e) => {
              const v = e.target.value;
              setQuery(v);
              onChange?.(v);
              setOpen(true);
              setActiveIdx(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown' && filtered.length > 0) {
                e.preventDefault();
                setOpen(true);
                setActiveIdx((prev) => (prev + 1) % filtered.length);
              } else if (e.key === 'ArrowUp' && filtered.length > 0) {
                e.preventDefault();
                setActiveIdx((prev) => (prev <= 0 ? filtered.length - 1 : prev - 1));
              } else if (e.key === 'Enter' && open && activeIdx >= 0 && filtered[activeIdx]) {
                e.preventDefault();
                choose(filtered[activeIdx].name);
              } else if (e.key === 'Escape') {
                setOpen(false);
              }
            }}
            placeholder={value || placeholder}
            style={{ fontWeight: 600, paddingRight: value ? '50px' : '30px' }}
          />
          {value && !open && (
            <button
              type="button"
              aria-label="Clear vehicle selection"
              onClick={() => {
                onChange?.('');
                setQuery('');
              }}
              style={{
                position: 'absolute',
                right: '26px',
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--text-muted)',
                padding: '3px',
              }}
            >
              <X size={13} />
            </button>
          )}
          <button
            type="button"
            aria-label="Toggle vehicle dropdown"
            onClick={() => {
              setOpen((v) => !v);
              setQuery('');
            }}
            style={{
              position: 'absolute',
              right: '7px',
              top: '50%',
              transform: 'translateY(-50%)',
              color: 'var(--text-muted)',
              padding: '3px',
            }}
          >
            <ChevronDown size={15} />
          </button>

          {open && (
            <ul
              role="listbox"
              style={{
                position: 'absolute',
                top: 'calc(100% + 4px)',
                left: 0,
                right: 0,
                listStyle: 'none',
                background: 'var(--bg-surface)',
                border: '1px solid var(--border-medium)',
                borderRadius: 'var(--radius-md)',
                boxShadow: 'var(--shadow-lg)',
                zIndex: 75,
                maxHeight: '240px',
                overflowY: 'auto',
              }}
            >
              {filtered.length === 0 ? (
                <li style={{ padding: '10px 12px', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  <Search size={13} style={{ display: 'inline', marginRight: '5px' }} />
                  Using custom name: <strong>{query}</strong>
                </li>
              ) : (
                filtered.map((v, idx) => (
                  <li key={v.id} role="option" aria-selected={idx === activeIdx || v.name === value}>
                    <button
                      type="button"
                      onClick={() => choose(v.name)}
                      style={{
                        width: '100%',
                        padding: '9px 12px',
                        textAlign: 'left',
                        fontSize: '0.85rem',
                        fontWeight: v.name === value ? 700 : 500,
                        color: v.name === value ? 'var(--text-gold)' : 'var(--text-heading)',
                        background:
                          idx === activeIdx
                            ? 'var(--accent-gold-subtle)'
                            : v.name === value
                              ? 'var(--bg-surface-elevated)'
                              : 'transparent',
                        borderBottom: idx < filtered.length - 1 ? '1px solid var(--border-subtle)' : 'none',
                      }}
                    >
                      {v.name}
                    </button>
                  </li>
                ))
              )}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
