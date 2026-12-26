import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Repeat,
  Trash2,
  MoveUp,
  MoveDown,
  Car,
  FileDown,
  Copy,
  Printer,
  Check,
  Clock,
  Navigation,
  Loader2,
  AlertCircle,
  BookmarkPlus,
  RefreshCw,
  MessageCircle,
  Eye,
  Sparkles,
  Edit2,
  RotateCcw,
} from 'lucide-react';
import { useOneDayStore } from '../../../store/useOneDayStore';
import { useVehicleStore } from '../../../store/useVehicleStore';
import { useSettingsStore } from '../../../store/useSettingsStore';
import { useSessionHistoryStore } from '../../../store/useSessionHistoryStore';
import { suggestOptimizedOrder } from '../../../services/apiClient';
import LocationInput from '../../common/LocationInput';
import TariffPanel from '../../common/TariffPanel';
import CustomerInfoCard from '../../common/CustomerInfoCard';
import PrintableQuotationHeader from '../../common/PrintableQuotationHeader';
import QuotationPreviewModal from '../../common/QuotationPreviewModal';
import DistanceBadge from '../../common/DistanceBadge';
import MethodBadge from '../../common/MethodBadge';
import ConfirmModal from '../../common/ConfirmModal';
import {
  downloadQuotationPdf,
  formatINR,
  getWhatsAppText,
  openWhatsAppShare,
} from '../../../services/exportService';

