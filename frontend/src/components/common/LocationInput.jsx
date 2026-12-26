import React, { useState, useEffect, useRef } from 'react';
import { Search, MapPin, Loader2, X, Globe, Plus } from 'lucide-react';
import apiClient from '../../services/apiClient';
import {
  deduplicateLocations,
  validateCustomDestination,
} from '../../utils/locationSearch';

/**
 * 100% user-driven Location Input:
 * - Zero predefined locations, hardcoded cities, or quick-add sample chips.
 * - Manual typing + "Add" works immediately for ANY location worldwide.
 * - Clicking "Search OSM" runs an explicit cached, throttled GLOBAL Nominatim lookup.
 * - Optional "Coords" drawer allows pasting exact latitude/longitude; leaving coords blank enables manual KM entry.
 */
export default function LocationInput({
  onSelectLocation,
  placeholder = 'Type any city, town, village, landmark or address...',
  initialQuery = '',
  submitLabel = 'Add',
  inputId,
  label,
}) {
  const [query, setQuery] = useState(initialQuery);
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
    if (!val.trim()) {
      setResults([]);
      setActiveIndex(-1);
      setIsOpen(false);
    }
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
      const list = deduplicateLocations(
        (res.data?.results || []).filter((item) => item?.source === 'NOMINATIM' || res.data?.nominatim_called)
      );
      setResults(list);
      setActiveIndex(list.length > 0 ? 0 : -1);
      setIsOpen(list.length > 0);
      if (list.length === 0) {
        setFeedback(`No online matches for "${q}". Click "${submitLabel}" to add it manually and enter KM.`);
      }
    } catch {
      setResults([]);
      setIsOpen(false);
      setFeedback(`Online lookup unavailable — click "${submitLabel}" to add this location manually and enter distance.`);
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
    setCustomLat('');
    setCustomLng('');
    setCustomState('');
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
      country: '',
      place_id: '',
      lat: check.lat,
      lng: check.lng,
      source: 'CUSTOM',
    });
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
      } else if (query.trim()) {
        handleAddCustom();
      }
    }
  };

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
                    key={`${item.place_id || item.name}-${item.lat}-${item.lng}-${idx}`}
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
                          {[item.district ? `${item.district} Dist.` : '', item.state, item.country, item.category].filter(Boolean).join(' • ')}
                        </div>
                      </div>
                      <span className="badge badge-manual" style={{ fontSize: '0.6rem' }}>
                        OSM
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
          className="btn-primary"
          onClick={handleAddCustom}
          disabled={!query.trim()}
          title="Add typed location directly"
          style={{ padding: '7px 12px', fontSize: '0.78rem', whiteSpace: 'nowrap' }}
        >
          <Plus size={14} />
          <span>{submitLabel}</span>
        </button>
        <button
          type="button"
          className="btn-secondary"
          onClick={handleExplicitRemoteSearch}
          disabled={isSearchingRemote}
          title="Search OpenStreetMap globally for coordinates (optional)"
          style={{ padding: '7px 11px', fontSize: '0.78rem', whiteSpace: 'nowrap' }}
        >
          {isSearchingRemote ? <Loader2 size={14} className="spin" /> : <Globe size={14} />}
          <span>Search OSM</span>
        </button>
        <button
          type="button"
          className="btn-secondary"
          onClick={() => setShowCustom((v) => !v)}
          title="Optionally enter exact coordinates or region"
          style={{ padding: '7px 10px', fontSize: '0.78rem', whiteSpace: 'nowrap' }}
        >
          <span>{showCustom ? 'Hide Coords' : 'Coords'}</span>
        </button>
      </div>

      {showCustom && (
        <div className="card-inset" style={{ marginTop: '8px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
            Optional details for <strong>{query.trim() || 'this location'}</strong>. Leave Lat/Lng blank to enter road distance manually.
          </div>
          <div className="grid-form-auto">
            <input type="text" className="input-field" placeholder="State / Country (optional)" value={customState} onChange={(e) => setCustomState(e.target.value)} />
            <input type="number" step="any" className="input-field" placeholder="Lat (-90..90)" value={customLat} onChange={(e) => setCustomLat(e.target.value)} />
            <input type="number" step="any" className="input-field" placeholder="Lng (-180..180)" value={customLng} onChange={(e) => setCustomLng(e.target.value)} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '6px' }}>
            <button type="button" className="btn-secondary" style={{ fontSize: '0.76rem', padding: '5px 10px' }} onClick={() => setShowCustom(false)}>Close</button>
            <button type="button" className="btn-primary" style={{ fontSize: '0.76rem', padding: '5px 12px' }} onClick={handleAddCustom}>{submitLabel} Location</button>
          </div>
        </div>
      )}

      {feedback && (
        <div style={{ fontSize: '0.75rem', color: 'var(--text-gold)', marginTop: '5px' }}>
          {feedback}
        </div>
      )}
    </div>
  );
}
