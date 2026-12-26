import React from 'react';
import {
  Navigation,
  CalendarDays,
  Car,
  History,
  ArrowRight,
  Server,
  RefreshCw,
  Route,
  ExternalLink,
  Compass,
  MapPin,
} from 'lucide-react';
import { useVehicleStore } from '../store/useVehicleStore';
import { useLocalSightseeingStore } from '../store/useLocalSightseeingStore';
import { useOneDayStore } from '../store/useOneDayStore';
import { useMultiDayStore } from '../store/useMultiDayStore';
import { useDestinationStore } from '../store/useDestinationStore';
import { useSessionHistoryStore } from '../store/useSessionHistoryStore';
import { formatINR, formatKm } from '../services/exportService';

export default function DashboardOverview({ setActiveTab, backendStatus, onRefreshHealth }) {
  const vehicles = useVehicleStore((s) => s.vehicles);
  const sightseeing = useLocalSightseeingStore();
  const oneDay = useOneDayStore();
  const multiDay = useMultiDayStore();
  const customDestCount = useDestinationStore((s) => s.customDestinations.length);
  const allDestCount = useDestinationStore((s) => s.getAllDestinations)().length;
  const history = useSessionHistoryStore((s) => s.entries);

  const activeVehicles = vehicles.filter((v) => v.is_active);
  const lsCalc = sightseeing.getCalculation().result;
  const oneDayCalc = oneDay.getCalculation(null, oneDay.vehicleName || 'Vehicle').result;
  const multiDayCalc = multiDay.getTourTotals(null, multiDay.vehicleName || 'Vehicle');
  const recentQuotes = history.slice(0, 4);

  const handleOpenRecent = (entry) => {
    if (entry.type === 'local_sightseeing') {
      sightseeing.loadFromHistory(entry.snapshot);
      setActiveTab('sightseeing');
    } else if (entry.type === 'oneday') {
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
            Predefined Tamil Nadu &amp; Kerala destination names + vehicle names only. Enter rates manually for every Local Sightseeing, One-Day Trip, or Multi-Day Tour quotation.
          </p>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
          <button type="button" className="btn-secondary" onClick={() => setActiveTab('sightseeing')}>
            <Compass size={15} />
            <span>Local Sightseeing</span>
          </button>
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
            <span className="label-text" style={{ marginBottom: 0 }}>Local Sightseeing</span>
            <Compass size={16} color="var(--accent-cyan)" />
          </div>
          <div className="tabular" style={{ fontSize: '1.42rem', fontWeight: 800, color: 'var(--text-heading)' }}>
            ₹{formatINR(lsCalc.final_amount)}
          </div>
          <button type="button" onClick={() => setActiveTab('sightseeing')} style={{ marginTop: '4px', fontSize: '0.76rem', fontWeight: 600, color: 'var(--accent-cyan)', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            <span className="tabular">{formatKm(lsCalc.total_distance_km)} km</span> <ArrowRight size={12} />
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
          <button type="button" onClick={() => setActiveTab('oneday')} style={{ marginTop: '4px', fontSize: '0.76rem', fontWeight: 600, color: 'var(--accent-emerald)', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            <span className="tabular">{formatKm(oneDayCalc.total_distance_km)} km</span> <ArrowRight size={12} />
          </button>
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
            <History size={16} color="var(--accent-gold)" />
          </div>
          <div className="tabular" style={{ fontSize: '1.55rem', fontWeight: 800, color: 'var(--text-heading)' }}>
            {history.length}
          </div>
          <button type="button" onClick={() => setActiveTab('history')} style={{ marginTop: '4px', fontSize: '0.76rem', fontWeight: 600, color: 'var(--text-gold)', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            Open session history <ArrowRight size={12} />
          </button>
        </div>
      </div>

      {/* Main Content Grid */}
      <div className="grid-2col-calc">
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', minWidth: 0 }}>
          {/* Vehicle Names Only (NO capacity, NO rates!) */}
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
                <Car size={16} color="var(--accent-gold)" />
                <h2 style={{ fontSize: '0.98rem', fontWeight: 700 }}>Vehicle Names ({activeVehicles.length})</h2>
              </div>
              <button type="button" className="btn-secondary" style={{ minHeight: '32px', padding: '5px 10px', fontSize: '0.76rem' }} onClick={() => setActiveTab('vehicles')}>
                Manage Names
              </button>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '7px' }}>
              {activeVehicles.map((v) => (
                <span key={v.id} className="badge badge-manual" style={{ fontSize: '0.76rem', padding: '5px 10px' }}>
                  {v.name}
                </span>
              ))}
            </div>
            <p style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '9px' }}>
              No seating capacity or predefined tariff rates are stored. Enter rates manually in each calculator.
            </p>
          </div>

          {/* Recent Quotations */}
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
                No quotations saved in this browser tab yet. Calculate a trip and click &ldquo;Save&rdquo;.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {recentQuotes.map((entry) => (
                  <div key={entry.id} className="card-inset" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: '0.86rem', fontWeight: 700, color: 'var(--text-heading)' }}>{entry.title}</div>
                      <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                        {entry.vehicleName} • {formatKm(entry.totalKm)} km •{' '}
                        {entry.type === 'local_sightseeing' ? 'Local Sightseeing' : entry.type === 'oneday' ? 'One-Day' : `${entry.daysCount || 1} Days`}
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

        {/* Right: Connectivity, Destinations & Storage */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', minWidth: 0 }}>
          <div className="card">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px', marginBottom: '10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
                <MapPin size={16} color="var(--accent-gold)" />
                <h2 style={{ fontSize: '0.96rem', fontWeight: 700 }}>Destination Database</h2>
              </div>
              <button type="button" className="btn-secondary" style={{ minHeight: '30px', padding: '3px 9px', fontSize: '0.73rem' }} onClick={() => setActiveTab('tariffs')}>
                Manage
              </button>
            </div>
            <div className="card-inset" style={{ fontSize: '0.82rem', display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-muted)' }}>Total Destinations</span>
                <strong className="tabular">{allDestCount}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-muted)' }}>Custom Added</span>
                <strong className="tabular">{customDestCount}</strong>
              </div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '3px' }}>
                Tamil Nadu, Kerala &amp; Tirupati (interstate) — names only, zero fixed distances or tariffs.
              </div>
            </div>
          </div>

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
                <span style={{ color: 'var(--text-muted)' }}>Permanent Database</span>
                <strong>None (Stateless)</strong>
              </div>
            </div>
          </div>

          <div className="card">
            <div style={{ display: 'flex', alignItems: 'center', gap: '7px', marginBottom: '8px' }}>
              <Route size={16} color="var(--accent-emerald)" />
              <h2 style={{ fontSize: '0.96rem', fontWeight: 700 }}>Routing Status</h2>
            </div>
            <div className="card-inset" style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
              OSRM road distances with automatic fallback &amp; manual KM entry. All 3 modules keep independent state.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