export default function OneDayCalculator() {
  const store = useOneDayStore();
  const { vehicles, selectVehicle, getSelectedVehicle } = useVehicleStore();
  const company = useSettingsStore((s) => s.company);
  const addHistoryEntry = useSessionHistoryStore((s) => s.addEntry);

  const selectedVehicle = getSelectedVehicle();
  const activeVehicles = vehicles.filter((v) => v.is_active);
  const effectiveVehicleName = store.vehicleName.trim() || selectedVehicle?.name || 'Custom Vehicle';

  const { config: tariffConfig, result: calc, finalKm, isTotalOverridden } = store.getCalculation(
    selectedVehicle?.tariff,
    effectiveVehicleName
  );
  const distSummary = store.getDistanceSummary();

  const [validationMsg, setValidationMsg] = useState('');
  const [notice, setNotice] = useState('');
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const [isCopied, setIsCopied] = useState(false);
  const [pendingRemoveStop, setPendingRemoveStop] = useState(null);
  const [editingStopId, setEditingStopId] = useState(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [manualDrafts, setManualDrafts] = useState({});
  const [showPreview, setShowPreview] = useState(false);
  const [optSuggestion, setOptSuggestion] = useState(null);
  const [isOptimizing, setIsOptimizing] = useState(false);

  useEffect(() => {
    if (store.legs.length === 0 && store.stops.length >= 2) {
      store.calculateDistances();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const flashNotice = (msg) => {
    setNotice(msg);
    setTimeout(() => setNotice(''), 3200);
  };

  const routeSequenceList =
    store.includeReturn && store.stops.length >= 2
      ? [...store.stops, store.stops[0]]
      : store.stops;

  const handleAddStop = (loc) => {
    const res = store.addStop(loc);
    if (!res.ok) {
      setValidationMsg(res.error);
    } else {
      setValidationMsg('');
      setOptSuggestion(null);
    }
  };

  const handleUpdateStop = (stopId, loc) => {
    const res = store.updateStop(stopId, loc);
    if (!res?.ok) {
      setValidationMsg(res?.error || 'Could not update stop location.');
    } else {
      setValidationMsg('');
      setEditingStopId(null);
      setManualDrafts({});
      setOptSuggestion(null);
      flashNotice(`Updated location to "${loc.name || loc.display_name}".`);
    }
  };

  const handleApplyManualKm = (legKey) => {
    const raw = manualDrafts[legKey];
    if (raw === undefined) return;
    const res = store.setManualLegKm(legKey, raw);
    if (res && !res.ok) {
      setValidationMsg(res.error);
      return;
    }
    setValidationMsg('');
    if (raw === '') {
      setManualDrafts((prev) => {
        const next = { ...prev };
        delete next[legKey];
        return next;
      });
    }
  };

  const scrollToSummary = () => {
    document.getElementById('oneday-summary')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleSuggestOptimizedOrder = async () => {
    if (store.stops.length < 3) {
      setValidationMsg('Add at least 3 stops to evaluate an optimized visiting order.');
      return;
    }
    setIsOptimizing(true);
    setValidationMsg('');
    setOptSuggestion(null);
    try {
      const res = await suggestOptimizedOrder(store.stops, store.includeReturn);
      if (res.available) {
        setOptSuggestion(res);
      } else {
        setValidationMsg(res.reason || 'Stop order optimization unavailable.');
      }
    } catch {
      setValidationMsg('Optimization requires the FastAPI backend + OSRM table service. Your stop order is preserved.');
    } finally {
      setIsOptimizing(false);
    }
  };

  const buildExportPayload = () => ({
    title: store.tripName.trim() || 'One-Day Trip Quotation',
    vehicle_name: effectiveVehicleName,
    vehicle_type: selectedVehicle?.vehicle_type || '',
    seating_capacity: selectedVehicle?.seating_capacity || null,
    is_multiday: false,
    total_km: calc.total_distance_km,
    total_cost: calc.final_amount,
    customer: {
      ...store.customer,
      passengers: store.customer.passengers ? parseInt(store.customer.passengers, 10) || null : null,
    },
    company,
    details: {
      stops: store.stops.map((s) => ({ name: s.name })),
      includeReturn: Boolean(store.includeReturn),
      total_coverage_km: calc.total_distance_km,
      calculation: {
        tariff_method: calc.tariff_method,
        method_label: calc.method_label,
        chargeable_days: calc.chargeable_days,
        bata_days: calc.bata_days,
        min_billing_days: calc.min_billing_days,
        total_distance_km: calc.total_distance_km,
        included_distance_km: calc.included_distance_km,
        included_km_scope: calc.included_km_scope,
        extra_distance_km: calc.extra_distance_km,
        day_rent_per_day: calc.day_rent_per_day,
        extra_km_rate: calc.extra_km_rate,
        km_rate: calc.km_rate,
        fuel_cost_per_km: calc.fuel_cost_per_km,
        driver_bata_mode: calc.driver_bata_mode,
        driver_bata_per_day: calc.driver_bata_per_day,
        manual_driver_bata_total: calc.manual_driver_bata_total,
        base_rental: calc.base_rental,
        extra_km_charge: calc.extra_km_charge,
        fuel_charge: calc.fuel_charge,
        driver_bata_total: calc.driver_bata_total,
        additional_charges: calc.additional_charges,
        additional_charges_total: calc.additional_charges_total,
        night_charge: calc.night_charge,
        discount_amount: calc.discount_amount,
      },
    },
  });

  const handleCopyWhatsApp = async () => {
    const text = await getWhatsAppText(buildExportPayload());
    try {
      await navigator.clipboard.writeText(text);
      setIsCopied(true);
      flashNotice('WhatsApp quotation copied!');
      setTimeout(() => setIsCopied(false), 2500);
    } catch {
      flashNotice('Clipboard blocked — use Open WhatsApp instead.');
    }
  };

  const handleOpenWhatsApp = async () => {
    const text = await getWhatsAppText(buildExportPayload());
    openWhatsAppShare(text, store.customer.phone);
  };

  const handleDownloadPdf = async () => {
    setIsDownloadingPdf(true);
    try {
      const res = await downloadQuotationPdf(buildExportPayload());
      flashNotice(res.source === 'backend' ? 'PDF downloaded (ReportLab server).' : 'PDF downloaded (client fallback).');
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  const handleSaveToHistory = () => {
    if (!store.tripName.trim() && store.stops.length === 0 && finalKm === 0) {
      setValidationMsg('Enter a trip title, route locations, or distance before saving.');
      return;
    }
    addHistoryEntry({
      type: 'oneday',
      title: store.tripName.trim() || 'One-Day Trip',
      vehicleId: selectedVehicle?.id || '',
      vehicleName: effectiveVehicleName,
      totalKm: calc.total_distance_km,
      totalCost: calc.final_amount,
      methodLabel: calc.tariff_method === 'km_wise' ? 'Kilometer-Based' : 'Day-Rent-Based',
      hasRoutingError: store.hasRoutingError && !isTotalOverridden,
      snapshot: {
        title: store.tripName.trim(),
        vehicleName: store.vehicleName,
        stops: store.stops,
        includeReturn: store.includeReturn,
        manualOverrides: store.manualOverrides,
        manualTotalKmOverride: store.manualTotalKmOverride,
        localSightseeingKm: store.localSightseeingKm,
        autoTotalKm: store.autoTotalKm,
        legs: store.legs,
        totalKm: store.totalKm,
        totalDurationMin: store.totalDurationMin,
        routeSource: store.routeSource,
        hasRoutingError: store.hasRoutingError,
        tariffOverrides: store.tariffOverrides,
        tariffMethodOverride: store.tariffMethodOverride,
        tripDays: store.tripDays,
        bataDays: store.bataDays,
        includedKmScope: store.includedKmScope,
        driverBataMode: store.driverBataMode,
        manualDriverBataTotal: store.manualDriverBataTotal,
        legacySubMethod: store.legacySubMethod,
        additionalCharges: store.additionalCharges,
        nightCharge: store.nightCharge,
        discount: store.discount,
        customer: store.customer,
      },
      exportPayload: buildExportPayload(),
    });
    flashNotice('Saved to Session History (persists until tab closes).');
  };

  const customExpenses = calc.additional_charges?.custom_expenses || [];

  return (
    <div className="page-wrapper has-sticky-total">
      <PrintableQuotationHeader
        title={store.tripName.trim() || 'One-Day Trip Quotation'}
        vehicleName={`${effectiveVehicleName}${selectedVehicle?.seating_capacity ? ` (${selectedVehicle.seating_capacity} Seater)` : ''}`}
        customer={store.customer}
        tourType="One-Day Trip"
      />

      {/* Header */}
      <div
        className="no-print"
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'flex-end',
          justifyContent: 'space-between',
          gap: '12px',
          marginBottom: '14px',
        }}
      >
        <div style={{ flex: '1 1 240px', minWidth: 0 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px', marginBottom: '6px' }}>
            <span className="badge badge-gold">One-Day Trip Calculator</span>
            <DistanceBadge source={isTotalOverridden ? 'TOTAL_OVERRIDE' : (store.routeSource || distSummary.distanceMode)} />
          </div>
          <label className="label-text" htmlFor="oneday-trip-title">Trip Name</label>
          <input
            id="oneday-trip-title"
            type="text"
            className="input-field"
            placeholder="Enter trip name (optional)"
            value={store.tripName}
            onChange={(e) => store.setTripName(e.target.value)}
            style={{ fontWeight: 700 }}
          />
        </div>

        <div style={{ flex: '1 1 240px', minWidth: 0 }}>
          <label className="label-text" htmlFor="oneday-vehicle-name">Vehicle (Select Saved or Type Any Name)</label>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px', minWidth: 0 }}>
            <Car size={17} color="var(--accent-gold)" style={{ flexShrink: 0 }} />
            {activeVehicles.length > 0 && (
              <select
                id="oneday-vehicle-select"
                aria-label="Select saved vehicle"
                className="input-field"
                value={selectedVehicle?.id || ''}
                onChange={(e) => {
                  const id = e.target.value;
                  selectVehicle(id);
                  const found = activeVehicles.find((v) => String(v.id) === String(id));
                  store.setVehicleName(found?.name || '');
                  store.setTariffOverrides({
                    day_rent: found?.tariff?.day_rent ?? 0,
                    included_km: found?.tariff?.included_km ?? 0,
                    extra_km_rate: found?.tariff?.extra_km_rate ?? 0,
                    km_rate: found?.tariff?.km_rate ?? 0,
                    driver_bata: found?.tariff?.driver_bata ?? 0,
                  });
                  if (found?.tariff?.one_day_tariff_method) {
                    store.setTariffMethodOverride(found.tariff.one_day_tariff_method);
                  }
                }}
                style={{ flex: '1 1 130px', minWidth: 0, fontWeight: 600 }}
              >
                <option value="">— Custom / Manual —</option>
                {activeVehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} ({v.seating_capacity} Seats)
                  </option>
                ))}
              </select>
            )}
            <input
              id="oneday-vehicle-name"
              type="text"
              className="input-field"
              placeholder="e.g. Sedan / SUV / Bus"
              value={store.vehicleName}
              onChange={(e) => store.setVehicleName(e.target.value)}
              style={{ flex: '1 1 130px', minWidth: 0, fontWeight: 600 }}
            />
          </div>
        </div>
      </div>

      {notice && (
        <div className="alert-bar alert-success no-print" role="status">
          <Check size={16} style={{ flexShrink: 0, marginTop: '2px' }} /> <span>{notice}</span>
        </div>
      )}
      {validationMsg && (
        <div className="alert-bar alert-error no-print" role="alert">
          <AlertCircle size={16} style={{ flexShrink: 0, marginTop: '2px' }} /> <span>{validationMsg}</span>
        </div>
      )}
      {store.distanceError && (
        <div className="alert-bar alert-warn no-print" role="alert">
          <AlertCircle size={16} style={{ flexShrink: 0, marginTop: '2px' }} /> <span>{store.distanceError}</span>
        </div>
      )}

      {optSuggestion && (
        <div className="alert-bar alert-info no-print" style={{ justifyContent: 'space-between', flexWrap: 'wrap', alignItems: 'center' }}>
          <div style={{ flex: '1 1 240px' }}>
            {optSuggestion.is_already_optimal ? (
              <span><strong>Entered order is already optimal</strong> (~{optSuggestion.original_km.toFixed(1)} km).</span>
            ) : (
              <span>
                <strong>Suggested order saves {optSuggestion.saved_km.toFixed(1)} km</strong> ({optSuggestion.original_km.toFixed(1)} → {optSuggestion.suggested_km.toFixed(1)} km):{' '}
                {optSuggestion.suggested_stops.map((s) => s.name).join(' → ')}
              </span>
            )}
          </div>
          <div style={{ display: 'flex', gap: '6px' }}>
            {!optSuggestion.is_already_optimal && (
              <button
                type="button"
                className="btn-primary"
                style={{ minHeight: '32px', padding: '4px 10px', fontSize: '0.76rem' }}
                onClick={() => {
                  setManualDrafts({});
                  store.applyOptimizedStops(optSuggestion.suggested_stops);
                  setOptSuggestion(null);
                  flashNotice('Applied suggested visiting order.');
                }}
              >
                Apply Order
              </button>
            )}
            <button type="button" className="btn-secondary" style={{ minHeight: '32px', padding: '4px 10px', fontSize: '0.76rem' }} onClick={() => setOptSuggestion(null)}>
              Preserve Mine
            </button>
          </div>
        </div>
      )}

      <div className="grid-2col-calc">
        {/* Left Column */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', minWidth: 0, maxWidth: '100%' }}>
          <div className="card no-print">
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: '12px', paddingBottom: '10px', borderBottom: '1px solid var(--border-subtle)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
                <Navigation size={16} color="var(--accent-gold)" />
                <h2 style={{ fontSize: '0.96rem', fontWeight: 700 }}>Route &amp; Sightseeing Locations</h2>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                <button
                  type="button"
                  className="btn-secondary"
                  style={{ minHeight: '32px', padding: '4px 9px', fontSize: '0.75rem' }}
                  disabled={isOptimizing || store.stops.length < 3}
                  onClick={handleSuggestOptimizedOrder}
                >
                  {isOptimizing ? <Loader2 size={13} className="spin" /> : <Sparkles size={13} />}
                  <span>Suggest Order</span>
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  style={{ minHeight: '32px', padding: '4px 9px', fontSize: '0.75rem', color: 'var(--accent-rose)' }}
                  disabled={store.stops.length === 0 && !isTotalOverridden && store.localSightseeingKm === 0}
                  onClick={() => setConfirmResetOpen(true)}
                >
                  <RotateCcw size={13} />
                  <span>Reset Route</span>
                </button>
              </div>
            </div>

            {store.stops.length === 0 ? (
              <div className="card-inset" style={{ textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.84rem', marginBottom: '12px' }}>
                No locations added yet. Type your starting location below and click <strong>Add</strong> (or enter total distance directly below).
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '7px', marginBottom: '12px' }}>
                {store.stops.map((stop, idx) => {
                  const isStart = idx === 0;
                  const isEnd = idx === store.stops.length - 1 && store.stops.length > 1;
                  const roleLabel = isStart ? 'Start Location' : isEnd ? 'Final Destination' : `Sightseeing #${idx}`;
                  const isEditing = editingStopId === stop.id;
                  return (
                    <div
                      key={stop.id}
                      style={{
                        padding: '9px 10px',
                        borderRadius: 'var(--radius-md)',
                        background: 'var(--bg-surface-elevated)',
                        border: isEditing ? '1px solid var(--accent-gold)' : '1px solid var(--border-subtle)',
                      }}
                    >
                      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '9px', flex: '1 1 145px', minWidth: 0 }}>
                          <span
                            style={{
                              width: '24px',
                              height: '24px',
                              borderRadius: '50%',
                              background: isStart ? 'var(--accent-gold)' : isEnd ? 'var(--accent-cyan)' : 'var(--bg-surface)',
                              color: isStart || isEnd ? '#fff' : 'var(--text-heading)',
                              border: '1px solid var(--border-medium)',
                              fontSize: '0.73rem',
                              fontWeight: 800,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              flexShrink: 0,
                            }}
                          >
                            {idx + 1}
                          </span>
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontSize: '0.87rem', fontWeight: 700, color: 'var(--text-heading)', wordBreak: 'break-word' }}>{stop.name}</div>
                            <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                              {roleLabel}
                              {stop.lat == null ? ' • Enter manual KM' : ''}
                            </div>
                          </div>
                        </div>

                        <div style={{ display: 'flex', gap: '3px', flexShrink: 0, marginLeft: 'auto' }}>
                          <button type="button" className="btn-icon" onClick={() => setEditingStopId(isEditing ? null : stop.id)} aria-label={`Edit ${stop.name}`}>
                            <Edit2 size={13} />
                          </button>
                          <button type="button" className="btn-icon" disabled={idx === 0} onClick={() => { setOptSuggestion(null); setManualDrafts({}); setEditingStopId(null); store.reorderStops(idx, idx - 1); }} aria-label={`Move ${stop.name} up`}>
                            <MoveUp size={13} />
                          </button>
                          <button type="button" className="btn-icon" disabled={idx === store.stops.length - 1} onClick={() => { setOptSuggestion(null); setManualDrafts({}); setEditingStopId(null); store.reorderStops(idx, idx + 1); }} aria-label={`Move ${stop.name} down`}>
                            <MoveDown size={13} />
                          </button>
                          <button type="button" className="btn-icon" style={{ color: 'var(--accent-rose)' }} onClick={() => setPendingRemoveStop(stop)} aria-label={`Remove ${stop.name}`}>
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>

                      {isEditing && (
                        <div style={{ marginTop: '9px', paddingTop: '9px', borderTop: '1px solid var(--border-subtle)' }}>
                          <LocationInput
                            inputId={`oneday-edit-stop-${stop.id}`}
                            label={`Edit "${stop.name}"`}
                            placeholder="Type new location or search OSM..."
                            initialQuery={stop.name}
                            submitLabel="Save"
                            onSelectLocation={(loc) => handleUpdateStop(stop.id, loc)}
                          />
                          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '6px' }}>
                            <button type="button" className="btn-secondary" style={{ minHeight: '32px', padding: '4px 10px', fontSize: '0.75rem' }} onClick={() => setEditingStopId(null)}>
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

            <LocationInput
              inputId="oneday-add-stop"
              label={
                store.stops.length === 0
                  ? 'Starting Location (Enter Any Place)'
                  : 'Add Sightseeing Stop or Final Destination'
              }
              onSelectLocation={handleAddStop}
            />

            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '10px',
                marginTop: '12px',
                padding: '9px 11px',
                borderRadius: 'var(--radius-md)',
                background: 'var(--card-inner-bg)',
                border: '1px solid var(--border-subtle)',
                cursor: 'pointer',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Repeat size={15} color="var(--accent-gold)" />
                <div>
                  <div style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--text-heading)' }}>Return to starting location</div>
                  <div style={{ fontSize: '0.71rem', color: 'var(--text-muted)' }}>
                    {store.stops[0]?.name ? `Return leg back to ${store.stops[0].name}` : 'Round-trip return leg'}
                  </div>
                </div>
              </div>
              <input type="checkbox" checked={store.includeReturn} onChange={(e) => store.setIncludeReturn(e.target.checked)} style={{ width: '18px', height: '18px', accentColor: 'var(--accent-gold)' }} />
            </label>
          </div>

          {/* Route Legs & Distance Controls */}
          <div className="card no-print">
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: '10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <h2 style={{ fontSize: '0.96rem', fontWeight: 700 }}>Route Distances</h2>
                {store.routeSource && <DistanceBadge source={store.routeSource} />}
              </div>
              <button type="button" className="btn-secondary no-print" style={{ minHeight: '32px', padding: '4px 10px', fontSize: '0.75rem' }} disabled={store.isCalculatingDistance || store.stops.length < 2} onClick={store.calculateDistances}>
                <RefreshCw size={12} className={store.isCalculatingDistance ? 'spin' : undefined} />
                <span>Recalculate</span>
              </button>
            </div>

            {routeSequenceList.length > 0 && (
              <div className="route-sequence" style={{ marginBottom: '12px' }}>
                {routeSequenceList.map((st, idx) => (
                  <React.Fragment key={`seq-${st.id || idx}-${idx}`}>
                    <span className="route-pill">{st.name}</span>
                    {idx < routeSequenceList.length - 1 && <ArrowRight size={12} color="var(--text-muted)" />}
                  </React.Fragment>
                ))}
              </div>
            )}

            {store.isCalculatingDistance ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div className="skeleton" style={{ width: '100%', height: '34px' }} />
                <div className="skeleton" style={{ width: '92%', height: '34px' }} />
              </div>
            ) : store.legs.length === 0 ? (
              <p style={{ fontSize: '0.83rem', color: 'var(--text-muted)' }}>Add at least 2 locations to calculate individual route legs, or enter Total Journey Distance manually below.</p>
            ) : (
              <>
                <div className="desktop-only-table data-table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr><th>#</th><th>Leg</th><th>Distance</th><th>Time</th><th>Status</th><th>Manual KM</th></tr>
                    </thead>
                    <tbody>
                      {store.legs.map((leg, idx) => {
                        const key = leg.leg_key || `${leg.from}::${leg.to}`;
                        const draftVal = manualDrafts[key] !== undefined ? manualDrafts[key] : store.manualOverrides[key] ?? '';
                        const badgeSource = leg.needs_recalculation ? 'NEEDS_RECALCULATION' : leg.source;
                        const isRecalcing = store.recalculatingLegKey === key;
                        return (
                          <tr key={`leg-${key}`}>
                            <td style={{ color: 'var(--text-muted)', fontWeight: 700 }}>{idx + 1}</td>
                            <td style={{ fontWeight: 600 }}>
                              {leg.from} → {leg.to}
                              {!leg.success && leg.error && <div style={{ fontSize: '0.71rem', color: 'var(--accent-rose)', fontWeight: 400 }}>{leg.error}</div>}
                              {leg.needs_recalculation && <div style={{ fontSize: '0.7rem', color: 'var(--text-gold)', fontWeight: 500 }}>Endpoint changed — manual KM preserved.</div>}
                            </td>
                            <td className="tabular" style={{ fontWeight: 700, color: 'var(--text-gold)', whiteSpace: 'nowrap' }}>
                              {leg.success ? `${Number(leg.distance_km).toFixed(2)} km` : '—'}
                            </td>
                            <td style={{ whiteSpace: 'nowrap', color: 'var(--text-muted)' }}>
                              {leg.success && leg.duration_min > 0 ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}><Clock size={11} /> ~{Math.round(leg.duration_min)}m</span> : '—'}
                            </td>
                            <td><DistanceBadge source={badgeSource} error={leg.error} /></td>
                            <td>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                <input
                                  type="number"
                                  min="0"
                                  step="0.5"
                                  placeholder="Auto"
                                  className="input-field tabular"
                                  aria-label={`Manual km for ${leg.from} to ${leg.to}`}
                                  value={draftVal}
                                  onChange={(e) => setManualDrafts((prev) => ({ ...prev, [key]: e.target.value }))}
                                  onBlur={() => handleApplyManualKm(key)}
                                  onKeyDown={(e) => { if (e.key === 'Enter') handleApplyManualKm(key); }}
                                  style={{ width: '76px', minHeight: '32px', padding: '4px 6px', fontSize: '0.78rem' }}
                                />
                                {(leg.needs_recalculation || !leg.success || leg.source === 'MANUAL') && (
                                  <button
                                    type="button"
                                    className="btn-icon"
                                    disabled={isRecalcing}
                                    onClick={() => {
                                      setManualDrafts((prev) => { const n = { ...prev }; delete n[key]; return n; });
                                      store.recalculateLeg(key);
                                    }}
                                    aria-label={`Recalculate ${leg.from} to ${leg.to}`}
                                    style={{ width: '30px', height: '30px' }}
                                  >
                                    <RefreshCw size={12} className={isRecalcing ? 'spin' : undefined} />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="mobile-only-cards">
                  {store.legs.map((leg, idx) => {
                    const key = leg.leg_key || `${leg.from}::${leg.to}`;
                    const draftVal = manualDrafts[key] !== undefined ? manualDrafts[key] : store.manualOverrides[key] ?? '';
                    const badgeSource = leg.needs_recalculation ? 'NEEDS_RECALCULATION' : leg.source;
                    const isRecalcing = store.recalculatingLegKey === key;
                    return (
                      <div key={`mleg-${key}`} className="card-inset">
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '6px', marginBottom: '4px' }}>
                          <span style={{ fontWeight: 700, fontSize: '0.82rem', wordBreak: 'break-word' }}>{idx + 1}. {leg.from} → {leg.to}</span>
                          <DistanceBadge source={badgeSource} error={leg.error} />
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                          <span className="tabular" style={{ fontWeight: 800, color: 'var(--text-gold)' }}>
                            {leg.success ? `${Number(leg.distance_km).toFixed(2)} km` : 'Unavailable'}
                          </span>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <input
                              type="number"
                              min="0"
                              step="0.5"
                              placeholder="Manual km"
                              aria-label={`Manual km for ${leg.from} to ${leg.to}`}
                              className="input-field tabular"
                              value={draftVal}
                              onChange={(e) => setManualDrafts((prev) => ({ ...prev, [key]: e.target.value }))}
                              onBlur={() => handleApplyManualKm(key)}
                              onKeyDown={(e) => { if (e.key === 'Enter') handleApplyManualKm(key); }}
                              style={{ width: '112px', minHeight: '38px', padding: '5px 8px' }}
                            />
                            {(leg.needs_recalculation || !leg.success || leg.source === 'MANUAL') && (
                              <button
                                type="button"
                                className="btn-icon"
                                disabled={isRecalcing}
                                onClick={() => {
                                  setManualDrafts((prev) => { const n = { ...prev }; delete n[key]; return n; });
                                  store.recalculateLeg(key);
                                }}
                                aria-label={`Recalculate ${leg.from} to ${leg.to}`}
                                style={{ width: '38px', height: '38px' }}
                              >
                                <RefreshCw size={14} className={isRecalcing ? 'spin' : undefined} />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            <div className="card-inset" style={{ marginTop: '12px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                <span style={{ fontWeight: 700, fontSize: '0.84rem' }}>Calculated Legs Total</span>
                <span className="tabular" style={{ fontWeight: 700, fontSize: '0.96rem', color: 'var(--text-secondary)' }}>
                  {distSummary.calculatedTotalKm.toFixed(2)} km
                </span>
              </div>

              <div style={{ paddingTop: '8px', borderTop: '1px solid var(--border-subtle)' }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '6px', marginBottom: '5px' }}>
                  <label className="label-text" htmlFor="oneday-local-sightseeing-km" style={{ marginBottom: 0 }}>
                    Local Sightseeing KM (Manual)
                  </label>
                  <span className="tabular" style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-gold)' }}>
                    Total: {finalKm.toFixed(2)} km
                  </span>
                </div>
                <input
                  id="oneday-local-sightseeing-km"
                  type="number"
                  min="0"
                  step="0.5"
                  className="input-field tabular"
                  placeholder="0"
                  value={store.localSightseeingKm ? String(store.localSightseeingKm) : ''}
                  onChange={(e) => {
                    const res = store.setLocalSightseeingKm(e.target.value);
                    setValidationMsg(res && !res.ok ? res.error : '');
                  }}
                />
              </div>

              <div style={{ paddingTop: '8px', borderTop: '1px solid var(--border-subtle)' }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '6px', marginBottom: '5px' }}>
                  <label className="label-text" htmlFor="oneday-total-km-override" style={{ marginBottom: 0 }}>
                    TOTAL JOURNEY DISTANCE (KM) — Independent Manual Override
                  </label>
                  <DistanceBadge source={isTotalOverridden ? 'TOTAL_OVERRIDE' : distSummary.distanceMode} />
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center' }}>
                  <input
                    id="oneday-total-km-override"
                    type="number"
                    min="0"
                    step="0.5"
                    className="input-field tabular"
                    style={{ flex: '1 1 140px', fontWeight: 700 }}
                    placeholder={`Auto + sightseeing: ${distSummary.combinedCoverageKm.toFixed(2)} km`}
                    value={store.manualTotalKmOverride !== null ? String(store.manualTotalKmOverride) : ''}
                    onChange={(e) => {
                      const raw = e.target.value;
                      if (raw === '') {
                        setValidationMsg('');
                        store.clearManualTotalKmOverride();
                      } else {
                        const res = store.setManualTotalKmOverride(raw);
                        setValidationMsg(res && !res.ok ? res.error : '');
                      }
                    }}
                  />
                  {isTotalOverridden && (
                    <button
                      type="button"
                      className="btn-secondary"
                      style={{ minHeight: '38px', fontSize: '0.76rem', padding: '5px 10px' }}
                      onClick={() => store.clearManualTotalKmOverride()}
                    >
                      Reset to Auto
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          <CustomerInfoCard
            customer={store.customer}
            onChangeField={store.setCustomerField}
            showReturnDate={false}
            maxPassengers={selectedVehicle?.seating_capacity || null}
          />
        </div>

        {/* Right Column */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', minWidth: 0, maxWidth: '100%' }}>
          <TariffPanel
            config={tariffConfig}
            onChangeConfig={store.setTariffOverrides}
            onChangeMethod={store.setTariffMethodOverride}
            onChangeTripDays={store.setTripDays}
            onChangeBataDays={store.setBataDays}
            onChangeIncludedKmScope={store.setIncludedKmScope}
            onChangeDriverBataMode={store.setDriverBataMode}
            onChangeManualBataTotal={store.setManualDriverBataTotal}
            onResetDefaults={store.resetTariffOverrides}
            vehicleName={effectiveVehicleName}
            actualKm={finalKm}
            additionalCharges={store.additionalCharges}
            onChangeAdditionalCharges={store.setAdditionalCharges}
            onAddCustomExpense={store.addCustomExpense}
            onUpdateCustomExpense={store.updateCustomExpense}
            onRemoveCustomExpense={store.removeCustomExpense}
            expensesTitle="Trip Expenses & Additional Charges (₹)"
            showTripDays={true}
            daysLabel="Number of Rental Days"
          />

          <div id="oneday-summary" className="card-highlight" style={{ scrollMarginTop: '76px' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px', marginBottom: '12px' }}>
              <div>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>Quotation Summary</div>
                <div style={{ fontSize: '1.06rem', fontWeight: 800, color: 'var(--text-heading)' }}>{effectiveVehicleName}</div>
              </div>
              <MethodBadge tariffMethod={calc.tariff_method} />
            </div>

            {routeSequenceList.length > 0 && (
              <div className="print-only card-inset" style={{ marginBottom: '10px', fontSize: '0.82rem' }}>
                <strong>Itinerary:</strong> {routeSequenceList.map((s) => s.name).join(' → ')}
              </div>
            )}

            <div className="card-inset" style={{ display: 'flex', flexDirection: 'column', gap: '5px', fontSize: '0.82rem', marginBottom: '12px' }}>
              <div style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: '2px' }}>
                Expense &amp; Tariff Breakdown
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}><span style={{ color: 'var(--text-secondary)' }}>Method</span><strong>{calc.tariff_method === 'km_wise' ? 'Kilometer-Based' : 'Day-Rent-Based'}</strong></div>
              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}><span style={{ color: 'var(--text-secondary)' }}>Total Distance</span><strong className="tabular">{calc.total_distance_km.toFixed(2)} km</strong></div>
              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}><span style={{ color: 'var(--text-secondary)' }}>Rental / Trip Days</span><strong className="tabular">{calc.chargeable_days}</strong></div>
              {calc.tariff_method === 'km_wise' ? (
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}><span style={{ color: 'var(--text-secondary)' }}>Distance Charge ({calc.total_distance_km.toFixed(2)} km × ₹{calc.km_rate})</span><strong className="tabular">₹{formatINR(calc.base_rental)}</strong></div>
              ) : (
                <>
                  <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}><span style={{ color: 'var(--text-secondary)' }}>Base Rental ({calc.chargeable_days} day(s))</span><strong className="tabular">₹{formatINR(calc.base_rental)}</strong></div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}><span style={{ color: 'var(--text-secondary)' }}>Included KM ({calc.included_km_scope === 'per_trip' ? 'Entire Trip' : 'Per Day'})</span><strong className="tabular">{calc.included_distance_km.toFixed(2)} km</strong></div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}><span style={{ color: 'var(--text-secondary)' }}>Extra KM</span><strong className="tabular">{calc.extra_distance_km.toFixed(2)} km</strong></div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}><span style={{ color: 'var(--text-secondary)' }}>Extra KM Charges</span><strong className="tabular">₹{formatINR(calc.extra_km_charge)}</strong></div>
                </>
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}><span style={{ color: 'var(--text-secondary)' }}>Driver Batta {calc.driver_bata_mode === 'total' ? '(Manual Total)' : `(${calc.bata_days} day(s))`}</span><strong className="tabular">₹{formatINR(calc.driver_bata_total)}</strong></div>
              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}><span style={{ color: 'var(--text-secondary)' }}>Toll</span><strong className="tabular">₹{formatINR(calc.additional_charges?.toll)}</strong></div>
              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}><span style={{ color: 'var(--text-secondary)' }}>Parking</span><strong className="tabular">₹{formatINR(calc.additional_charges?.parking)}</strong></div>
              {Number(calc.additional_charges?.other) > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}><span style={{ color: 'var(--text-secondary)' }}>{calc.additional_charges?.other_label || 'Other Expenses'}</span><strong className="tabular">₹{formatINR(calc.additional_charges?.other)}</strong></div>
              )}
              {customExpenses.map((ex) => (
                <div key={`sum-exp-${ex.id}`} style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}>
                  <span style={{ color: 'var(--text-secondary)' }}>{ex.label}</span>
                  <strong className="tabular">₹{formatINR(ex.amount)}</strong>
                </div>
              ))}
              {calc.night_charge > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}><span style={{ color: 'var(--text-secondary)' }}>Night Charge</span><strong className="tabular">₹{formatINR(calc.night_charge)}</strong></div>
              )}
              {calc.discount_amount > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}><span style={{ color: 'var(--accent-emerald)' }}>Discount</span><strong className="tabular" style={{ color: 'var(--accent-emerald)' }}>−₹{formatINR(calc.discount_amount)}</strong></div>
              )}
              <div className="no-print" style={{ height: '1px', background: 'var(--border-subtle)', margin: '4px 0' }} />
              <div className="no-print" style={{ fontSize: '0.73rem', color: 'var(--text-muted)', lineHeight: 1.4 }}>{calc.formula}</div>
            </div>

            <div className="print-grand-total">
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '8px',
                  padding: '12px 14px',
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--accent-gold-subtle)',
                  border: '1px solid var(--accent-gold-border)',
                  marginBottom: '12px',
                }}
              >
                <div>
                  <div style={{ fontSize: '0.73rem', fontWeight: 700, color: 'var(--text-gold)' }}>FINAL ESTIMATED AMOUNT</div>
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Exact integer-paise calculation</div>
                </div>
                <div className="tabular" style={{ fontSize: '1.6rem', fontWeight: 800, color: 'var(--text-heading)', fontFamily: 'var(--font-heading)' }}>
                  ₹{formatINR(calc.final_amount)}
                </div>
              </div>

              <div className="print-only" style={{ fontSize: '8pt', color: '#475569' }}>
                <strong>Terms:</strong> {company.terms}
              </div>
            </div>

            <div className="no-print" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <button type="button" className="btn-primary" style={{ width: '100%' }} onClick={handleSaveToHistory}>
                <BookmarkPlus size={15} /> Save to Session History
              </button>
              <button type="button" className="btn-secondary" style={{ width: '100%' }} onClick={() => setShowPreview(true)}>
                <Eye size={15} /> Preview Quotation
              </button>
              <div className="grid-form-2">
                <button type="button" className="btn-secondary" onClick={handleDownloadPdf} disabled={isDownloadingPdf}>
                  {isDownloadingPdf ? <Loader2 size={14} className="spin" /> : <FileDown size={14} />}
                  Download PDF
                </button>
                <button type="button" className="btn-secondary" onClick={() => window.print()}>
                  <Printer size={14} /> Print
                </button>
                <button type="button" className="btn-secondary" onClick={handleCopyWhatsApp}>
                  {isCopied ? <Check size={14} color="var(--accent-emerald)" /> : <Copy size={14} />}
                  {isCopied ? 'Copied!' : 'Copy WhatsApp'}
                </button>
                <button type="button" className="btn-secondary" onClick={handleOpenWhatsApp}>
                  <MessageCircle size={14} color="var(--accent-emerald)" /> WhatsApp
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <QuotationPreviewModal
        open={showPreview}
        payload={buildExportPayload()}
        onClose={() => setShowPreview(false)}
        onDownloadPdf={handleDownloadPdf}
        onPrint={() => window.print()}
        onCopyWhatsApp={handleCopyWhatsApp}
        onOpenWhatsApp={handleOpenWhatsApp}
        isDownloadingPdf={isDownloadingPdf}
        isCopied={isCopied}
      />

      <div className="sticky-mobile-total no-print" role="region" aria-label="Trip total summary">
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: '0.67rem', color: 'var(--text-muted)', fontWeight: 700, textTransform: 'uppercase' }}>
            {finalKm.toFixed(1)} km{isTotalOverridden ? ' • Override' : ''}
          </div>
          <div className="tabular" style={{ fontSize: '1.08rem', fontWeight: 800, color: 'var(--text-heading)', lineHeight: 1.2 }}>
            ₹{formatINR(calc.final_amount)}
          </div>
        </div>
        <button type="button" className="btn-primary" style={{ minHeight: '38px', padding: '6px 14px', fontSize: '0.8rem', flexShrink: 0 }} onClick={scrollToSummary}>
          Breakdown
        </button>
      </div>

      <ConfirmModal
        open={Boolean(pendingRemoveStop)}
        title="Remove Location"
        message={`Remove "${pendingRemoveStop?.name}" from this trip?`}
        confirmLabel="Remove"
        onCancel={() => setPendingRemoveStop(null)}
        onConfirm={() => {
          if (pendingRemoveStop) {
            if (editingStopId === pendingRemoveStop.id) setEditingStopId(null);
            store.removeStop(pendingRemoveStop.id);
          }
          setManualDrafts({});
          setPendingRemoveStop(null);
          setOptSuggestion(null);
        }}
      />

      <ConfirmModal
        open={confirmResetOpen}
        title="Reset Route"
        message="Clear all locations, leg overrides, sightseeing KM, and total distance override?"
        confirmLabel="Reset Route"
        onCancel={() => setConfirmResetOpen(false)}
        onConfirm={() => {
          store.resetRoute();
          setManualDrafts({});
          setEditingStopId(null);
          setOptSuggestion(null);
          setValidationMsg('');
          setConfirmResetOpen(false);
          flashNotice('Route cleared.');
        }}
      />
    </div>
  );
}
