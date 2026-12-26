import React, { useState } from 'react';
import {
  Plus,
  Copy,
  Trash2,
  Car,
  MoveUp,
  MoveDown,
  ArrowLeft,
  ArrowRight,
  BedDouble,
  FileDown,
  Printer,
  MessageCircle,
  BookmarkPlus,
  Check,
  Loader2,
  List,
  RefreshCw,
  AlertCircle,
  Repeat,
  Eye,
  Edit2,
  CalendarDays,
} from 'lucide-react';
import { useMultiDayStore, EMPTY_CHARGES } from '../../../store/useMultiDayStore';
import { useVehicleStore } from '../../../store/useVehicleStore';
import { useSettingsStore } from '../../../store/useSettingsStore';
import { useSessionHistoryStore } from '../../../store/useSessionHistoryStore';
import LocationInput from '../../common/LocationInput';
import TariffPanel from '../../common/TariffPanel';
import CustomerInfoCard from '../../common/CustomerInfoCard';
import PrintableQuotationHeader from '../../common/PrintableQuotationHeader';
import QuotationPreviewModal from '../../common/QuotationPreviewModal';
import DistanceBadge from '../../common/DistanceBadge';
import { getMethodShortLabel } from '../../../store/pricingEngine';
import ConfirmModal from '../../common/ConfirmModal';
import { parseNonNeg } from '../../../utils/validators';
import {
  downloadQuotationPdf,
  formatINR,
  formatKm,
  getWhatsAppText,
  openWhatsAppShare,
} from '../../../services/exportService';

