import React from 'react';
import {
  Navigation,
  CalendarDays,
  Car,
  History,
  SlidersHorizontal,
  ArrowRight,
  Server,
  RefreshCw,
  Route,
  ExternalLink,
} from 'lucide-react';
import { useVehicleStore } from '../store/useVehicleStore';
import { useOneDayStore } from '../store/useOneDayStore';
import { useMultiDayStore } from '../store/useMultiDayStore';
import { useSessionHistoryStore } from '../store/useSessionHistoryStore';
import DistanceBadge from '../components/common/DistanceBadge';
import { formatINR, formatKm } from '../services/exportService';

const METHOD_NAMES = {
  km_wise: 'KM-Based',
  day_rent: 'Day-Rent',
  day_rent_fuel: 'Day-Rent',
  per_km: 'KM-Based',
  per_km_flat: 'KM-Based',
  fixed_daily: 'Day-Rent',
  hybrid: 'Day-Rent',
  custom: 'Day-Rent',
  legacy_fuel: 'Day-Rent',
};

export default function DashboardOverview({ setActiveTab, backendStatus, onRefreshHealth }) {
  const vehicles = useVehicleStore((s) => s.vehicles);
  const selectedVehicle = useVehicleStore((s) => s.getSelectedVehicle)();
  const selectVehicle = useVehicleStore((s) => s.selectVehicle);
  const oneDay = useOneDayStore();
  const multiDay = useMultiDayStore();
  const history = useSessionHistoryStore((s) => s.entries);

  const activeVehicles = vehicles.filter((v) => v.is_active);
  const oneDayCalc = oneDay.getCalculation(selectedVehicle?.tariff, selectedVehicle?.name).result;
  const multiDayCalc = multiDay.getTourTotals(selectedVehicle?.tariff);
  const recentQuotes = history.slice(0, 4);

  const handleOpenRecent = (entry) => {
    if (entry.vehicleId) selectVehicle(entry.vehicleId);
    if (entry.type === 'oneday') {
      oneDay.loadFromHistory(entry.snapshot);
      setActiveTab('oneday');
    } else {
      multiDay.loadFromHistory(entry.snapshot);
      setActiveTab('multiday');
    }
  };

  return (
    <div className="page-wrapper">
      {/* Header Banner */}
      <div
        className="card"
        style={{
          marginBottom: '16px',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '14px',
        }}
      >
        <div>
          <span className="badge badge-gold" style={{ marginBottom: '6px' }}>Dashboard Overview</span>
          <h1 style={{ fontSize: 'clamp(1.14rem, 3.6vw, 1.38rem)', fontWeight: 800, marginBottom: '3px' }}>
            Rithish Tours &amp; Travels — Tariff Workspace
          </h1>
          <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', maxWidth: '640px' }}>
            Create any One-Day Trip or Multi-Day Tour with your own locations, vehicles, distances, rates, and mixed KM-Based / Day-Rent calculations.
          </p>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
          <button type="button" className="btn-primary" onClick={() => setActiveTab('oneday')}>
            <Navigation size={15} />
            <span>One-Day Trip</span>
          </button>
          <button type="button" className="btn-secondary" onClick={() => setActiveTab('multiday')}>
            <CalendarDays size={15} />
            <span>Multi-Day Tour</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid-kpi" style={{ marginBottom: '16px' }}>
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
            <span className="label-text" style={{ marginBottom: 0 }}>Active Fleet</span>
            <Car size={16} color="var(--accent-gold)" />
          </div>
          <div className="tabular" style={{ fontSize: '1.55rem', fontWeight: 800, color: 'var(--text-heading)' }}>
            {activeVehicles.length} <span style={{ fontSize: '0.82rem', fontWeight: 500, color: 'var(--text-muted)' }}>/ {vehicles.length}</span>
          </div>
          <button type="button" onClick={() => setActiveTab('vehicles')} style={{ marginTop: '4px', fontSize: '0.76rem', fontWeight: 600, color: 'var(--text-gold)', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            Manage vehicles <ArrowRight size={12} />
          </button>
        </div>

        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
            <span className="label-text" style={{ marginBottom: 0 }}>One-Day Draft</span>
            <Navigation size={16} color="var(--accent-emerald)" />
          </div>
          <div className="tabular" style={{ fontSize: '1.42rem', fontWeight: 800, color: 'var(--text-heading)' }}>
            ₹{formatINR(oneDayCalc.final_amount)}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '4px', fontSize: '0.76rem', color: 'var(--text-muted)' }}>
            <span className="tabular">{formatKm(oneDay.totalKm)} km</span>
            {oneDay.routeSource && <DistanceBadge source={oneDay.routeSource} />}
          </div>
        </div>

        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
            <span className="label-text" style={{ marginBottom: 0 }}>Multi-Day Draft</span>
            <CalendarDays size={16} color="var(--accent-purple)" />
          </div>
          <div className="tabular" style={{ fontSize: '1.42rem', fontWeight: 800, color: 'var(--text-heading)' }}>
            ₹{formatINR(multiDayCalc.final_amount)}
          </div>
          <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: '4px' }}>
            {multiDay.days.length} day(s) • <span className="tabular">{formatKm(multiDayCalc.total_distance_km)} km</span>
          </div>
        </div>

        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
            <span className="label-text" style={{ marginBottom: 0 }}>Session Quotes</span>
            <History size={16} color="var(--accent-cyan)" />
          </div>
          <div className="tabular" style={{ fontSize: '1.55rem', fontWeight: 800, color: 'var(--text-heading)' }}>
            {history.length}
          </div>
          <button type="button" onClick={() => setActiveTab('history')} style={{ marginTop: '4px', fontSize: '0.76rem', fontWeight: 600, color: 'var(--accent-cyan)', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            Open session history <ArrowRight size={12} />
          </button>
        </div>
      </div>

      {/* Main Content Grid */}
      <div className="grid-2col-calc">
        {/* Left: Fleet Tariff Snapshot + Recent Quotations */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', minWidth: 0 }}>
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
              <h2 style={{ fontSize: '0.98rem', fontWeight: 700 }}>Fleet Tariff Overview</h2>
              <button type="button" className="btn-secondary" style={{ minHeight: '32px', padding: '5px 10px', fontSize: '0.76rem' }} onClick={() => setActiveTab('vehicles')}>
                <SlidersHorizontal size={13} /> Edit Rates
              </button>
            </div>

            <div className="desktop-only-table data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Vehicle</th>
                    <th>Seats</th>
                    <th>Day Rent</th>
                    <th>Incl. KM</th>
                    <th>Extra/KM</th>
                    <th>Bata</th>
                    <th>Defaults</th>
                  </tr>
                </thead>
                <tbody>
                  {activeVehicles.map((v) => (
                    <tr key={v.id}>
                      <td style={{ fontWeight: 600, color: 'var(--text-heading)' }}>{v.name}</td>
                      <td className="tabular">{v.seating_capacity}</td>
                      <td className="tabular">₹{formatINR(v.tariff.day_rent)}</td>
                      <td className="tabular">{v.tariff.included_km} km</td>
                      <td className="tabular">₹{v.tariff.extra_km_rate}</td>
                      <td className="tabular">₹{formatINR(v.tariff.driver_bata)}</td>
                      <td style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                        1D: {METHOD_NAMES[v.tariff.one_day_tariff_method]}<br />
                        MD: {METHOD_NAMES[v.tariff.multi_day_tariff_method]}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mobile-only-cards">
              {activeVehicles.map((v) => (
                <div key={`mv-${v.id}`} className="card-inset" style={{ fontSize: '0.8rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, color: 'var(--text-heading)' }}>
                    <span>{v.name}</span>
                    <span>{v.seating_capacity} Seats</span>
                  </div>
                  <div style={{ color: 'var(--text-secondary)', marginTop: '3px' }}>
                    Rent ₹{formatINR(v.tariff.day_rent)} • {v.tariff.included_km} km incl. • Extra ₹{v.tariff.extra_km_rate}/km • Bata ₹{v.tariff.driver_bata}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
              <h2 style={{ fontSize: '0.98rem', fontWeight: 700 }}>Recent Quotations (This Session)</h2>
              {history.length > 0 && (
                <button type="button" onClick={() => setActiveTab('history')} style={{ fontSize: '0.76rem', color: 'var(--text-gold)', fontWeight: 600 }}>
                  View all ({history.length})
                </button>
              )}
            </div>
            {recentQuotes.length === 0 ? (
              <div className="card-inset" style={{ textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.84rem' }}>
                No quotations saved in this browser tab yet. Calculate a trip and click &ldquo;Save to Session History&rdquo;.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {recentQuotes.map((entry) => (
                  <div key={entry.id} className="card-inset" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: '0.86rem', fontWeight: 700, color: 'var(--text-heading)' }}>{entry.title}</div>
                      <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                        {entry.vehicleName} • {formatKm(entry.totalKm)} km • {entry.type === 'oneday' ? 'One-Day' : `${entry.daysCount || 1} Days`}
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span className="tabular" style={{ fontWeight: 800, color: 'var(--text-gold)' }}>₹{formatINR(entry.totalCost)}</span>
                      <button type="button" className="btn-icon" onClick={() => handleOpenRecent(entry)} title="Reopen quote" aria-label={`Reopen ${entry.title}`}>
                        <ExternalLink size={14} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right: Connectivity, Routing Status & Quick Storage */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', minWidth: 0 }}>
          <div className="card">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px', marginBottom: '10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
                <Server size={16} color="var(--accent-gold)" />
                <h2 style={{ fontSize: '0.96rem', fontWeight: 700 }}>Backend Connectivity</h2>
              </div>
              <button type="button" className="btn-icon" onClick={onRefreshHealth} title="Check connectivity" aria-label="Refresh backend status">
                <RefreshCw size={13} />
              </button>
            </div>
            <div className="card-inset" style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '0.82rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '4px 8px' }}>
                <span style={{ color: 'var(--text-muted)' }}>FastAPI Server</span>
                <span className={`badge ${backendStatus?.status === 'online' ? 'badge-live' : backendStatus?.status === 'sleeping' ? 'badge-gold' : 'badge-manual'}`}>
                  {backendStatus?.status === 'online' ? `Online (${backendStatus.latencyMs}ms)` : backendStatus?.status === 'sleeping' ? 'Waking Up' : 'Fallback Mode'}
                </span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}>
                <span style={{ color: 'var(--text-muted)' }}>API Version</span>
                <strong>{backendStatus?.version || '—'}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}>
                <span style={{ color: 'var(--text-muted)' }}>Permanent Database</span>
                <strong>None (Stateless)</strong>
              </div>
            </div>
            {backendStatus?.error && (
              <p style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: '7px', overflowWrap: 'anywhere' }}>{backendStatus.error}</p>
            )}
          </div>

          <div className="card">
            <div style={{ display: 'flex', alignItems: 'center', gap: '7px', marginBottom: '10px' }}>
              <Route size={16} color="var(--accent-emerald)" />
              <h2 style={{ fontSize: '0.96rem', fontWeight: 700 }}>Routing &amp; Geocoding Status</h2>
            </div>
            <div className="card-inset" style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '0.82rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '4px 8px' }}>
                <span style={{ color: 'var(--text-muted)' }}>Distance Engine</span>
                <span className={`badge ${backendStatus?.routingStatus === 'configured' ? 'badge-live' : 'badge-gold'}`}>
                  {backendStatus?.routingStatus === 'configured' ? 'OSRM Ready' : 'Direct OSRM'}
                </span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}>
                <span style={{ color: 'var(--text-muted)' }}>Location Search</span>
                <strong>Manual + Global OSM</strong>
              </div>
              {backendStatus?.cache?.routes && (
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Route Cache</span>
                  <strong className="tabular">
                    {backendStatus.cache.routes.entries} routes ({backendStatus.cache.routes.hits} hits)
                  </strong>
                </div>
              )}
            </div>
          </div>

          <div className="card">
            <h2 style={{ fontSize: '0.96rem', fontWeight: 700, marginBottom: '8px' }}>Persistence at a Glance</h2>
            <ul style={{ paddingLeft: '17px', fontSize: '0.81rem', color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <li><strong>Page refresh:</strong> Active drafts, session quotes, fleet tariffs &amp; letterhead stay.</li>
              <li><strong>Tab close:</strong> Active drafts &amp; session history clear (<code>sessionStorage</code>).</li>
              <li><strong>Browser restart:</strong> Fleet tariffs, letterhead &amp; theme remain (<code>localStorage</code>).</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
