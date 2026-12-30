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
import { useSettingsStore } from '../store/useSettingsStore';
import { useSessionHistoryStore } from '../store/useSessionHistoryStore';
import { computeUnifiedQuotation } from '../store/pricingEngine';
import { formatINR, formatKm } from '../services/exportService';

export default function DashboardOverview({ setActiveTab, openCalculator, backendStatus, onRefreshHealth }) {
  const vehicles = useVehicleStore((s) => s.vehicles);
  const findVehicleByName = useVehicleStore((s) => s.findVehicleByName);
  const tariffRules = useSettingsStore((s) => s.tariffRules);
  const sightseeing = useLocalSightseeingStore();
  const oneDay = useOneDayStore();
  const multiDay = useMultiDayStore();
  const customDestCount = useDestinationStore((s) => s.customDestinations.length);
  const allDestCount = useDestinationStore((s) => s.getAllDestinations)().length;
  const history = useSessionHistoryStore((s) => s.entries);

  const goCalc = (mode) => (openCalculator ? openCalculator(mode) : setActiveTab('calculator'));
  const activeVehicles = vehicles.filter((v) => v.is_active);
  const configuredVehicles = activeVehicles.filter((v) => {
    const t = v.tariff || {};
    return t.day_rent !== null || t.local_rent !== null || t.km_rate !== null || t.extra_km_rate !== null;
  }).length;

  const localKm = sightseeing.manualTotalKmOverride != null && sightseeing.manualTotalKmOverride !== ''
    ? Number(sightseeing.manualTotalKmOverride)
    : (Number(sightseeing.totalKm) || 0) + (Number(sightseeing.localSightseeingKm) || 0);
  const oneDayKm = oneDay.manualTotalKmOverride != null && oneDay.manualTotalKmOverride !== ''
    ? Number(oneDay.manualTotalKmOverride)
    : (Number(oneDay.totalKm) || 0) + (Number(oneDay.localSightseeingKm) || 0);
  const multiDayKm = multiDay.packageTotalKmOverride != null && multiDay.packageTotalKmOverride !== ''
    ? Number(multiDay.packageTotalKmOverride)
    : multiDay.days.reduce((sum, d) => {
        const hasOv = d.manualTotalKmOverride !== null && d.manualTotalKmOverride !== undefined && d.manualTotalKmOverride !== '';
        return sum + (hasOv ? Number(d.manualTotalKmOverride) : (Number(d.actual_km) || 0) + (Number(d.local_sightseeing_km) || 0));
      }, 0);

  const lsCalc = computeUnifiedQuotation({
    tripMode: 'local',
    totalKm: localKm,
    tripDays: 1,
    stopsCount: (sightseeing.stops || []).length,
    vehicleName: sightseeing.vehicleName || 'Vehicle',
    vehicleTariff: findVehicleByName(sightseeing.vehicleName)?.tariff || null,
    tariffRule: tariffRules?.local || null,
  });
  const oneDayCalc = computeUnifiedQuotation({
    tripMode: 'one_day',
    totalKm: oneDayKm,
    tripDays: 1,
    stopsCount: (oneDay.stops || []).length,
    vehicleName: oneDay.vehicleName || 'Vehicle',
    vehicleTariff: findVehicleByName(oneDay.vehicleName)?.tariff || null,
    tariffRule: tariffRules?.one_day || null,
  });
  const multiDayCalc = computeUnifiedQuotation({
    tripMode: 'multi_day',
    totalKm: multiDayKm,
    tripDays: Math.max(1, multiDay.days.length),
    stopsCount: multiDay.days.reduce((s, d) => s + (d.stops || []).length, 0),
    vehicleName: multiDay.vehicleName || 'Vehicle',
    vehicleTariff: findVehicleByName(multiDay.vehicleName)?.tariff || null,
    tariffRule: tariffRules?.multi_day || null,
  });
  const recentQuotes = history.slice(0, 4);

  const handleOpenRecent = (entry) => {
    if (entry.type === 'local_sightseeing') {
      sightseeing.loadFromHistory(entry.snapshot);
      goCalc('local');
    } else if (entry.type === 'oneday') {
      oneDay.loadFromHistory(entry.snapshot);
      goCalc('one_day');
    } else {
      multiDay.loadFromHistory(entry.snapshot);
      goCalc('multi_day');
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
            Unified calculator for Local Trip, One-Day Trip &amp; Multi-Day Tour Packages across all 6 South Indian states with configurable automatic rates, batta, toll &amp; parking allowances.
          </p>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
          <button type="button" className="btn-secondary" onClick={() => goCalc('local')}>
            <Compass size={15} />
            <span>Local Trip</span>
          </button>
          <button type="button" className="btn-primary" onClick={() => goCalc('one_day')}>
            <Navigation size={15} />
            <span>One-Day Trip</span>
          </button>
          <button type="button" className="btn-secondary" onClick={() => goCalc('multi_day')}>
            <CalendarDays size={15} />
            <span>Multi-Day Tour</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid-kpi" style={{ marginBottom: '16px' }}>
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
            <span className="label-text" style={{ marginBottom: 0 }}>Local Trip Draft</span>
            <Compass size={16} color="var(--accent-cyan)" />
          </div>
          <div className="tabular" style={{ fontSize: '1.42rem', fontWeight: 800, color: 'var(--text-heading)' }}>
            ₹{formatINR(lsCalc.final_amount)}
          </div>
          <button type="button" onClick={() => goCalc('local')} style={{ marginTop: '4px', fontSize: '0.76rem', fontWeight: 600, color: 'var(--accent-cyan)', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            <span className="tabular">{formatKm(lsCalc.total_km)} km</span> <ArrowRight size={12} />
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
          <button type="button" onClick={() => goCalc('one_day')} style={{ marginTop: '4px', fontSize: '0.76rem', fontWeight: 600, color: 'var(--accent-emerald)', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            <span className="tabular">{formatKm(oneDayCalc.total_km)} km</span> <ArrowRight size={12} />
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
          <button type="button" onClick={() => goCalc('multi_day')} style={{ fontSize: '0.76rem', color: 'var(--accent-purple)', fontWeight: 600, marginTop: '4px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            {multiDay.days.length} day(s) • <span className="tabular">{formatKm(multiDayCalc.total_km)} km</span> <ArrowRight size={12} />
          </button>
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
              {configuredVehicles} of {activeVehicles.length} vehicle(s) have saved tariff rates. No seating capacity is displayed.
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
                Tamil Nadu, Kerala, Karnataka, Andhra Pradesh, Telangana &amp; Puducherry — names only, zero fixed distances or tariffs.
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