export default function MultiDayCalculator() {
  const store = useMultiDayStore();
  const { vehicles, selectVehicle, getSelectedVehicle } = useVehicleStore();
  const company = useSettingsStore((s) => s.company);
  const addHistoryEntry = useSessionHistoryStore((s) => s.addEntry);

  const selectedVehicle = getSelectedVehicle();
  const activeVehicles = vehicles.filter((v) => v.is_active);
  const tourVehicleName = store.vehicleName.trim() || selectedVehicle?.name || 'Custom Vehicle';

  const tourTotals = store.getTourTotals(selectedVehicle?.tariff, tourVehicleName);

  // Resolve active day strictly by stable unique ID (never array index!)
  const currentDay =
    store.days.find((d) => d.id === store.activeDayId) || store.days[0] || null;
  const currentDayPos = currentDay
    ? store.days.findIndex((d) => d.id === currentDay.id)
    : -1;
  const currentDayCalc = currentDay
    ? tourTotals.days.find((d) => d.id === currentDay.id) || null
    : null;

  const [viewItinerary, setViewItinerary] = useState(false);
  const [notice, setNotice] = useState('');
  const [validationMsg, setValidationMsg] = useState('');
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const [isCopied, setIsCopied] = useState(false);
  const [pendingRemoveDay, setPendingRemoveDay] = useState(null);
  const [pendingRemoveStop, setPendingRemoveStop] = useState(null);
  const [editingStopId, setEditingStopId] = useState(null);
  const [manualDrafts, setManualDrafts] = useState({});
  const [newPkgExpLabel, setNewPkgExpLabel] = useState('');
  const [newPkgExpAmount, setNewPkgExpAmount] = useState('');
  const [showPreview, setShowPreview] = useState(false);

  const flashNotice = (msg) => {
    setNotice(msg);
    setTimeout(() => setNotice(''), 3200);
  };

  const buildExportPayload = () => ({
    title: store.tourName.trim() || 'Multi-Day Tour Quotation',
    vehicle_name: tourVehicleName,
    vehicle_type: selectedVehicle?.vehicle_type || '',
    seating_capacity: selectedVehicle?.seating_capacity || null,
    is_multiday: true,
    total_km: tourTotals.total_distance_km,
    total_cost: tourTotals.final_amount,
    customer: {
      ...store.customer,
      passengers: store.customer.passengers ? parseInt(store.customer.passengers, 10) || null : null,
    },
    company,
    details: {
      days: tourTotals.days.map((d) => ({
        day_number: d.day_number,
        title: d.title || `Day ${d.day_number}`,
        vehicle_name: d.vehicle_name || tourVehicleName,
        overnight_halt: d.overnight_halt,
        stops: (d.stops || []).map((s) => ({ name: s.name })),
        includeReturn: Boolean(d.includeReturn),
        tariff_method: d.tariff_method,
        method_label: d.method_label,
        trip_days: d.trip_days,
        bata_days: d.bata_days,
        total_distance_km: d.total_distance_km,
        included_distance_km: d.included_distance_km,
        included_km_scope: d.included_km_scope,
        extra_distance_km: d.extra_distance_km,
        day_rent_per_day: d.day_rent_per_day,
        extra_km_rate: d.extra_km_rate,
        km_rate: d.km_rate,
        fuel_cost_per_km: d.fuel_cost_per_km,
        driver_bata_mode: d.driver_bata_mode,
        driver_bata_per_day: d.driver_bata_per_day,
        manual_driver_bata_total: d.manual_driver_bata_total,
        driver_bata_total: d.driver_bata_total,
        base_rental: d.base_rental,
        extra_km_charge: d.extra_km_charge,
        fuel_charge: d.fuel_charge,
        additional_charges: d.additional_charges,
        night_charge: d.night_charge,
        discount_amount: d.discount_amount,
        final_amount: d.final_amount,
      })),
      summary: {
        days_count: tourTotals.days_count,
        total_segment_days: tourTotals.total_segment_days,
        chargeable_days: tourTotals.chargeable_days,
        total_coverage_km: tourTotals.total_distance_km,
        total_distance_km: tourTotals.total_distance_km,
        included_distance_km: tourTotals.included_distance_km,
        extra_distance_km: tourTotals.extra_distance_km,
        base_rental: tourTotals.base_rental,
        rent_charge_total: tourTotals.rent_charge_total,
        distance_charge_total: tourTotals.distance_charge_total,
        extra_km_charge: tourTotals.extra_km_charge,
        fuel_charge: tourTotals.fuel_charge,
        driver_bata_total: tourTotals.driver_bata_total,
        toll_total: tourTotals.toll_total,
        parking_total: tourTotals.parking_total,
        permit_total: tourTotals.permit_total,
        additional_fee_total: tourTotals.additional_fee_total,
        other_total: tourTotals.other_total,
        custom_expenses_total: tourTotals.custom_expenses_total,
        day_additional_charges_total: tourTotals.day_additional_charges_total,
        combined_additional_charges_total: tourTotals.combined_additional_charges_total,
        package_additional_charges: tourTotals.package_additional_charges,
        night_charge: tourTotals.night_charge,
        discount_amount: tourTotals.discount_amount,
        min_day_adjustment: tourTotals.min_day_adjustment,
        min_day_adjustment_detail: tourTotals.min_day_adjustment_detail,
        additional_charges_total: tourTotals.additional_charges_total,
      },
    },
  });

  const handleCopyWhatsApp = async () => {
    const text = await getWhatsAppText(buildExportPayload());
    try {
      await navigator.clipboard.writeText(text);
      setIsCopied(true);
      flashNotice('Multi-day WhatsApp quotation copied!');
      setTimeout(() => setIsCopied(false), 2500);
    } catch {
      flashNotice('Clipboard blocked — use Open WhatsApp.');
    }
  };

  const handleDownloadPdf = async () => {
    setIsDownloadingPdf(true);
    try {
      const res = await downloadQuotationPdf(buildExportPayload());
      flashNotice(res.source === 'backend' ? 'Multi-day PDF downloaded (ReportLab).' : 'Multi-day PDF downloaded (fallback).');
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  const handleSaveToHistory = () => {
    if (store.days.length === 0) {
      setValidationMsg('Add at least one tour day before saving.');
      return;
    }
    addHistoryEntry({
      type: 'multiday',
      title: store.tourName.trim() || 'Multi-Day Tour',
      vehicleId: selectedVehicle?.id || '',
      vehicleName: tourVehicleName,
      totalKm: tourTotals.total_distance_km,
      totalCost: tourTotals.final_amount,
      daysCount: tourTotals.days_count,
      methodLabel: `${tourTotals.days_count} Day(s) Mixed Package`,
      hasRoutingError: store.days.some((d) => d.hasRoutingError),
      snapshot: {
        title: store.tourName.trim(),
        vehicleName: store.vehicleName,
        days: store.days,
        minBillingDaysOverride: store.minBillingDaysOverride,
        packageAdditionalCharges: store.packageAdditionalCharges,
        packageNightCharge: store.packageNightCharge,
        packageDiscount: store.packageDiscount,
        packageTotalKmOverride: store.packageTotalKmOverride,
        customer: store.customer,
      },
      exportPayload: buildExportPayload(),
    });
    flashNotice('Multi-day tour saved to Session History.');
  };

  const dayConfig = currentDayCalc
    ? {
        tariff_method: currentDayCalc.tariff_method,
        trip_days: currentDayCalc.trip_days,
        bata_days: currentDayCalc.bata_days,
        day_rent: currentDayCalc.day_rent_per_day,
        included_km: currentDayCalc.included_km_per_day,
        included_km_scope: currentDayCalc.included_km_scope || 'per_day',
        extra_km_rate: currentDayCalc.extra_km_rate,
        km_rate: currentDayCalc.km_rate,
        min_km_per_day: currentDayCalc.min_km_per_day,
        fuel_cost_per_km: currentDayCalc.fuel_cost_per_km,
        driver_bata: currentDayCalc.driver_bata_per_day,
        driver_bata_mode: currentDayCalc.driver_bata_mode || 'daily',
        manual_driver_bata_total: currentDayCalc.manual_driver_bata_total ?? 0,
        night_charge: currentDayCalc.night_charge,
        discount: currentDayCalc.discount_amount,
        custom_base_fee: currentDayCalc.custom_base_fee,
        min_billing_days: 1,
        legacy_sub_method: currentDay?.legacySubMethod ?? null,
      }
    : {};

  const clearDayManualDrafts = (dayId) => {
    setManualDrafts((prev) => {
      const next = {};
      Object.entries(prev).forEach(([k, v]) => {
        if (!k.startsWith(`${dayId}:`)) next[k] = v;
      });
      return next;
    });
  };

  const handleAddStopToDay = (loc) => {
    if (!currentDay) return;
    const res = store.addStopToDay(currentDay.id, loc);
    if (res && !res.ok) setValidationMsg(res.error);
    else setValidationMsg('');
  };

  const handleUpdateStopInDay = (stopId, loc) => {
    if (!currentDay) return;
    const res = store.updateStopInDay(currentDay.id, stopId, loc);
    if (res && !res.ok) {
      setValidationMsg(res.error);
    } else {
      setValidationMsg('');
      setEditingStopId(null);
      clearDayManualDrafts(currentDay.id);
      flashNotice(`Updated stop to "${loc.name || loc.display_name}".`);
    }
  };

  const applyManualKm = (legKey) => {
    if (!currentDay) return;
    const draftKey = `${currentDay.id}:${legKey}`;
    const raw = manualDrafts[draftKey];
    if (raw === undefined) return;
    const res = store.setManualLegKmForDay(currentDay.id, legKey, raw);
    if (res && !res.ok) {
      setValidationMsg(res.error);
      return;
    }
    setValidationMsg('');
    if (raw === '') {
      setManualDrafts((prev) => {
        const next = { ...prev };
        delete next[draftKey];
        return next;
      });
    }
  };

  const handleAddPackageExpense = () => {
    const lbl = newPkgExpLabel.trim() || 'Package Expense';
    const amt = parseNonNeg(newPkgExpAmount, 0);
    store.addPackageCustomExpense(lbl, amt);
    setNewPkgExpLabel('');
    setNewPkgExpAmount('');
  };

  const scrollToSummary = () => {
    document.getElementById('multiday-summary')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const hasAnyError = store.days.some((d) => d.hasRoutingError);
  const isCurrentDayCalculating = currentDay ? Boolean(store.calculatingDayIds?.[currentDay.id]) : false;
  const pkgCustomExpenses = store.packageAdditionalCharges?.custom_expenses || [];

  return (
    <div className="page-wrapper has-sticky-total">
      <PrintableQuotationHeader
        title={store.tourName.trim() || 'Multi-Day Tour Quotation'}
        vehicleName={`${tourVehicleName}${selectedVehicle?.seating_capacity ? ` (${selectedVehicle.seating_capacity} Seater)` : ''}`}
        customer={store.customer}
        tourType={`Multi-Day Tour (${store.days.length} Day(s))`}
      />

      {/* Top Bar */}
      <div className="no-print" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: '12px', marginBottom: '14px' }}>
        <div style={{ flex: '1 1 240px', minWidth: 0 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px', marginBottom: '6px' }}>
            <span className="badge badge-purple">Multi-Day Tour Planner</span>
            <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>Unlimited days • Mix KM-Based &amp; Day-Rent freely</span>
          </div>
          <label className="label-text" htmlFor="multiday-title">Tour Package Title</label>
          <input id="multiday-title" type="text" className="input-field" placeholder="Enter tour name (optional)" value={store.tourName} onChange={(e) => store.setTourName(e.target.value)} style={{ fontWeight: 700 }} />
        </div>

        <div style={{ flex: '1 1 240px', minWidth: 0 }}>
          <label className="label-text" htmlFor="multiday-vehicle-name">Default Vehicle (Select Saved or Type Name)</label>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px', minWidth: 0 }}>
            <Car size={17} color="var(--accent-gold)" style={{ flexShrink: 0 }} />
            {activeVehicles.length > 0 && (
              <select
                id="multiday-vehicle"
                aria-label="Select saved tour vehicle"
                className="input-field"
                value={selectedVehicle?.id || ''}
                onChange={(e) => {
                  const id = e.target.value;
                  selectVehicle(id);
                  const found = activeVehicles.find((v) => String(v.id) === String(id));
                  store.setVehicleName(found?.name || '');
                }}
                style={{ fontWeight: 600, flex: '1 1 130px', minWidth: 0 }}
              >
                <option value="">— Custom / Manual —</option>
                {activeVehicles.map((v) => (
                  <option key={v.id} value={v.id}>{v.name} ({v.seating_capacity} Seats)</option>
                ))}
              </select>
            )}
            <input
              id="multiday-vehicle-name"
              type="text"
              className="input-field"
              placeholder="e.g. Tempo Traveller / SUV"
              value={store.vehicleName}
              onChange={(e) => store.setVehicleName(e.target.value)}
              style={{ flex: '1 1 130px', minWidth: 0, fontWeight: 600 }}
            />
          </div>
        </div>
      </div>

      {notice && <div className="alert-bar alert-success no-print" role="status"><Check size={16} style={{ flexShrink: 0, marginTop: '2px' }} /> <span>{notice}</span></div>}
      {validationMsg && (
        <div className="alert-bar alert-error no-print" role="alert">
          <AlertCircle size={16} style={{ flexShrink: 0, marginTop: '2px' }} />
          <span>{validationMsg}</span>
        </div>
      )}
      {currentDay?.distanceError && (
        <div className="alert-bar alert-warn no-print" role="alert">
          <AlertCircle size={16} style={{ flexShrink: 0, marginTop: '2px' }} />
          <span><strong>Day {currentDay.day_number}:</strong> {currentDay.distanceError}</span>
        </div>
      )}

      {/* Day Tabs (strictly keyed by unique day.id!) */}
      <div className="no-print h-scroll-strip" style={{ gap: '7px', paddingBottom: '10px', marginBottom: '12px' }}>
        {store.days.map((day) => {
          const active = !viewItinerary && currentDay?.id === day.id;
          const dc = tourTotals.days.find((d) => d.id === day.id);
          const isOverridden = day.manualTotalKmOverride != null;
          return (
            <button
              key={day.id}
              type="button"
              onClick={() => {
                setViewItinerary(false);
                setEditingStopId(null);
                setValidationMsg('');
                store.setActiveDayId(day.id);
              }}
              aria-current={active ? 'page' : undefined}
              style={{
                padding: '7px 12px',
                borderRadius: 'var(--radius-md)',
                background: active ? 'var(--accent-gold-subtle)' : 'var(--bg-surface)',
                border: active ? '1.5px solid var(--accent-gold)' : '1px solid var(--border-subtle)',
                textAlign: 'left',
                whiteSpace: 'nowrap',
                flexShrink: 0,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '0.8rem', fontWeight: 700, color: active ? 'var(--text-gold)' : 'var(--text-heading)' }}>
                <span>Day {day.day_number}</span>
                {dc && (
                  <span className="badge badge-manual" style={{ fontSize: '0.58rem', padding: '1px 5px' }}>
                    {getMethodShortLabel(dc.tariff_method)}
                  </span>
                )}
                {isOverridden ? <DistanceBadge source="TOTAL_OVERRIDE" /> : (day.routeSource && <DistanceBadge source={day.routeSource} />)}
              </div>
              <div className="tabular" style={{ fontSize: '0.69rem', color: 'var(--text-muted)' }}>
                {dc ? `${formatKm(dc.total_distance_km)} km • ₹${formatINR(dc.final_amount)}` : '0.00 km • ₹0.00'}
              </div>
            </button>
          );
        })}

        <button
          type="button"
          className="btn-primary"
          style={{ flexShrink: 0 }}
          onClick={() => {
            const created = store.addDay();
            setViewItinerary(false);
            setEditingStopId(null);
            setValidationMsg('');
            flashNotice(`Added Day ${created.day_number}.`);
          }}
        >
          <Plus size={14} /> Add Day
        </button>

        {store.days.length > 0 && (
          <button type="button" className={viewItinerary ? 'btn-primary' : 'btn-secondary'} style={{ flexShrink: 0 }} onClick={() => setViewItinerary((v) => !v)}>
            <List size={14} /> Full Itinerary
          </button>
        )}
      </div>

      {/* Empty State when 0 days exist */}
      {store.days.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: '44px 20px', marginBottom: '16px' }}>
          <CalendarDays size={36} color="var(--accent-gold)" style={{ margin: '0 auto 10px' }} />
          <h2 style={{ fontSize: '1.12rem', fontWeight: 800, marginBottom: '6px' }}>No tour days added yet</h2>
          <p style={{ fontSize: '0.86rem', color: 'var(--text-muted)', maxWidth: '480px', margin: '0 auto 16px' }}>
            Start from a completely clean slate. Add unlimited days, enter any destinations, choose Kilometer-Based or Day-Rent-Based per day, and combine both seamlessly.
          </p>
          <button
            type="button"
            className="btn-primary"
            onClick={() => {
              store.addDay();
              flashNotice('Added Day 1.');
            }}
          >
            <Plus size={15} /> Add Day 1
          </button>
        </div>
      ) : (
        <>
          {/* Full Itinerary (internal planning view) */}
          {viewItinerary && (
            <div className="card no-print" style={{ marginBottom: '16px' }}>
              <h2 style={{ fontSize: '1.02rem', fontWeight: 800, marginBottom: '10px' }}>Complete Day-Wise Itinerary ({store.days.length} Days)</h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {tourTotals.days.map((d) => (
                  <div key={`full-${d.id}`} className="card-inset">
                    <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '6px', marginBottom: '6px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                        <span className="badge badge-gold">Day {d.day_number}</span>
                        <span className="badge badge-manual">{getMethodShortLabel(d.tariff_method)}</span>
                        <strong style={{ color: 'var(--text-heading)' }}>{d.title || `Day ${d.day_number}`}</strong>
                      </div>
                      <strong className="tabular" style={{ color: 'var(--text-heading)' }}>
                        {formatKm(d.total_distance_km)} km • ₹{formatINR(d.final_amount)}
                      </strong>
                    </div>
                    {d.stops?.length > 0 && (
                      <div className="route-sequence" style={{ background: 'var(--bg-surface)', marginBottom: '5px' }}>
                        {d.stops.map((st, sIdx) => (
                          <React.Fragment key={st.id || sIdx}>
                            <span className="route-pill">{st.name}</span>
                            {sIdx < d.stops.length - 1 && <ArrowRight size={11} color="var(--text-muted)" />}
                          </React.Fragment>
                        ))}
                        {d.includeReturn && d.stops.length >= 2 && (
                          <>
                            <ArrowRight size={11} color="var(--text-muted)" />
                            <span className="route-pill">{d.stops[0].name}</span>
                          </>
                        )}
                      </div>
                    )}
                    <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                      <strong>Vehicle:</strong> {d.vehicle_name || tourVehicleName} | <strong>Halt:</strong> {d.overnight_halt || '—'} | <strong>Formula:</strong> {d.formula}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Print-Only Day-Wise Itinerary & Tariff Breakdown */}
          <div className="print-only" style={{ marginBottom: '12px' }}>
            <h2 style={{ fontSize: '11pt', fontWeight: 800, marginBottom: '6px' }}>
              Day-Wise Itinerary &amp; Tariff Calculation ({tourTotals.days_count} Day(s))
            </h2>
            {tourTotals.days.map((d) => {
              const dc = d.additional_charges || {};
              const stopNames = (d.stops || []).map((st) => st.name).filter(Boolean);
              if (d.includeReturn && stopNames.length >= 2) stopNames.push(stopNames[0]);
              const methodTag = d.tariff_method === 'km_wise' ? 'Kilometer-Based' : 'Day-Rent-Based';
              return (
                <div key={`pday-${d.id}`} className="print-day-block" style={{ border: '1px solid #cbd5e1', borderRadius: '4px', padding: '7px 9px', marginBottom: '6px', fontSize: '8.5pt' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, borderBottom: '1px solid #e2e8f0', paddingBottom: '3px', marginBottom: '3px' }}>
                    <span>Day {d.day_number}: {d.title || `Day ${d.day_number}`} ({d.vehicle_name || tourVehicleName})</span>
                    <span>{methodTag} | {formatKm(d.total_distance_km)} km</span>
                  </div>
                  {(stopNames.length > 0 || d.overnight_halt) && (
                    <div style={{ fontSize: '7.8pt', color: '#475569', marginBottom: '3px' }}>
                      {stopNames.length > 0 ? `Route: ${stopNames.join(' → ')}` : ''}
                      {stopNames.length > 0 && d.overnight_halt ? ' | ' : ''}
                      {d.overnight_halt ? `Night Halt: ${d.overnight_halt}` : ''}
                    </div>
                  )}
                  <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '4px 12px' }}>
                    <span>
                      {d.tariff_method === 'km_wise'
                        ? `Distance: ₹${formatINR(d.base_rental)}`
                        : `Rent (${d.trip_days}d): ₹${formatINR(d.base_rental)} | Incl: ${formatKm(d.included_distance_km)} km | Extra (${formatKm(d.extra_distance_km)} km): ₹${formatINR(d.extra_km_charge)}`}
                      {` | Batta: ₹${formatINR(d.driver_bata_total)}`}
                      {Number(dc.toll) > 0 ? ` | Toll: ₹${formatINR(dc.toll)}` : ''}
                      {Number(dc.parking) > 0 ? ` | Parking: ₹${formatINR(dc.parking)}` : ''}
                      {Number(dc.other) > 0 ? ` | ${dc.other_label || 'Other'}: ₹${formatINR(dc.other)}` : ''}
                      {(dc.custom_expenses || []).map((ex) => (
                        Number(ex.amount) > 0 ? ` | ${ex.label}: ₹${formatINR(ex.amount)}` : ''
                      )).join('')}
                    </span>
                    <strong className="tabular">Day {d.day_number} Total: ₹{formatINR(d.final_amount)}</strong>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Main 2-Column Editor Grid */}
          <div className="grid-2col-calc">
            {/* Left Column: Active Day Stops & Route Legs */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', minWidth: 0, maxWidth: '100%' }}>
              {currentDay && (
                <>
                  <div className="card no-print" key={`day-editor-${currentDay.id}`}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '12px', paddingBottom: '10px', borderBottom: '1px solid var(--border-subtle)' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span className="badge badge-purple">Day {currentDay.day_number} of {store.days.length}</span>
                        {currentDay.routeSource && <DistanceBadge source={currentDay.routeSource} />}
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                        <button type="button" className="btn-icon" disabled={currentDayPos <= 0} onClick={() => store.moveDay(currentDay.id, -1)} aria-label="Move day earlier">
                          <ArrowLeft size={14} />
                        </button>
                        <button type="button" className="btn-icon" disabled={currentDayPos === store.days.length - 1} onClick={() => store.moveDay(currentDay.id, 1)} aria-label="Move day later">
                          <ArrowRight size={14} />
                        </button>
                        <button type="button" className="btn-secondary" style={{ minHeight: '34px', padding: '4px 9px', fontSize: '0.75rem' }} onClick={() => { store.copyDay(currentDay.id); flashNotice(`Duplicated Day ${currentDay.day_number}.`); }}>
                          <Copy size={12} /> Duplicate
                        </button>
                        <button type="button" className="btn-danger" style={{ minHeight: '34px', padding: '4px 9px', fontSize: '0.75rem' }} onClick={() => setPendingRemoveDay(currentDay)}>
                          <Trash2 size={12} /> Delete Day {currentDay.day_number}
                        </button>
                      </div>
                    </div>

                    <div className="grid-form-2" style={{ marginBottom: '11px' }}>
                      <div>
                        <label className="label-text" htmlFor={`md-day-title-${currentDay.id}`}>Day {currentDay.day_number} Title</label>
                        <input id={`md-day-title-${currentDay.id}`} type="text" className="input-field" placeholder={`Day ${currentDay.day_number} description`} value={currentDay.title} onChange={(e) => store.updateDayProperty(currentDay.id, 'title', e.target.value)} style={{ fontWeight: 600 }} />
                      </div>
                      <div>
                        <label className="label-text" htmlFor={`md-day-veh-${currentDay.id}`}>Day Vehicle Override (optional)</label>
                        <input id={`md-day-veh-${currentDay.id}`} type="text" className="input-field" placeholder={`Default: ${tourVehicleName}`} value={currentDay.vehicleNameOverride || ''} onChange={(e) => store.updateDayProperty(currentDay.id, 'vehicleNameOverride', e.target.value)} />
                      </div>
                    </div>

                    <div className="card-inset" style={{ marginBottom: '12px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '5px' }}>
                        <BedDouble size={15} color="var(--accent-gold)" />
                        <label className="label-text" htmlFor={`md-overnight-halt-${currentDay.id}`} style={{ marginBottom: 0 }}>Overnight Halt</label>
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '7px' }}>
                        <input id={`md-overnight-halt-${currentDay.id}`} type="text" className="input-field" style={{ flex: '1 1 180px' }} value={currentDay.overnight_halt} onChange={(e) => store.updateDayProperty(currentDay.id, 'overnight_halt', e.target.value)} placeholder="Enter overnight halt location (optional)" />
                        {currentDayPos < store.days.length - 1 && (
                          <button type="button" className="btn-secondary" style={{ fontSize: '0.74rem', padding: '6px 10px' }} onClick={() => { if (store.syncNextDayStartFromHalt(currentDay.id)) flashNotice(`Synced halt to Day ${currentDay.day_number + 1} start.`); }}>
                            Sync → Day {currentDay.day_number + 1}
                          </button>
                        )}
                      </div>
                    </div>

                    <div style={{ marginBottom: '12px' }}>
                      <div className="label-text">Day {currentDay.day_number} Locations</div>
                      {currentDay.stops.length === 0 ? (
                        <div className="card-inset" style={{ textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.82rem' }}>
                          No locations added for Day {currentDay.day_number} yet.
                        </div>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                          {currentDay.stops.map((stop, sIdx) => {
                            const isStart = sIdx === 0;
                            const isEnd = sIdx === currentDay.stops.length - 1 && currentDay.stops.length > 1;
                            const isEditing = editingStopId === stop.id;
                            return (
                              <div key={stop.id} style={{ padding: '8px 10px', borderRadius: 'var(--radius-md)', background: 'var(--bg-surface-elevated)', border: isEditing ? '1px solid var(--accent-gold)' : '1px solid var(--border-subtle)' }}>
                                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: '1 1 145px', minWidth: 0 }}>
                                    <span style={{ width: '22px', height: '22px', borderRadius: '50%', background: isStart ? 'var(--accent-gold)' : isEnd ? 'var(--accent-cyan)' : 'var(--bg-surface)', color: isStart || isEnd ? '#fff' : 'var(--text-heading)', border: '1px solid var(--border-medium)', fontSize: '0.71rem', fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                                      {sIdx + 1}
                                    </span>
                                    <div style={{ minWidth: 0 }}>
                                      <div style={{ fontSize: '0.84rem', fontWeight: 600, wordBreak: 'break-word' }}>{stop.name}</div>
                                      <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                                        {isStart ? 'Starting Location' : isEnd ? 'Final Destination' : `Sightseeing #${sIdx}`}
                                        {stop.lat == null ? ' • Enter manual KM' : ''}
                                      </div>
                                    </div>
                                  </div>
                                  <div style={{ display: 'flex', gap: '3px', flexShrink: 0, marginLeft: 'auto' }}>
                                    <button type="button" className="btn-icon" onClick={() => setEditingStopId(isEditing ? null : stop.id)} aria-label={`Edit ${stop.name}`}><Edit2 size={13} /></button>
                                    <button type="button" className="btn-icon" disabled={sIdx === 0} onClick={() => { setEditingStopId(null); clearDayManualDrafts(currentDay.id); store.reorderStopsInDay(currentDay.id, sIdx, sIdx - 1); }} aria-label={`Move ${stop.name} up`}><MoveUp size={13} /></button>
                                    <button type="button" className="btn-icon" disabled={sIdx === currentDay.stops.length - 1} onClick={() => { setEditingStopId(null); clearDayManualDrafts(currentDay.id); store.reorderStopsInDay(currentDay.id, sIdx, sIdx + 1); }} aria-label={`Move ${stop.name} down`}><MoveDown size={13} /></button>
                                    <button type="button" className="btn-icon" style={{ color: 'var(--accent-rose)' }} onClick={() => setPendingRemoveStop(stop)} aria-label={`Remove ${stop.name}`}><Trash2 size={13} /></button>
                                  </div>
                                </div>

                                {isEditing && (
                                  <div style={{ marginTop: '9px', paddingTop: '9px', borderTop: '1px solid var(--border-subtle)' }}>
                                    <LocationInput
                                      inputId={`multiday-edit-stop-${stop.id}`}
                                      label={`Edit "${stop.name}"`}
                                      initialQuery={stop.name}
                                      submitLabel="Save"
                                      onSelectLocation={(loc) => handleUpdateStopInDay(stop.id, loc)}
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
                    </div>

                    <LocationInput inputId={`multiday-add-stop-${currentDay.id}`} label={`Add Location to Day ${currentDay.day_number}`} onSelectLocation={handleAddStopToDay} />

                    <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '11px', padding: '8px 10px', borderRadius: 'var(--radius-md)', background: 'var(--card-inner-bg)', border: '1px solid var(--border-subtle)', fontSize: '0.81rem', cursor: 'pointer' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: 600 }}>
                        <Repeat size={14} color="var(--accent-gold)" /> Return to Day {currentDay.day_number} start
                      </span>
                      <input type="checkbox" checked={Boolean(currentDay.includeReturn)} onChange={(e) => store.updateDayProperty(currentDay.id, 'includeReturn', e.target.checked)} style={{ width: '16px', height: '16px', accentColor: 'var(--accent-gold)' }} />
                    </label>
                  </div>

                  {/* Day Route Legs & Distance Overrides */}
                  <div className="card no-print">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', flexWrap: 'wrap', gap: '6px' }}>
                      <h3 style={{ fontSize: '0.94rem', fontWeight: 700 }}>Day {currentDay.day_number} Distances</h3>
                      <button type="button" className="btn-secondary no-print" style={{ minHeight: '32px', padding: '4px 9px', fontSize: '0.74rem' }} disabled={isCurrentDayCalculating || currentDay.stops.length < 2} onClick={() => store.calculateDayDistances(currentDay.id)}>
                        <RefreshCw size={12} className={isCurrentDayCalculating ? 'spin' : undefined} /> Recalculate
                      </button>
                    </div>
                    {isCurrentDayCalculating ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
                        <div className="skeleton" style={{ height: '32px' }} />
                      </div>
                    ) : currentDay.legs.length === 0 ? (
                      <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>Add 2+ locations for automatic road distances, or enter Day Total Distance manually below.</p>
                    ) : (
                      <>
                        <div className="desktop-only-table data-table-wrap">
                          <table className="data-table">
                            <thead><tr><th>Leg</th><th>Distance</th><th>Status</th><th>Manual KM</th></tr></thead>
                            <tbody>
                              {currentDay.legs.map((leg) => {
                                const key = leg.leg_key || `${leg.from}::${leg.to}`;
                                const draftKey = `${currentDay.id}:${key}`;
                                const val = manualDrafts[draftKey] !== undefined ? manualDrafts[draftKey] : currentDay.manualOverrides?.[key] ?? '';
                                const badgeSource = leg.needs_recalculation ? 'NEEDS_RECALCULATION' : leg.source;
                                const isRecalcing = store.recalculatingLegKey === draftKey;
                                return (
                                  <tr key={draftKey}>
                                    <td style={{ fontWeight: 600 }}>{leg.from} → {leg.to}</td>
                                    <td className="tabular" style={{ fontWeight: 700, color: 'var(--text-gold)' }}>{leg.success ? `${Number(leg.distance_km).toFixed(2)} km` : '—'}</td>
                                    <td><DistanceBadge source={badgeSource} error={leg.error} /></td>
                                    <td>
                                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                        <input type="number" min="0" step="0.5" placeholder="Auto" aria-label={`Manual km for Day ${currentDay.day_number} ${leg.from} to ${leg.to}`} className="input-field tabular" value={val} onChange={(e) => setManualDrafts((p) => ({ ...p, [draftKey]: e.target.value }))} onBlur={() => applyManualKm(key)} onKeyDown={(e) => { if (e.key === 'Enter') applyManualKm(key); }} style={{ width: '74px', minHeight: '30px', padding: '3px 6px', fontSize: '0.76rem' }} />
                                        {(leg.needs_recalculation || !leg.success || leg.source === 'MANUAL') && (
                                          <button type="button" className="btn-icon" disabled={isRecalcing} onClick={() => { setManualDrafts((p) => { const n = { ...p }; delete n[draftKey]; return n; }); store.recalculateDayLeg(currentDay.id, key); }} aria-label={`Recalculate Day ${currentDay.day_number} ${leg.from} to ${leg.to}`} style={{ width: '30px', height: '30px' }}>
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
                          {currentDay.legs.map((leg) => {
                            const key = leg.leg_key || `${leg.from}::${leg.to}`;
                            const draftKey = `${currentDay.id}:${key}`;
                            const val = manualDrafts[draftKey] !== undefined ? manualDrafts[draftKey] : currentDay.manualOverrides?.[key] ?? '';
                            const badgeSource = leg.needs_recalculation ? 'NEEDS_RECALCULATION' : leg.source;
                            return (
                              <div key={`md-${draftKey}`} className="card-inset">
                                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px', marginBottom: '4px' }}>
                                  <span style={{ fontWeight: 700, fontSize: '0.8rem' }}>{leg.from} → {leg.to}</span>
                                  <DistanceBadge source={badgeSource} error={leg.error} />
                                </div>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                                  <span className="tabular" style={{ fontWeight: 800, color: 'var(--text-gold)' }}>{leg.success ? `${Number(leg.distance_km).toFixed(2)} km` : 'Unavailable'}</span>
                                  <input type="number" min="0" step="0.5" placeholder="Manual km" className="input-field tabular" value={val} onChange={(e) => setManualDrafts((p) => ({ ...p, [draftKey]: e.target.value }))} onBlur={() => applyManualKm(key)} onKeyDown={(e) => { if (e.key === 'Enter') applyManualKm(key); }} style={{ width: '112px', minHeight: '38px', padding: '5px 8px' }} />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </>
                    )}

                    <div className="card-inset" style={{ marginTop: '10px' }}>
                      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
                        <label className="label-text" htmlFor={`md-day-sightseeing-${currentDay.id}`} style={{ marginBottom: 0 }}>
                          Local Sightseeing KM (Manual)
                        </label>
                        <span className="tabular" style={{ fontSize: '0.73rem', fontWeight: 700, color: 'var(--text-gold)' }}>
                          Day Coverage: {formatKm(currentDayCalc?.total_distance_km ?? 0)} km
                        </span>
                      </div>
                      <input
                        id={`md-day-sightseeing-${currentDay.id}`}
                        type="number"
                        min="0"
                        step="0.5"
                        className="input-field tabular"
                        placeholder="0"
                        value={currentDay.local_sightseeing_km ? String(currentDay.local_sightseeing_km) : ''}
                        onChange={(e) => {
                          const res = store.setDayLocalSightseeingKm(currentDay.id, e.target.value);
                          setValidationMsg(res && !res.ok ? res.error : '');
                        }}
                      />
                    </div>

                    <div className="card-inset" style={{ marginTop: '10px' }}>
                      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
                        <label className="label-text" htmlFor={`md-day-km-override-${currentDay.id}`} style={{ marginBottom: 0 }}>
                          Day {currentDay.day_number} Total Distance Override (KM)
                        </label>
                        {currentDay.manualTotalKmOverride != null && <DistanceBadge source="TOTAL_OVERRIDE" />}
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center' }}>
                        <input
                          id={`md-day-km-override-${currentDay.id}`}
                          type="number"
                          min="0"
                          step="0.5"
                          className="input-field tabular"
                          style={{ flex: '1 1 130px', fontWeight: 700 }}
                          placeholder={`Auto legs: ${Number(currentDay.actual_km || 0).toFixed(2)} km`}
                          value={currentDay.manualTotalKmOverride ?? ''}
                          onChange={(e) => {
                            const res = store.setDayTotalKmOverride(currentDay.id, e.target.value);
                            setValidationMsg(res && !res.ok ? res.error : '');
                          }}
                        />
                        {currentDay.manualTotalKmOverride != null && (
                          <button type="button" className="btn-secondary" style={{ minHeight: '36px', fontSize: '0.74rem', padding: '4px 10px' }} onClick={() => store.setDayTotalKmOverride(currentDay.id, '')}>
                            Reset to Auto
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </>
              )}

              <CustomerInfoCard
                customer={store.customer}
                onChangeField={store.setCustomerField}
                showReturnDate={true}
                maxPassengers={selectedVehicle?.seating_capacity || null}
              />
            </div>

            {/* Right Column: Active Day Tariff + Tour Summary */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', minWidth: 0, maxWidth: '100%' }}>
              {currentDay && currentDayCalc && (
                <TariffPanel
                  key={`tp-${currentDay.id}`}
                  title={`Day ${currentDay.day_number} Tariff Rules`}
                  config={dayConfig}
                  onChangeConfig={(updates) => store.setDayTariffOverrides(currentDay.id, updates)}
                  onChangeMethod={(m) => store.setDayTariffMethod(currentDay.id, m)}
                  onChangeTripDays={(v) => store.setDayTripDays(currentDay.id, v)}
                  onChangeBataDays={(v) => store.setDayBataDays(currentDay.id, v)}
                  onChangeIncludedKmScope={(scope) => store.setDayIncludedKmScope(currentDay.id, scope)}
                  onChangeDriverBataMode={(mode) => store.setDayDriverBataMode(currentDay.id, mode)}
                  onChangeManualBataTotal={(val) => store.setDayManualBataTotal(currentDay.id, val)}
                  onResetDefaults={() => store.resetDayTariffOverrides(currentDay.id)}
                  onApplyToAllDays={() => {
                    store.applyPricingToAllDays(currentDay.id, selectedVehicle?.tariff);
                    flashNotice(`Applied Day ${currentDay.day_number} method & rates to all ${store.days.length} days.`);
                  }}
                  additionalCharges={{
                    ...EMPTY_CHARGES,
                    ...(currentDay.additionalCharges || {}),
                  }}
                  onChangeAdditionalCharges={(updates) => store.setDayAdditionalCharges(currentDay.id, updates)}
                  onAddCustomExpense={(lbl, amt) => store.addDayCustomExpense(currentDay.id, lbl, amt)}
                  onUpdateCustomExpense={(expId, upd) => store.updateDayCustomExpense(currentDay.id, expId, upd)}
                  onRemoveCustomExpense={(expId) => store.removeDayCustomExpense(currentDay.id, expId)}
                  expensesTitle={`Day ${currentDay.day_number} Individual Expenses (₹)`}
                  vehicleName={currentDay.vehicleNameOverride || tourVehicleName}
                  actualKm={currentDayCalc.total_distance_km}
                  showTripDays={true}
                  daysLabel="Rental Days (this entry)"
                />
              )}

              <div id="multiday-summary" className="card-highlight" style={{ scrollMarginTop: '76px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '6px' }}>
                  <div>
                    <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>Tour Package Summary</div>
                    <div style={{ fontSize: '1.06rem', fontWeight: 800 }}>{tourTotals.days_count} Day Entry(s) • {tourVehicleName}</div>
                  </div>
                  <span className="badge badge-gold tabular">{formatKm(tourTotals.total_distance_km)} km</span>
                </div>

                {hasAnyError && !tourTotals.is_total_distance_overridden && (
                  <div className="alert-bar alert-warn no-print" style={{ fontSize: '0.76rem', marginBottom: '10px' }}>
                    <AlertCircle size={14} style={{ flexShrink: 0, marginTop: '2px' }} />
                    <span>Some legs could not be routed automatically. Enter manual KM or override day/package distance.</span>
                  </div>
                )}

                <div className="no-print card-inset" style={{ marginBottom: '11px' }}>
                  <div className="label-text" style={{ marginBottom: '6px' }}>Overall Trip-Level Expenses (₹)</div>
                  <div className="grid-form-auto">
                    <div><label className="label-text" htmlFor="md-min-days">Min Days</label><input id="md-min-days" type="number" min="1" className="input-field tabular" value={store.minBillingDaysOverride ?? selectedVehicle?.tariff?.min_billing_days ?? 1} onChange={(e) => store.setMinBillingDaysOverride(e.target.value)} /></div>
                    <div><label className="label-text" htmlFor="md-toll">Toll (₹)</label><input id="md-toll" type="number" min="0" className="input-field tabular" value={store.packageAdditionalCharges.toll} onChange={(e) => store.setPackageAdditionalCharges({ toll: parseNonNeg(e.target.value, 0) })} /></div>
                    <div><label className="label-text" htmlFor="md-parking">Parking (₹)</label><input id="md-parking" type="number" min="0" className="input-field tabular" value={store.packageAdditionalCharges.parking} onChange={(e) => store.setPackageAdditionalCharges({ parking: parseNonNeg(e.target.value, 0) })} /></div>
                    <div><label className="label-text" htmlFor="md-other">Other (₹)</label><input id="md-other" type="number" min="0" className="input-field tabular" value={store.packageAdditionalCharges.other ?? 0} onChange={(e) => store.setPackageAdditionalCharges({ other: parseNonNeg(e.target.value, 0) })} /></div>
                    <div><label className="label-text" htmlFor="md-other-label">Other Label</label><input id="md-other-label" type="text" className="input-field" value={store.packageAdditionalCharges.other_label ?? 'Other Expenses'} onChange={(e) => store.setPackageAdditionalCharges({ other_label: e.target.value })} /></div>
                    <div><label className="label-text" htmlFor="md-night">Night Charge (₹)</label><input id="md-night" type="number" min="0" className="input-field tabular" value={store.packageNightCharge ?? 0} onChange={(e) => store.setPackageNightCharge(e.target.value)} /></div>
                    <div><label className="label-text" htmlFor="md-discount">Discount (₹)</label><input id="md-discount" type="number" min="0" className="input-field tabular" value={store.packageDiscount ?? 0} onChange={(e) => store.setPackageDiscount(e.target.value)} /></div>
                  </div>

                  {/* Trip-level Custom Expenses */}
                  <div style={{ marginTop: '10px', paddingTop: '8px', borderTop: '1px dashed var(--border-subtle)' }}>
                    <div className="label-text" style={{ marginBottom: '5px' }}>Custom Trip-Level Expenses</div>
                    {pkgCustomExpenses.map((ex) => (
                      <div key={ex.id} style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '6px', alignItems: 'center' }}>
                        <input type="text" className="input-field" style={{ flex: '1 1 120px', minHeight: '34px', fontSize: '0.8rem' }} value={ex.label} onChange={(e) => store.updatePackageCustomExpense(ex.id, { label: e.target.value })} />
                        <input type="number" min="0" step="10" className="input-field tabular" style={{ width: '96px', minHeight: '34px', fontSize: '0.8rem' }} value={ex.amount} onChange={(e) => store.updatePackageCustomExpense(ex.id, { amount: parseNonNeg(e.target.value, 0) })} />
                        <button type="button" className="btn-icon" style={{ color: 'var(--accent-rose)', width: '34px', height: '34px' }} onClick={() => store.removePackageCustomExpense(ex.id)} aria-label={`Remove ${ex.label}`}><Trash2 size={13} /></button>
                      </div>
                    ))}
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center' }}>
                      <input type="text" className="input-field" style={{ flex: '1 1 120px', minHeight: '34px', fontSize: '0.8rem' }} placeholder="e.g. Interstate Permit" value={newPkgExpLabel} onChange={(e) => setNewPkgExpLabel(e.target.value)} />
                      <input type="number" min="0" step="10" className="input-field tabular" style={{ width: '96px', minHeight: '34px', fontSize: '0.8rem' }} placeholder="₹" value={newPkgExpAmount} onChange={(e) => setNewPkgExpAmount(e.target.value)} />
                      <button type="button" className="btn-secondary" style={{ minHeight: '34px', fontSize: '0.75rem', padding: '4px 9px' }} onClick={handleAddPackageExpense}><Plus size={12} /> Add</button>
                    </div>
                  </div>

                  <div style={{ marginTop: '10px', paddingTop: '8px', borderTop: '1px solid var(--border-subtle)' }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
                      <label className="label-text" htmlFor="md-pkg-km-override" style={{ marginBottom: 0 }}>
                        TOTAL JOURNEY DISTANCE (KM) — Package Override
                      </label>
                      {tourTotals.is_total_distance_overridden && <DistanceBadge source="TOTAL_OVERRIDE" />}
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center' }}>
                      <input
                        id="md-pkg-km-override"
                        type="number"
                        min="0"
                        step="0.5"
                        className="input-field tabular"
                        style={{ flex: '1 1 130px', fontWeight: 700 }}
                        placeholder={`Sum of days: ${formatKm(tourTotals.calculated_distance_km)} km`}
                        value={store.packageTotalKmOverride ?? ''}
                        onChange={(e) => {
                          const res = store.setPackageTotalKmOverride(e.target.value);
                          setValidationMsg(res && !res.ok ? res.error : '');
                        }}
                      />
                      {tourTotals.is_total_distance_overridden && (
                        <button type="button" className="btn-secondary" style={{ minHeight: '36px', fontSize: '0.74rem', padding: '4px 10px' }} onClick={() => store.setPackageTotalKmOverride('')}>
                          Reset
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Day-wise Summary Table (desktop) */}
                <div className="desktop-only-table data-table-wrap no-print" style={{ marginBottom: '11px' }}>
                  <table className="data-table">
                    <thead><tr><th>Day</th><th>Halt</th><th>KM</th><th>Method</th><th style={{ textAlign: 'right' }}>Total</th></tr></thead>
                    <tbody>
                      {tourTotals.days.map((d) => (
                        <tr key={`sum-${d.id}`} onClick={() => { setViewItinerary(false); store.setActiveDayId(d.id); }} style={{ cursor: 'pointer', background: d.id === currentDay?.id ? 'var(--accent-gold-subtle)' : undefined }}>
                          <td style={{ fontWeight: 700 }}>Day {d.day_number}</td>
                          <td>{d.overnight_halt || '—'}</td>
                          <td className="tabular">{formatKm(d.total_distance_km)}</td>
                          <td style={{ fontSize: '0.73rem' }}>{getMethodShortLabel(d.tariff_method)}</td>
                          <td className="tabular" style={{ textAlign: 'right', fontWeight: 700 }}>₹{formatINR(d.final_amount)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Day-wise Summary Cards (mobile) */}
                <div className="mobile-only-cards no-print" style={{ marginBottom: '11px' }}>
                  {tourTotals.days.map((d) => (
                    <button
                      key={`msum-${d.id}`}
                      type="button"
                      className="card-inset"
                      onClick={() => { setViewItinerary(false); store.setActiveDayId(d.id); }}
                      style={{
                        textAlign: 'left',
                        width: '100%',
                        borderColor: d.id === currentDay?.id ? 'var(--accent-gold)' : 'var(--border-subtle)',
                        background: d.id === currentDay?.id ? 'var(--accent-gold-subtle)' : 'var(--card-inner-bg)',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                        <strong style={{ fontSize: '0.84rem' }}>Day {d.day_number} ({getMethodShortLabel(d.tariff_method)})</strong>
                        <strong className="tabular">₹{formatINR(d.final_amount)}</strong>
                      </div>
                      <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
                        {formatKm(d.total_distance_km)} km • Halt: {d.overnight_halt || '—'}
                      </div>
                    </button>
                  ))}
                </div>

                {/* Complete Combined Breakdown */}
                <div className="card-inset" style={{ display: 'flex', flexDirection: 'column', gap: '5px', fontSize: '0.81rem', marginBottom: '12px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}><span style={{ color: 'var(--text-secondary)' }}>Tour Days (Total Segment Days)</span><strong className="tabular">{tourTotals.days_count} ({tourTotals.total_segment_days})</strong></div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}><span style={{ color: 'var(--text-secondary)' }}>Total Distance</span><strong className="tabular">{formatKm(tourTotals.total_distance_km)} km</strong></div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}><span style={{ color: 'var(--text-secondary)' }}>Base Rental Charges</span><strong className="tabular">₹{formatINR(tourTotals.rent_charge_total)}</strong></div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}><span style={{ color: 'var(--text-secondary)' }}>Distance Charges (KM-Based)</span><strong className="tabular">₹{formatINR(tourTotals.distance_charge_total)}</strong></div>
                  {tourTotals.included_distance_km > 0 && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}><span style={{ color: 'var(--text-secondary)' }}>Included KM</span><strong className="tabular">{formatKm(tourTotals.included_distance_km)} km</strong></div>
                  )}
                  {tourTotals.extra_distance_km > 0 && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}><span style={{ color: 'var(--text-secondary)' }}>Extra KM</span><strong className="tabular">{formatKm(tourTotals.extra_distance_km)} km</strong></div>
                  )}
                  <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}><span style={{ color: 'var(--text-secondary)' }}>Extra KM Charges</span><strong className="tabular">₹{formatINR(tourTotals.extra_km_charge)}</strong></div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}><span style={{ color: 'var(--text-secondary)' }}>Driver Batta Total</span><strong className="tabular">₹{formatINR(tourTotals.driver_bata_total)}</strong></div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}><span style={{ color: 'var(--text-secondary)' }}>Toll</span><strong className="tabular">₹{formatINR(tourTotals.toll_total)}</strong></div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}><span style={{ color: 'var(--text-secondary)' }}>Parking</span><strong className="tabular">₹{formatINR(tourTotals.parking_total)}</strong></div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}><span style={{ color: 'var(--text-secondary)' }}>Other / Custom Expenses</span><strong className="tabular">₹{formatINR((tourTotals.other_total || 0) + (tourTotals.additional_fee_total || 0) + (tourTotals.permit_total || 0) + (tourTotals.custom_expenses_total || 0))}</strong></div>
                  {tourTotals.min_day_adjustment > 0 && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}><span style={{ color: 'var(--text-secondary)' }}>Min-Day Adjustment</span><strong className="tabular">₹{formatINR(tourTotals.min_day_adjustment)}</strong></div>
                  )}
                  {tourTotals.night_charge > 0 && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}><span style={{ color: 'var(--text-secondary)' }}>Night Charges</span><strong className="tabular">₹{formatINR(tourTotals.night_charge)}</strong></div>
                  )}
                  {tourTotals.discount_amount > 0 && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px' }}><span style={{ color: 'var(--accent-emerald)' }}>Discount</span><strong className="tabular" style={{ color: 'var(--accent-emerald)' }}>−₹{formatINR(tourTotals.discount_amount)}</strong></div>
                  )}
                </div>

                <div className="print-grand-total">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', padding: '12px 14px', borderRadius: 'var(--radius-md)', background: 'var(--accent-gold-subtle)', border: '1px solid var(--accent-gold-border)', marginBottom: '12px' }}>
                    <div>
                      <div style={{ fontSize: '0.73rem', fontWeight: 700, color: 'var(--text-gold)' }}>GRAND TOTAL</div>
                      <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Sum of days + package charges</div>
                    </div>
                    <div className="tabular" style={{ fontSize: '1.6rem', fontWeight: 800, color: 'var(--text-heading)', fontFamily: 'var(--font-heading)' }}>
                      ₹{formatINR(tourTotals.final_amount)}
                    </div>
                  </div>
                  <div className="print-only" style={{ fontSize: '8pt', color: '#475569', marginBottom: '6px' }}>
                    <strong>Terms:</strong> {company.terms}
                  </div>
                </div>

                <div className="no-print" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <button type="button" className="btn-primary" style={{ width: '100%' }} onClick={handleSaveToHistory}>
                    <BookmarkPlus size={15} /> Save Tour to Session History
                  </button>
                  <button type="button" className="btn-secondary" style={{ width: '100%' }} onClick={() => setShowPreview(true)}>
                    <Eye size={15} /> Preview Quotation
                  </button>
                  <div className="grid-form-2">
                    <button type="button" className="btn-secondary" onClick={handleDownloadPdf} disabled={isDownloadingPdf}>
                      {isDownloadingPdf ? <Loader2 size={14} className="spin" /> : <FileDown size={14} />} Download PDF
                    </button>
                    <button type="button" className="btn-secondary" onClick={() => window.print()}>
                      <Printer size={14} /> Print
                    </button>
                    <button type="button" className="btn-secondary" onClick={handleCopyWhatsApp}>
                      {isCopied ? <Check size={14} color="var(--accent-emerald)" /> : <Copy size={14} />} {isCopied ? 'Copied!' : 'Copy WhatsApp'}
                    </button>
                    <button type="button" className="btn-secondary" onClick={async () => openWhatsAppShare(await getWhatsAppText(buildExportPayload()), store.customer.phone)}>
                      <MessageCircle size={14} color="var(--accent-emerald)" /> WhatsApp
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      <QuotationPreviewModal
        open={showPreview}
        payload={buildExportPayload()}
        onClose={() => setShowPreview(false)}
        onDownloadPdf={handleDownloadPdf}
        onPrint={() => window.print()}
        onCopyWhatsApp={handleCopyWhatsApp}
        onOpenWhatsApp={async () => openWhatsAppShare(await getWhatsAppText(buildExportPayload()), store.customer.phone)}
        isDownloadingPdf={isDownloadingPdf}
        isCopied={isCopied}
      />

      {store.days.length > 0 && (
        <div className="sticky-mobile-total no-print" role="region" aria-label="Tour package total summary">
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: '0.67rem', color: 'var(--text-muted)', fontWeight: 700, textTransform: 'uppercase' }}>
              {tourTotals.days_count} Day(s) • {formatKm(tourTotals.total_distance_km)} km
            </div>
            <div className="tabular" style={{ fontSize: '1.08rem', fontWeight: 800, color: 'var(--text-heading)', lineHeight: 1.2 }}>
              ₹{formatINR(tourTotals.final_amount)}
            </div>
          </div>
          <button type="button" className="btn-primary" style={{ minHeight: '38px', padding: '6px 14px', fontSize: '0.8rem', flexShrink: 0 }} onClick={scrollToSummary}>
            Summary
          </button>
        </div>
      )}

      <ConfirmModal
        open={Boolean(pendingRemoveStop)}
        title="Remove Location"
        message={`Remove "${pendingRemoveStop?.name}" from Day ${currentDay?.day_number || ''}?`}
        confirmLabel="Remove"
        onCancel={() => setPendingRemoveStop(null)}
        onConfirm={() => {
          if (pendingRemoveStop && currentDay) {
            if (editingStopId === pendingRemoveStop.id) setEditingStopId(null);
            store.removeStopFromDay(currentDay.id, pendingRemoveStop.id);
            clearDayManualDrafts(currentDay.id);
          }
          setPendingRemoveStop(null);
        }}
      />

      <ConfirmModal
        open={Boolean(pendingRemoveDay)}
        title="Delete Tour Day"
        message={`Delete Day ${pendingRemoveDay?.day_number || ''}${pendingRemoveDay?.title ? ` ("${pendingRemoveDay.title}")` : ''} from this tour?`}
        confirmLabel="Delete Day"
        onCancel={() => setPendingRemoveDay(null)}
        onConfirm={() => {
          if (pendingRemoveDay) {
            clearDayManualDrafts(pendingRemoveDay.id);
            setEditingStopId(null);
            store.removeDay(pendingRemoveDay.id);
            flashNotice(`Deleted Day ${pendingRemoveDay.day_number}.`);
          }
          setPendingRemoveDay(null);
        }}
      />
    </div>
  );
}
