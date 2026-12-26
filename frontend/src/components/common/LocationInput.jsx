import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Search, MapPin, Loader2, X, Globe, Plus } from 'lucide-react';
import apiClient from '../../services/apiClient';
import {
  deduplicateLocations,
  validateCustomDestination,
} from '../../utils/locationSearch';
import {
  useDestinationStore,
  groupDestinationsByState,
} from '../../store/useDestinationStore';

/**
 * Searchable Location Input backed by:
 * - Predefined Tamil Nadu, Kerala & Tirupati (interstate) destination database (grouped by state)
 * - User-managed custom destinations (persisted in localStorage)
 * - Manual typing + "Add" for any custom location worldwide (no fixed route restrictions)
 * - Explicit "Search OSM" button for live global Nominatim lookup
 *
 * Destination names carry NO predefined distances or tariffs.
 */
export default function LocationInput({
  onSelectLocation,
  placeholder = 'Search TN / Kerala or type any location...',
  initialQuery = '',
  submitLabel = 'Add',
  inputId,
  label,
  allowClear = true,
}) {
  const customDestinations = useDestinationStore((s) => s.customDestinations);
  const getAllDestinations = useDestinationStore((s) => s.getAllDestinations);

  const [query, setQuery] = useState(initialQuery);
  const [remoteResults, setRemoteResults] = useState([]);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [isSearchingRemote, setIsSearchingRemote] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [showCustom, setShowCustom] = useState(false);
  const [customLat, setCustomLat] = useState('');
  const [customLng, setCustomLng] = useState('');
  const [customState, setCustomState] = useState('Tamil Nadu');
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

  const allLocal = useMemo(() => {
    void customDestinations;
    return getAllDestinations();
  }, [customDestinations, getAllDestinations]);

  const groupedLocal = useMemo(
    () => groupDestinationsByState(allLocal, query),
    [allLocal, query]
  );

  // Flat ordered list matching rendered options for keyboard navigation
  const flatOptions = useMemo(() => {
    const localFlat = groupedLocal.flatMap((g) => g.items);
    if (remoteResults.length > 0) {
      return [...remoteResults, ...localFlat];
    }
    return localFlat;
  }, [groupedLocal, remoteResults]);

  const handleQueryChange = (val) => {
    setQuery(val);
    setRemoteResults([]);
    setFeedback('');
    setIsOpen(true);
    setActiveIndex(0);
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
      setRemoteResults(list);
      setActiveIndex(list.length > 0 ? 0 : -1);
      setIsOpen(true);
      if (list.length === 0) {
        setFeedback(`No online matches for "${q}". Click "${submitLabel}" to add it manually and enter KM.`);
      }
    } catch {
      setRemoteResults([]);
      setFeedback(`Online lookup unavailable — click "${submitLabel}" to add this location manually and enter distance.`);
    } finally {
      setIsSearchingRemote(false);
    }
  };

  const handleSelect = (loc) => {
    onSelectLocation(loc);
    setQuery('');
    setRemoteResults([]);
    setIsOpen(false);
    setActiveIndex(-1);
    setFeedback('');
    setShowCustom(false);
    setCustomLat('');
    setCustomLng('');
  };

  const handleAddCustom = () => {
    const check = validateCustomDestination({ name: query, lat: customLat, lng: customLng });
    if (!check.ok) {
      setFeedback(check.error);
      return;
    }
    // If typed name exactly matches a predefined/custom destination and no custom coords override, reuse its coords
    const exactMatch =
      check.lat === null
        ? allLocal.find((d) => d.name.trim().toLowerCase() === check.name.toLowerCase())
        : null;
    if (exactMatch) {
      handleSelect(exactMatch);
      return;
    }
    handleSelect({
      name: check.name,
      district: '',
      state: customState.trim() || 'Custom',
      country: '',
      place_id: '',
      lat: check.lat,
      lng: check.lng,
      source: 'CUSTOM',
    });
  };

  const handleKeyDown = (e) => {
    if (e.key === 'ArrowDown' && flatOptions.length > 0) {
      e.preventDefault();
      setIsOpen(true);
      setActiveIndex((prev) => (prev + 1) % flatOptions.length);
    } else if (e.key === 'ArrowUp' && flatOptions.length > 0) {
      e.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? flatOptions.length - 1 : prev - 1));
    } else if (e.key === 'Escape') {
      setIsOpen(false);
      setShowCustom(false);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (isOpen && activeIndex >= 0 && flatOptions[activeIndex]) {
        handleSelect(flatOptions[activeIndex]);
      } else if (query.trim()) {
        handleAddCustom();
      }
    }
  };

  const groupedWithOffsets = useMemo(
    () =>
      groupedLocal.reduce(
        (acc, group) => {
          acc.items.push({ ...group, startOffset: acc.offset });
          acc.offset += group.items.length;
          return acc;
        },
        { offset: remoteResults.length, items: [] }
      ).items,
    [groupedLocal, remoteResults.length]
  );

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
            aria-expanded={isOpen && flatOptions.length > 0}
            aria-controls={inputId ? `${inputId}-listbox` : undefined}
            aria-activedescendant={isOpen && activeIndex >= 0 && inputId ? `${inputId}-opt-${activeIndex}` : undefined}
            aria-autocomplete="list"
            className="input-field"
            value={query}
            onChange={(e) => handleQueryChange(e.target.value)}
            onKeyDown={handleKeyDown}
            onFocus={() => setIsOpen(true)}
            onClick={() => setIsOpen(true)}
            placeholder={placeholder}
            style={{ paddingLeft: '32px', paddingRight: query && allowClear ? '30px' : '10px' }}
          />
          {query && allowClear && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setRemoteResults([]);
                setFeedback('');
                setActiveIndex(-1);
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
          {isOpen && (remoteResults.length > 0 || groupedLocal.length > 0) && (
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
                zIndex: 75,
                maxHeight: '290px',
                overflowY: 'auto',
              }}
            >
              {remoteResults.length > 0 && (
                <>
                  <li
                    role="presentation"
                    style={{
                      padding: '5px 11px',
                      fontSize: '0.67rem',
                      fontWeight: 800,
                      textTransform: 'uppercase',
                      letterSpacing: '0.06em',
                      color: 'var(--accent-cyan)',
                      background: 'var(--bg-surface-elevated)',
                      borderBottom: '1px solid var(--border-subtle)',
                    }}
                  >
                    OpenStreetMap Online Matches
                  </li>
                  {remoteResults.map((item, optIdx) => {
                    const active = optIdx === activeIndex;
                    return (
                      <li
                        key={`osm-${item.place_id || item.name}-${optIdx}`}
                        id={inputId ? `${inputId}-opt-${optIdx}` : undefined}
                        role="option"
                        aria-selected={active}
                      >
                        <button
                          type="button"
                          onClick={() => handleSelect(item)}
                          style={{
                            width: '100%',
                            padding: '8px 11px',
                            display: 'flex',
                            alignItems: 'flex-start',
                            gap: '8px',
                            textAlign: 'left',
                            borderBottom: '1px solid var(--border-subtle)',
                            background: active ? 'var(--bg-surface-elevated)' : 'transparent',
                          }}
                        >
                          <MapPin size={14} color="var(--accent-cyan)" style={{ marginTop: '3px', flexShrink: 0 }} />
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--text-heading)' }}>{item.name}</div>
                            <div style={{ fontSize: '0.71rem', color: 'var(--text-muted)', wordBreak: 'break-word' }}>
                              {[item.district ? `${item.district} Dist.` : '', item.state, item.country].filter(Boolean).join(' • ')}
                            </div>
                          </div>
                          <span className="badge badge-manual" style={{ fontSize: '0.58rem' }}>OSM</span>
                        </button>
                      </li>
                    );
                  })}
                </>
              )}

              {groupedWithOffsets.map((group) => (
                <React.Fragment key={group.state}>
                  <li
                    role="presentation"
                    style={{
                      position: 'sticky',
                      top: 0,
                      padding: '5px 11px',
                      fontSize: '0.67rem',
                      fontWeight: 800,
                      textTransform: 'uppercase',
                      letterSpacing: '0.06em',
                      color: 'var(--text-gold)',
                      background: 'var(--bg-surface-elevated)',
                      borderBottom: '1px solid var(--border-subtle)',
                      zIndex: 1,
                    }}
                  >
                    {group.state} ({group.items.length})
                  </li>
                  {group.items.map((item, iIdx) => {
                    const optIdx = group.startOffset + iIdx;
                    const active = optIdx === activeIndex;
                    return (
                      <li
                        key={item.id || `${group.state}-${item.name}`}
                        id={inputId ? `${inputId}-opt-${optIdx}` : undefined}
                        role="option"
                        aria-selected={active}
                      >
                        <button
                          type="button"
                          onClick={() => handleSelect(item)}
                          style={{
                            width: '100%',
                            padding: '8px 11px',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '8px',
                            textAlign: 'left',
                            borderBottom: '1px solid var(--border-subtle)',
                            background: active ? 'var(--accent-gold-subtle)' : 'transparent',
                          }}
                        >
                          <MapPin size={13} color={item.isCustom ? 'var(--accent-purple)' : 'var(--accent-gold)'} style={{ flexShrink: 0 }} />
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--text-heading)' }}>{item.name}</div>
                            {item.district && (
                              <div style={{ fontSize: '0.69rem', color: 'var(--text-muted)' }}>
                                {item.district} Dist.
                              </div>
                            )}
                          </div>
                          {item.isCustom && (
                            <span className="badge badge-purple" style={{ fontSize: '0.57rem' }}>Custom</span>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </React.Fragment>
              ))}
            </ul>
          )}
        </div>

        <button
          type="button"
          className="btn-primary"
          onClick={handleAddCustom}
          disabled={!query.trim()}
          style={{ minHeight: '42px', padding: '0 13px', fontSize: '0.82rem' }}
        >
          <Plus size={14} /> {submitLabel}
        </button>

        <button
          type="button"
          className="btn-secondary"
          onClick={handleExplicitRemoteSearch}
          disabled={isSearchingRemote || !query.trim()}
          style={{ minHeight: '42px', padding: '0 11px', fontSize: '0.78rem' }}
          title="Search OpenStreetMap globally"
        >
          {isSearchingRemote ? <Loader2 size={14} className="spin" /> : <Globe size={14} />}
          <span>Search OSM</span>
        </button>

        <button
          type="button"
          className="btn-secondary"
          onClick={() => setShowCustom((v) => !v)}
          style={{ minHeight: '42px', padding: '0 10px', fontSize: '0.76rem' }}
          title="Optional coordinates for manual location"
        >
          Coords
        </button>
      </div>

      {showCustom && (
        <div className="card-inset" style={{ marginTop: '7px' }}>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginBottom: '6px' }}>
            Optional GPS coordinates (leave blank to add by name and enter road KM manually).
          </div>
          <div className="grid-form-auto">
            <div>
              <label className="label-text" style={{ fontWeight: 600 }}>State / Region</label>
              <input type="text" className="input-field" style={{ minHeight: '36px', fontSize: '0.8rem' }} value={customState} onChange={(e) => setCustomState(e.target.value)} placeholder="Tamil Nadu / Kerala" />
            </div>
            <div>
              <label className="label-text" style={{ fontWeight: 600 }}>Latitude</label>
              <input type="number" step="any" className="input-field tabular" style={{ minHeight: '36px', fontSize: '0.8rem' }} value={customLat} onChange={(e) => setCustomLat(e.target.value)} placeholder="e.g. 9.9252" />
            </div>
            <div>
              <label className="label-text" style={{ fontWeight: 600 }}>Longitude</label>
              <input type="number" step="any" className="input-field tabular" style={{ minHeight: '36px', fontSize: '0.8rem' }} value={customLng} onChange={(e) => setCustomLng(e.target.value)} placeholder="e.g. 78.1198" />
            </div>
          </div>
        </div>
      )}

      {feedback && (
        <div style={{ fontSize: '0.74rem', color: 'var(--text-gold)', marginTop: '5px' }}>
          {feedback}
        </div>
      )}
    </div>
  );
}
