import React, { useState } from 'react';
import {
  ArrowRight,
  Repeat,
  Trash2,
  MoveUp,
  MoveDown,
  FileDown,
  Copy,
  Printer,
  Check,
  Loader2,
  AlertCircle,
  BookmarkPlus,
  RefreshCw,
  MessageCircle,
  Eye,
  Edit2,
  RotateCcw,
  Compass,
} from 'lucide-react';
import { useLocalSightseeingStore } from '../../../store/useLocalSightseeingStore';
import { useSettingsStore } from '../../../store/useSettingsStore';
import { useSessionHistoryStore } from '../../../store/useSessionHistoryStore';
import LocationInput from '../../common/LocationInput';
import VehicleSelect from '../../common/VehicleSelect';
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
  formatKm,
  getWhatsAppText,
  openWhatsAppShare,
} from '../../../services/exportService';

/**
 * Completely independent Local Sightseeing calculator module.
 * Isolated state (useLocalSightseeingStore) — never modifies or mixes with
 * One-Day Trip or Multi-Day Tour calculations.
 */
export default function LocalSightseeingCalculator() {
  const store = useLocalSightseeingStore();
  const company = useSettingsStore((s) => s.company);
  const addHistoryEntry = useSessionHistoryStore((s) => s.addEntry);

  const effectiveVehicleName = store.vehicleName.trim() || 'Vehicle';
  const { config: tariffConfig, result: calc, finalKm, isTotalOverridden } = store.getCalculation();

  const [validationMsg, setValidationMsg] = useState('');
  const [notice, setNotice] = useState('');
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const [isCopied, setIsCopied] = useState(false);
  const [pendingRemoveStop, setPendingRemoveStop] = useState(null);
  const [editingStopId, setEditingStopId] = useState(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [manualDrafts, setManualDrafts] = useState({});
  const [showPreview, setShowPreview] = useState(false);

  const flashNotice = (msg) => {
    setNotice(msg);
    setTimeout(() => setNotice(''), 3200);
  };

  const handleAddStop = (loc) => {
    const res = store.addStop(loc);
    if (!res.ok) setValidationMsg(res.error);
    else setValidationMsg('');
  };

  const handleUpdateStop = (stopId, loc) => {
    const res = store.updateStop(stopId, loc);
    if (!res.ok) setValidationMsg(res.error);
    else {
      setValidationMsg('');
      setEditingStopId(null);
      setManualDrafts({});
      flashNotice(`Updated stop to "${loc.name}".`);
    }
  };

  const handleApplyManualKm = (legKey) => {
    const raw = manualDrafts[legKey];
    if (raw === undefined) return;
    const res = store.setManualLegKm(legKey, raw);
    if (!res.ok) setValidationMsg(res.error);
    else {
      setValidationMsg('');
      if (raw === '') {
        setManualDrafts((prev) => {
          const next = { ...prev };
          delete next[legKey];
          return next;
        });
      }
    }
  };

  const buildExportPayload = () => ({
    title: store.tripName.trim() || 'Local Sightseeing Quotation',
    vehicle_name: effectiveVehicleName,
    tour_type: 'local_sightseeing',
    is_multiday: false,
    total_km: calc.total_distance_km,
    total_cost: calc.final_amount,
    customer: {
      ...store.customer,
      passengers: store.customer.passengers ? parseInt(store.customer.passengers, 10) || null : null,
    },
    company,
    details: {
      tour_type: 'local_sightseeing',
      stops: store.stops.map((s) => ({ name: s.name })),
      includeReturn: Boolean(store.includeReturn),
      total_coverage_km: calc.total_distance_km,
      calculation: {
        tariff_method: calc.tariff_method,
        method_label: calc.method_label,
        chargeable_days: calc.chargeable_days,
        bata_days: calc.bata_days,
        total_distance_km: calc.total_distance_km,
        day_rent_per_day: calc.day_rent_per_day,
        km_rate: calc.km_rate,
        fuel_cost_per_km: calc.fuel_cost_per_km,
        driver_bata_mode: calc.driver_bata_mode,
        driver_bata_per_day: calc.driver_bata_per_day,
        manual_driver_bata_total: calc.manual_driver_bata_total,
        base_rental: calc.base_rental,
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
      flashNotice('Local Sightseeing WhatsApp text copied!');
      setTimeout(() => setIsCopied(false), 2500);
    } catch {
      flashNotice('Clipboard blocked — use Open WhatsApp.');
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
      flashNotice(res.source === 'backend' ? 'Local Sightseeing PDF downloaded (ReportLab).' : 'Local Sightseeing PDF downloaded (client fallback).');
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  const handleSaveToHistory = () => {
    addHistoryEntry({
      type: 'local_sightseeing',
      title: store.tripName.trim() || 'Local Sightseeing',
      vehicleName: effectiveVehicleName,
      totalKm: calc.total_distance_km,
      totalCost: calc.final_amount,
      daysCount: calc.chargeable_days,
      methodLabel: calc.tariff_method === 'km_wise' ? 'Kilometre Basis' : 'Day Rent Basis',
      hasRoutingError: store.hasRoutingError,
      snapshot: {
        title: store.tripName.trim(),
        vehicleName: store.vehicleName,
        stops: store.stops,
        includeReturn: store.includeReturn,
        manualOverrides: store.manualOverrides,
        manualTotalKmOverride: store.manualTotalKmOverride,
        legs: store.legs,
        totalKm: store.totalKm,
        totalDurationMin: store.totalDurationMin,
        routeSource: store.routeSource,
        hasRoutingError: store.hasRoutingError,
        tariffMethod: store.tariffMethod,
        rates: store.rates,
        tripDays: store.tripDays,
        bataDays: store.bataDays,
        driverBataMode: store.driverBataMode,
        manualDriverBataTotal: store.manualDriverBataTotal,
        additionalCharges: store.additionalCharges,
        customer: store.customer,
      },
      exportPayload: buildExportPayload(),
    });
    flashNotice('Local Sightseeing saved to Session History.');
  };

  const charges = calc.additional_charges || {};
  const routeSequence =
    store.includeReturn && store.stops.length >= 2 ? [...store.stops, store.stops[0]] : store.stops;

  return (
    <div className="page-wrapper">
      <PrintableQuotationHeader
        title={store.tripName.trim() || 'Local Sightseeing Quotation'}
        vehicleName={effectiveVehicleName}
        customer={store.customer}
        tourType="Local Sightseeing"
      />

      {/* Header Row */}
      <div className="no-print" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: '12px', marginBottom: '14px' }}>
        <div style={{ flex: '1 1 240px', minWidth: 0 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px', marginBottom: '6px' }}>
            <span className="badge badge-live">
              <Compass size={12} /> Local Sightseeing (Independent Module)
            </span>
            {isTotalOverridden ? <DistanceBadge source="TOTAL_OVERRIDE" /> : store.routeSource && <DistanceBadge source={store.routeSource} />}
          </div>
          <label className="label-text" htmlFor="ls-trip-name">Sightseeing Title</label>
          <input
            id="ls-trip-name"
            type="text"
            className="input-field"
            placeholder="e.g. Madurai Local Temple Tour (optional)"
            value={store.tripName}
            onChange={(e) => store.setTripName(e.target.value)}
            style={{ fontWeight: 700 }}
          />
        </div>

        <div style={{ flex: '1 1 240px', minWidth: 0 }}>
          <VehicleSelect
            inputId="ls-vehicle-select"
            label="Vehicle Name (No Capacity / Manual Rates)"
            value={store.vehicleName}
            onChange={store.setVehicleName}
          />
        </div>
      </div>

      {notice && <div className="alert-bar alert-success no-print" role="status"><Check size={16} /> <span>{notice}</span></div>}
      {validationMsg && <div className="alert-bar alert-error no-print" role="alert"><AlertCircle size={16} /> <span>{validationMsg}</span></div>}
      {store.distanceError && <div className="alert-bar alert-warn no-print" role="alert"><AlertCircle size={16} /> <span>{store.distanceError}</span></div>}

      <div className="grid-2col-calc">
        {/* Left Column: Locations & Distances */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', minWidth: 0 }}>
          <div className="card no-print">
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
              <h2 style={{ fontSize: '0.98rem', fontWeight: 700 }}>Starting &amp; Sightseeing Locations</h2>
              {store.stops.length > 0 && (
                <button type="button" className="btn-secondary" style={{ minHeight: '32px', padding: '4px 10px', fontSize: '0.75rem', color: 'var(--accent-rose)' }} onClick={() => setConfirmResetOpen(true)}>
                  <RotateCcw size={13} /> Clear Route
                </button>
              )}
            </div>

            {store.stops.length === 0 ? (
              <div className="card-inset" style={{ textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.84rem', marginBottom: '12px' }}>
                Select starting and sightseeing points from Tamil Nadu / Kerala or enter custom locations.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '7px', marginBottom: '12px' }}>
                {store.stops.map((stop, idx) => {
                  const isStart = idx === 0;
                  const isEditing = editingStopId === stop.id;
                  return (
                    <div key={stop.id} style={{ padding: '9px 10px', borderRadius: 'var(--radius-md)', background: 'var(--bg-surface-elevated)', border: isEditing ? '1px solid var(--accent-gold)' : '1px solid var(--border-subtle)' }}>
                      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: '1 1 150px', minWidth: 0 }}>
                          <span style={{ width: '24px', height: '24px', borderRadius: '50%', background: isStart ? 'var(--accent-gold)' : 'var(--accent-cyan)', color: '#fff', fontSize: '0.74rem', fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                            {idx + 1}
                          </span>
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontSize: '0.86rem', fontWeight: 600, wordBreak: 'break-word' }}>{stop.name}</div>
                            <div style={{ fontSize: '0.69rem', color: 'var(--text-muted)' }}>
                              {isStart ? 'Starting Location' : `Sightseeing Stop #${idx}`}
                              {stop.lat == null ? ' • Enter manual KM' : ''}
                            </div>
                          </div>
                        </div>
                        <div style={{ display: 'flex', gap: '3px', marginLeft: 'auto' }}>
                          <button type="button" className="btn-icon" onClick={() => setEditingStopId(isEditing ? null : stop.id)} aria-label={`Edit ${stop.name}`}><Edit2 size={13} /></button>
                          <button type="button" className="btn-icon" disabled={idx === 0} onClick={() => { setEditingStopId(null); store.reorderStops(idx, idx - 1); }} aria-label={`Move ${stop.name} up`}><MoveUp size={13} /></button>
                          <button type="button" className="btn-icon" disabled={idx === store.stops.length - 1} onClick={() => { setEditingStopId(null); store.reorderStops(idx, idx + 1); }} aria-label={`Move ${stop.name} down`}><MoveDown size={13} /></button>
                          <button type="button" className="btn-icon" style={{ color: 'var(--accent-rose)' }} onClick={() => setPendingRemoveStop(stop)} aria-label={`Remove ${stop.name}`}><Trash2 size={13} /></button>
                        </div>
                      </div>
                      {isEditing && (
                        <div style={{ marginTop: '9px', paddingTop: '9px', borderTop: '1px solid var(--border-subtle)' }}>
                          <LocationInput inputId={`ls-edit-${stop.id}`} label={`Edit "${stop.name}"`} initialQuery={stop.name} submitLabel="Save" onSelectLocation={(loc) => handleUpdateStop(stop.id, loc)} />
                          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '6px' }}>
                            <button type="button" className="btn-secondary" style={{ minHeight: '30px', fontSize: '0.75rem' }} onClick={() => setEditingStopId(null)}>Cancel</button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            <LocationInput inputId="ls-add-stop" label={store.stops.length === 0 ? 'Add Starting Location' : 'Add Sightseeing Location'} onSelectLocation={handleAddStop} />

            <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '11px', padding: '9px 11px', borderRadius: 'var(--radius-md)', background: 'var(--card-inner-bg)', border: '1px solid var(--border-subtle)', fontSize: '0.82rem', cursor: 'pointer' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '7px', fontWeight: 600 }}>
                <Repeat size={14} color="var(--accent-gold)" /> Return to starting location
              </span>
              <input type="checkbox" checked={store.includeReturn} onChange={(e) => store.setIncludeReturn(e.target.checked)} style={{ width: '17px', height: '17px', accentColor: 'var(--accent-gold)' }} />
            </label>

            {routeSequence.length >= 2 && (
              <div className="route-sequence" style={{ marginTop: '10px' }}>
                {routeSequence.map((st, idx) => (
                  <React.Fragment key={`${st.id}-${idx}`}>
                    <span className="route-pill">{st.name}</span>
                    {idx < routeSequence.length - 1 && <ArrowRight size={12} color="var(--text-muted)" />}
                  </React.Fragment>
                ))}
              </div>
            )}
          </div>

          {/* Manual Local Sightseeing KM + Optional Auto Route Legs */}
          <div className="card no-print">
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
              <h2 style={{ fontSize: '0.96rem', fontWeight: 700 }}>Local Sightseeing Distance (KM)</h2>
              <button type="button" className="btn-secondary" style={{ minHeight: '32px', padding: '4px 10px', fontSize: '0.75rem' }} disabled={store.isCalculatingDistance || store.stops.length < 2} onClick={() => store.calculateDistances()}>
                <RefreshCw size={12} className={store.isCalculatingDistance ? 'spin' : undefined} /> Auto Calculate
              </button>
            </div>

            <div className="card-inset" style={{ marginBottom: '12px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px', marginBottom: '5px', flexWrap: 'wrap' }}>
                <label className="label-text" htmlFor="ls-total-km-override" style={{ marginBottom: 0 }}>
                  Manual Local Sightseeing KM (Authoritative when entered)
                </label>
                {isTotalOverridden && (
                  <button type="button" style={{ fontSize: '0.71rem', color: 'var(--text-gold)', fontWeight: 700 }} onClick={() => store.clearManualTotalKmOverride()}>
                    Use auto ({formatKm(store.totalKm)} km)
                  </button>
                )}
              </div>
              <input
                id="ls-total-km-override"
                type="number"
                min="0"
                step="0.5"
                className="input-field tabular"
                placeholder={`Auto sum: ${formatKm(store.totalKm)} km — enter manual KM anytime`}
                value={store.manualTotalKmOverride ?? ''}
                onChange={(e) => {
                  const res = store.setManualTotalKmOverride(e.target.value);
                  if (res && !res.ok) setValidationMsg(res.error);
                  else setValidationMsg('');
                }}
              />
            </div>

            {store.legs.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
                {store.legs.map((leg) => (
                  <div key={leg.leg_key} className="card-inset" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '8px', fontSize: '0.8rem' }}>
                    <div style={{ minWidth: 0, flex: '1 1 160px' }}>
                      <div style={{ fontWeight: 600 }}>{leg.from} → {leg.to}</div>
                      <div style={{ display: 'flex', gap: '6px', alignItems: 'center', marginTop: '2px' }}>
                        <span className="tabular">{leg.success ? `${formatKm(leg.distance_km)} km` : '—'}</span>
                        <DistanceBadge source={leg.source} />
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: '4px', alignItems: 'center' }}>
                      <input
                        type="number"
                        min="0"
                        step="0.5"
                        className="input-field tabular"
                        style={{ width: '80px', minHeight: '32px', fontSize: '0.78rem' }}
                        placeholder="KM"
                        value={manualDrafts[leg.leg_key] ?? store.manualOverrides[leg.leg_key] ?? ''}
                        onChange={(e) => setManualDrafts((prev) => ({ ...prev, [leg.leg_key]: e.target.value }))}
                      />
                      <button type="button" className="btn-secondary" style={{ minHeight: '32px', padding: '0 8px', fontSize: '0.72rem' }} onClick={() => handleApplyManualKm(leg.leg_key)}>Set</button>
                      <button type="button" className="btn-icon" style={{ width: '32px', height: '32px' }} title="Recalculate leg" disabled={store.recalculatingLegKey === leg.leg_key} onClick={() => store.recalculateLeg(leg.leg_key)}>
                        {store.recalculatingLegKey === leg.leg_key ? <Loader2 size={12} className="spin" /> : <RefreshCw size={12} />}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <CustomerInfoCard customer={store.customer} onChangeField={store.setCustomerField} showReturnDate={false} />
        </div>

        {/* Right Column: Manual Tariff Panel + Breakdown Summary */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', minWidth: 0 }}>
          <TariffPanel
            title="Local Sightseeing Tariff (Manual Rates)"
            config={tariffConfig}
            onChangeConfig={store.setRates}
            onChangeMethod={store.setTariffMethod}
            onChangeTripDays={store.setTripDays}
            onChangeBataDays={store.setBataDays}
            onChangeDriverBataMode={store.setDriverBataMode}
            onChangeManualBataTotal={store.setManualDriverBataTotal}
            onResetDefaults={store.resetTariffRates}
            vehicleName={effectiveVehicleName}
            actualKm={finalKm}
            additionalCharges={store.additionalCharges}
            onChangeAdditionalCharges={store.setAdditionalCharges}
            onAddCustomExpense={store.addCustomExpense}
            onUpdateCustomExpense={store.updateCustomExpense}
            onRemoveCustomExpense={store.removeCustomExpense}
          />

          <div id="ls-summary" className="card card-highlight">
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
              <div>
                <div className="label-text" style={{ marginBottom: '2px' }}>Local Sightseeing Summary</div>
                <h2 style={{ fontSize: '1.06rem', fontWeight: 800 }}>{effectiveVehicleName}</h2>
              </div>
              <MethodBadge tariffMethod={calc.tariff_method} />
            </div>

            <div className="card-inset" style={{ display: 'flex', flexDirection: 'column', gap: '5px', fontSize: '0.82rem', marginBottom: '12px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Total Local KM</span><strong className="tabular">{formatKm(calc.total_distance_km)} km</strong></div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Days</span><strong className="tabular">{calc.chargeable_days} day(s)</strong></div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>{calc.tariff_method === 'km_wise' ? 'Distance Charges (KM × Rate)' : 'Day Rent (Days × Rent)'}</span>
                <strong className="tabular">₹{formatINR(calc.base_rental)}</strong>
              </div>
              {calc.tariff_method === 'day_rent_fuel' && (
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Fuel Charges (KM × Fuel Rate)</span>
                  <strong className="tabular">₹{formatINR(calc.fuel_charge)}</strong>
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Driver Batta {calc.driver_bata_mode === 'total' ? '(Manual Total)' : `(${calc.bata_days} day(s))`}</span>
                <strong className="tabular">₹{formatINR(calc.driver_bata_total)}</strong>
              </div>
              {Number(charges.additional) > 0 && <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Additional Charges</span><strong className="tabular">₹{formatINR(charges.additional)}</strong></div>}
              {Number(charges.toll) > 0 && <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Toll</span><strong className="tabular">₹{formatINR(charges.toll)}</strong></div>}
              {Number(charges.parking) > 0 && <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Parking</span><strong className="tabular">₹{formatINR(charges.parking)}</strong></div>}
              {Number(charges.other) > 0 && <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>{charges.other_label || 'Other Expenses'}</span><strong className="tabular">₹{formatINR(charges.other)}</strong></div>}
              {(charges.custom_expenses || []).filter((it) => Number(it.amount) > 0).map((it) => (
                <div key={it.id} style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>{it.label}</span>
                  <strong className="tabular">₹{formatINR(it.amount)}</strong>
                </div>
              ))}
              {Number(calc.night_charge) > 0 && <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Night Charge</span><strong className="tabular">₹{formatINR(calc.night_charge)}</strong></div>}
              {Number(calc.discount_amount) > 0 && <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--accent-emerald)' }}><span>Discount</span><strong className="tabular">−₹{formatINR(calc.discount_amount)}</strong></div>}
            </div>

            <div className="print-grand-total">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', padding: '12px 14px', borderRadius: 'var(--radius-md)', background: 'var(--accent-gold-subtle)', border: '1.5px solid var(--accent-gold)', marginBottom: '10px' }}>
                <div>
                  <div style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-gold)' }}>Local Sightseeing Total</div>
                  <div style={{ fontSize: '0.71rem', color: 'var(--text-muted)' }}>Independent quotation</div>
                </div>
                <div className="tabular" style={{ fontSize: 'clamp(1.25rem, 5vw, 1.55rem)', fontWeight: 800, color: 'var(--text-heading)' }}>
                  ₹{formatINR(calc.final_amount)}
                </div>
              </div>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginBottom: '10px' }}>
                <strong>Formula:</strong> {calc.formula}
              </div>
            </div>

            <div className="no-print" style={{ display: 'flex', flexWrap: 'wrap', gap: '7px' }}>
              <button type="button" className="btn-primary" style={{ flex: '1 1 130px' }} onClick={() => setShowPreview(true)}>
                <Eye size={14} /> Preview
              </button>
              <button type="button" className="btn-secondary" style={{ flex: '1 1 130px' }} onClick={handleDownloadPdf} disabled={isDownloadingPdf}>
                {isDownloadingPdf ? <Loader2 size={14} className="spin" /> : <FileDown size={14} />} PDF Export
              </button>
              <button type="button" className="btn-secondary" style={{ flex: '1 1 100px' }} onClick={() => window.print()}>
                <Printer size={14} /> Print
              </button>
              <button type="button" className="btn-secondary" style={{ flex: '1 1 120px' }} onClick={handleCopyWhatsApp}>
                {isCopied ? <Check size={14} color="var(--accent-emerald)" /> : <Copy size={14} />} {isCopied ? 'Copied' : 'Copy Text'}
              </button>
              <button type="button" className="btn-secondary" style={{ flex: '1 1 120px' }} onClick={handleOpenWhatsApp}>
                <MessageCircle size={14} color="var(--accent-emerald)" /> WhatsApp
              </button>
              <button type="button" className="btn-secondary" style={{ flex: '1 1 140px' }} onClick={handleSaveToHistory}>
                <BookmarkPlus size={14} /> Save Quote
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Sticky Mobile Total Bar */}
      <div className="mobile-sticky-total no-print">
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: '0.67rem', color: 'var(--text-muted)', fontWeight: 700, textTransform: 'uppercase' }}>
            {formatKm(calc.total_distance_km)} km • Local
          </div>
          <div className="tabular" style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--text-heading)' }}>
            ₹{formatINR(calc.final_amount)}
          </div>
        </div>
        <button type="button" className="btn-primary" style={{ minHeight: '38px', padding: '0 14px', fontSize: '0.8rem' }} onClick={() => document.getElementById('ls-summary')?.scrollIntoView({ behavior: 'smooth' })}>
          Breakdown
        </button>
      </div>

      <QuotationPreviewModal
        open={showPreview}
        payload={buildExportPayload()}
        onClose={() => setShowPreview(false)}
        onDownloadPdf={handleDownloadPdf}
        onPrint={() => { setShowPreview(false); setTimeout(() => window.print(), 120); }}
        onCopyWhatsApp={handleCopyWhatsApp}
        onOpenWhatsApp={handleOpenWhatsApp}
        isDownloadingPdf={isDownloadingPdf}
        isCopied={isCopied}
      />

      <ConfirmModal
        open={Boolean(pendingRemoveStop)}
        title="Remove Location"
        message={`Remove "${pendingRemoveStop?.name}" from Local Sightseeing?`}
        confirmLabel="Remove"
        onCancel={() => setPendingRemoveStop(null)}
        onConfirm={() => { if (pendingRemoveStop) store.removeStop(pendingRemoveStop.id); setPendingRemoveStop(null); }}
      />

      <ConfirmModal
        open={confirmResetOpen}
        title="Clear Local Sightseeing Route"
        message="Remove all stops and manual distances from Local Sightseeing?"
        confirmLabel="Clear Route"
        onCancel={() => setConfirmResetOpen(false)}
        onConfirm={() => { store.resetRoute(); setManualDrafts({}); setConfirmResetOpen(false); }}
      />
    </div>
  );
}
