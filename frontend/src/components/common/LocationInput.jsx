import React, { useState, useEffect, useRef } from 'react';
import { Search, MapPin, Loader2, X, Globe, Plus } from 'lucide-react';
import apiClient from '../../services/apiClient';
import { SOUTH_INDIA_DESTINATIONS, QUICK_HUB_NAMES } from '../../data/destinations';
import {
  filterLocalDestinations,
  deduplicateLocations,
  validateCustomDestination,
} from '../../utils/locationSearch';

/**
 * Policy-compliant Location Search Input (v3.0):
 * - Instant local South India catalog filtering (0 Nominatim calls while typing).
 * - Explicit "Search OSM" button / Enter triggers cached, throttled Nominatim lookup.
 * - Shows District, State & Category clearly to disambiguate similar names.
 * - Supports Custom Destination entry (with validated coordinates or manual KM mode).
 */
export default function LocationInput({
  onSelectLocation,
  placeholder = 'Search city, airport, temple or town...',
  showQuickChips = true,
  inputId,
  label,
}) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [isSearchingRemote, setIsSearchingRemote] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [showCustom, setShowCustom] = useState(false);
  const [customLat, setCustomLat] = useState('');
  const [customLng, setCustomLng] = useState('');
  const [customState, setCustomState] = useState('');
  const containerRef = useRef(null);

  useEffect(() => {
    const onOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const handleQueryChange = (val) => {
    setQuery(val);
    setFeedback('');
    const q = val.trim();
    if (!q) {
      setResults([]);
      setActiveIndex(-1);
      setIsOpen(false);
      return;
    }
    const local = filterLocalDestinations(q, 10);
    setResults(local);
    setActiveIndex(local.length > 0 ? 0 : -1);
    setIsOpen(true);
  };

  const handleExplicitRemoteSearch = async () => {
    const q = query.trim();
    if (!q) {
      setFeedback('Enter a location name before searching OpenStreetMap.');
      return;
    }
    setIsSearchingRemote(true);
    setFeedback('');
    try {
      const res = await apiClient.get('/routing/geocode', {
        params: { q, mode: 'search', limit: 10 },
        timeout: 10000,
      });
      const list = deduplicateLocations(res.data?.results || []);
      setResults(list);
      setActiveIndex(list.length > 0 ? 0 : -1);
      setIsOpen(true);
      if (list.length === 0) {
        setFeedback(`No matching Indian places found for "${q}". You can add it as a custom stop below.`);
      }
    } catch {
      const local = filterLocalDestinations(q, 10);
      setResults(local);
      setIsOpen(local.length > 0);
      setFeedback(
        local.length > 0
          ? 'External OSM search unavailable — showing South India catalog matches.'
          : 'External OSM search unavailable. Add it as a custom stop with coordinates or manual KM.'
      );
    } finally {
      setIsSearchingRemote(false);
    }
  };

  const handleSelect = (loc) => {
    onSelectLocation(loc);
    setQuery('');
    setResults([]);
    setIsOpen(false);
    setActiveIndex(-1);
    setFeedback('');
    setShowCustom(false);
  };

  const handleAddCustom = () => {
    const check = validateCustomDestination({ name: query, lat: customLat, lng: customLng });
    if (!check.ok) {
      setFeedback(check.error);
      return;
    }
    handleSelect({
      name: check.name,
      district: '',
      state: customState.trim(),
      lat: check.lat,
      lng: check.lng,
      source: 'CUSTOM',
    });
    setCustomLat('');
    setCustomLng('');
    setCustomState('');
  };

  const handleKeyDown = (e) => {
    if (e.key === 'ArrowDown' && results.length > 0) {
      e.preventDefault();
      setIsOpen(true);
      setActiveIndex((prev) => (prev + 1) % results.length);
    } else if (e.key === 'ArrowUp' && results.length > 0) {
      e.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? results.length - 1 : prev - 1));
    } else if (e.key === 'Escape') {
      setIsOpen(false);
      setShowCustom(false);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (isOpen && activeIndex >= 0 && results[activeIndex]) {
        handleSelect(results[activeIndex]);
      } else {
        handleExplicitRemoteSearch();
      }
    }
  };

  const quickHubs = QUICK_HUB_NAMES.map((name) =>
    SOUTH_INDIA_DESTINATIONS.find((d) => d.name === name)
  ).filter(Boolean);

  return (
    <div ref={containerRef} style={{ position: 'relative', width: '100%' }}>
      {label && (
        <label className="label-text" htmlFor={inputId}>
          {label}
        </label>
      )}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
        <div style={{ position: 'relative', flex: '1 1 180px', minWidth: 0 }}>
          <Search
            size={15}
            color="var(--text-muted)"
            style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }}
          />
          <input
            id={inputId}
            type="text"
            role="combobox"
            aria-expanded={isOpen && results.length > 0}
            aria-controls={inputId ? `${inputId}-listbox` : undefined}
            aria-activedescendant={isOpen && activeIndex >= 0 && inputId ? `${inputId}-opt-${activeIndex}` : undefined}
            aria-autocomplete="list"
            className="input-field"
            value={query}
            onChange={(e) => handleQueryChange(e.target.value)}
            onKeyDown={handleKeyDown}
            onFocus={() => {
              if (results.length > 0) setIsOpen(true);
            }}
            placeholder={placeholder}
            style={{ paddingLeft: '32px', paddingRight: query ? '30px' : '10px' }}
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setResults([]);
                setIsOpen(false);
                setFeedback('');
              }}
              aria-label="Clear search"
              style={{
                position: 'absolute',
                right: '7px',
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--text-muted)',
                padding: '3px',
              }}
            >
              <X size={14} />
            </button>
          )}
          {isOpen && results.length > 0 && (
            <ul
              id={inputId ? `${inputId}-listbox` : undefined}
              role="listbox"
              style={{
                position: 'absolute',
                top: 'calc(100% + 4px)',
                left: 0,
                right: 0,
                width: '100%',
                minWidth: 0,
                maxWidth: 'calc(100vw - 24px)',
                listStyle: 'none',
                background: 'var(--bg-surface)',
                border: '1px solid var(--border-medium)',
                borderRadius: 'var(--radius-md)',
                boxShadow: 'var(--shadow-lg)',
                zIndex: 70,
                maxHeight: '270px',
                overflowY: 'auto',
              }}
            >
              {results.map((item, idx) => {
                const active = idx === activeIndex;
                return (
                  <li
                    key={`${item.name}-${item.lat}-${idx}`}
                    id={inputId ? `${inputId}-opt-${idx}` : undefined}
                    role="option"
                    aria-selected={active}
                  >
                    <button
                      type="button"
                      onClick={() => handleSelect(item)}
                      style={{
                        width: '100%',
                        padding: '9px 11px',
                        display: 'flex',
                        alignItems: 'flex-start',
                        gap: '8px',
                        textAlign: 'left',
                        borderBottom: idx < results.length - 1 ? '1px solid var(--border-subtle)' : 'none',
                        background: active ? 'var(--bg-surface-elevated)' : 'transparent',
                      }}
                    >
                      <MapPin size={14} color="var(--accent-gold)" style={{ marginTop: '3px', flexShrink: 0 }} />
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--text-heading)' }}>
                          {item.name}
                        </div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', wordBreak: 'break-word' }}>
                          {item.district ? `${item.district} Dist., ` : ''}{item.state}
                          {item.category ? ` • ${item.category}` : ''}
                        </div>
                      </div>
                      <span className={`badge ${item.source === 'NOMINATIM' ? 'badge-manual' : 'badge-gold'}`} style={{ fontSize: '0.6rem' }}>
                        {item.source === 'NOMINATIM' ? 'OSM' : 'Catalog'}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <button
          type="button"
          className="btn-secondary"
          onClick={handleExplicitRemoteSearch}
          disabled={isSearchingRemote}
          title="Search OpenStreetMap via backend (policy-compliant explicit lookup)"
          style={{ padding: '7px 11px', fontSize: '0.78rem', whiteSpace: 'nowrap' }}
        >
          {isSearchingRemote ? <Loader2 size={14} className="spin" /> : <Globe size={14} />}
          <span>Search OSM</span>
        </button>
        <button
          type="button"
          className="btn-secondary"
          onClick={() => setShowCustom((v) => !v)}
          title="Add a custom destination (with optional coordinates)"
          style={{ padding: '7px 10px', fontSize: '0.78rem', whiteSpace: 'nowrap' }}
        >
          <Plus size={14} />
          <span>Custom</span>
        </button>
      </div>

      {showCustom && (
        <div className="card-inset" style={{ marginTop: '8px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
            Add <strong>{query.trim() || 'a custom stop'}</strong>. Leave Lat/Lng blank to enter road distance manually.
          </div>
          <div className="grid-form-auto">
            <input type="text" className="input-field" placeholder="State (optional)" value={customState} onChange={(e) => setCustomState(e.target.value)} />
            <input type="number" step="any" className="input-field" placeholder="Lat (-90..90)" value={customLat} onChange={(e) => setCustomLat(e.target.value)} />
            <input type="number" step="any" className="input-field" placeholder="Lng (-180..180)" value={customLng} onChange={(e) => setCustomLng(e.target.value)} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '6px' }}>
            <button type="button" className="btn-secondary" style={{ fontSize: '0.76rem', padding: '5px 10px' }} onClick={() => setShowCustom(false)}>Cancel</button>
            <button type="button" className="btn-primary" style={{ fontSize: '0.76rem', padding: '5px 12px' }} onClick={handleAddCustom}>Add Custom Stop</button>
          </div>
        </div>
      )}

      {feedback && (
        <div style={{ fontSize: '0.75rem', color: 'var(--text-gold)', marginTop: '5px' }}>
          {feedback}
        </div>
      )}

      {showQuickChips && (
        <div className="h-scroll-strip" style={{ padding: '8px 0 2px' }}>
          <span style={{ fontSize: '0.69rem', color: 'var(--text-muted)', whiteSpace: 'nowrap', fontWeight: 600, flexShrink: 0 }}>Quick add:</span>
          {quickHubs.map((hub) => (
            <button
              key={hub.name}
              type="button"
              onClick={() => handleSelect(hub)}
              style={{
                fontSize: '0.72rem',
                padding: '4px 9px',
                borderRadius: 'var(--radius-full)',
                background: 'var(--bg-surface-elevated)',
                color: 'var(--text-secondary)',
                border: '1px solid var(--border-subtle)',
                whiteSpace: 'nowrap',
                flexShrink: 0,
              }}
            >
              + {hub.name.split(' (')[0]}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
