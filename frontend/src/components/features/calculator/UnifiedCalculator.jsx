import React, { useState, useMemo, useEffect } from 'react';
import {
  Compass,
  Navigation,
  CalendarDays,
  Plus,
  Trash2,
  MoveUp,
  MoveDown,
  Edit2,
  Repeat,
  RefreshCw,
  Loader2,
  AlertTriangle,
  AlertCircle,
  Check,
  ShieldCheck,
  FileDown,
  Printer,
  Copy,
  MessageCircle,
  Eye,
  BookmarkPlus,
  ChevronDown,
  ChevronUp,
  ArrowRight,
  BedDouble,
  RotateCcw,
  Receipt,
} from 'lucide-react';
import apiClient from '../../../services/apiClient';
import { useLocalSightseeingStore } from '../../../store/useLocalSightseeingStore';
import { useOneDayStore } from '../../../store/useOneDayStore';
import { useMultiDayStore } from '../../../store/useMultiDayStore';
import { useVehicleStore } from '../../../store/useVehicleStore';
import { useSettingsStore } from '../../../store/useSettingsStore';
import { useSessionHistoryStore } from '../../../store/useSessionHistoryStore';
import {
  computeUnifiedQuotation,
  generateQuotationNumber,
} from '../../../store/pricingEngine';
import LocationInput from '../../common/LocationInput';
import VehicleSelect from '../../common/VehicleSelect';
import CustomerInfoCard from '../../common/CustomerInfoCard';
import DistanceBadge from '../../common/DistanceBadge';
import QuotationPreviewModal from '../../common/QuotationPreviewModal';
import ConfirmModal from '../../common/ConfirmModal';
import {
  downloadQuotationPdf,
  formatINR,
  formatKm,
  getWhatsAppText,
  openWhatsAppShare,
} from '../../../services/exportService';

const TRIP_MODES = [
  { id: 'local', label: 'Local Trip', sub: 'City / Included KM', icon: Compass },
  { id: 'one_day', label: 'One-Day Trip', sub: 'Sightseeing Circuit', icon: Navigation },
  { id: 'multi_day', label: 'Multi-Day Tour', sub: 'Unlimited Days', icon: CalendarDays },
];

const SOURCE_LABELS = {
  VEHICLE_AUTO: 'Vehicle Rate',
  CENTRAL_AUTO: 'Central Rule',
  ESTIMATE_AUTO: 'Est. Allowance',
  ADMIN_OVERRIDE: 'Admin Override',
  UNCONFIGURED: 'Not Configured',
  NONE: 'None',
};

const EMPTY_ADJ = {};
const EMPTY_ENTRIES = [];

function parseNullableAdj(raw) {
  if (raw === '' || raw === null || raw === undefined) return null;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function makeLineId(prefix = 'chg') {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function computeInclusiveDateDays(startStr, endStr) {
  if (!startStr || !endStr) return { days: null, invalid: false };
  const s = new Date(`${startStr}T00:00:00`);
  const e = new Date(`${endStr}T00:00:00`);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) return { days: null, invalid: false };
  if (e < s) return { days: null, invalid: true };
  return { days: Math.floor((e.getTime() - s.getTime()) / 86400000) + 1, invalid: false };
}

function sumChargeEntries(entries) {
  if (!Array.isArray(entries) || entries.length === 0) return null;
  const total = entries.reduce((acc, it) => {
    const n = Number(it?.amount);
    return acc + (Number.isFinite(n) && n >= 0 ? n : 0);
  }, 0);
  return Math.round(total * 100) / 100;
}

export default function UnifiedCalculator({ initialMode = 'one_day', onOpenSettings, onOpenVehicles }) {
  const [tripMode, setTripMode] = useState(
    ['local', 'one_day', 'multi_day'].includes(initialMode) ? initialMode : 'one_day'
  );
  const [showAdminAdj, setShowAdminAdj] = useState(false);
  const [adminAdjByMode, setAdminAdjByMode] = useState({ local: {}, one_day: {}, multi_day: {} });
  const [manualDaysByMode, setManualDaysByMode] = useState({ local: null, one_day: null });
  const [driverDaysByMode, setDriverDaysByMode] = useState({ local: '', one_day: '', multi_day: '' });
  const [tollTotalByMode, setTollTotalByMode] = useState({ local: '', one_day: '', multi_day: '' });
  const [tollEntriesByMode, setTollEntriesByMode] = useState({ local: [], one_day: [], multi_day: [] });
  const [parkTotalByMode, setParkTotalByMode] = useState({ local: '', one_day: '', multi_day: '' });
  const [parkEntriesByMode, setParkEntriesByMode] = useState({ local: [], one_day: [], multi_day: [] });
  const [backendVerify, setBackendVerify] = useState({ status: 'idle', matched: false, backendTotal: null });
  const [quoteNumbers, setQuoteNumbers] = useState(() => ({
    local: generateQuotationNumber(),
    one_day: generateQuotationNumber(),
    multi_day: generateQuotationNumber(),
  }));

  const [editingStopId, setEditingStopId] = useState(null);
  const [pendingRemoveStop, setPendingRemoveStop] = useState(null);
  const [pendingRemoveDay, setPendingRemoveDay] = useState(null);
  const [pendingShrinkCount, setPendingShrinkCount] = useState(null);
  const [dayCountInput, setDayCountInput] = useState('');
  const [manualDrafts, setManualDrafts] = useState({});
  const [validationMsg, setValidationMsg] = useState('');
  const [notice, setNotice] = useState('');
  const [showPreview, setShowPreview] = useState(false);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const [isCopied, setIsCopied] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [confirmClearRoute, setConfirmClearRoute] = useState(false);

  const localStore = useLocalSightseeingStore();
  const oneDayStore = useOneDayStore();
  const multiDayStore = useMultiDayStore();
  const findVehicleByName = useVehicleStore((s) => s.findVehicleByName);
  const { company, tariffRules } = useSettingsStore();
  const addHistoryEntry = useSessionHistoryStore((s) => s.addEntry);

  const flashNotice = (msg) => {
    setNotice(msg);
    setTimeout(() => setNotice(''), 3200);
  };

  // Active store adapters
  const isLocal = tripMode === 'local';
  const isOneDay = tripMode === 'one_day';
  const isMulti = tripMode === 'multi_day';

  const singleStore = isLocal ? localStore : oneDayStore;
  const activeVehicleName = isMulti ? multiDayStore.vehicleName : singleStore.vehicleName;
  const matchedVehicle = findVehicleByName(activeVehicleName);
  const activeCustomer = isMulti ? multiDayStore.customer : singleStore.customer;
  const currentRule = tariffRules?.[tripMode] || EMPTY_ADJ;
  const currentAdj = adminAdjByMode[tripMode] || EMPTY_ADJ;

  const updateAdj = (field, val) => {
    setAdminAdjByMode((prev) => ({
      ...prev,
      [tripMode]: { ...(prev[tripMode] || {}), [field]: val },
    }));
  };

  const resetModeAdj = () => {
    setAdminAdjByMode((prev) => ({ ...prev, [tripMode]: {} }));
    flashNotice('Admin adjustments cleared — using automatic rules.');
  };

  // Date span auto-calculation & validation
  const dateInfo = computeInclusiveDateDays(activeCustomer.pickup_date, activeCustomer.return_date);
  const resolvedTripDays = isMulti
    ? Math.max(1, multiDayStore.days.length)
    : Math.max(
        1,
        manualDaysByMode[tripMode] != null && manualDaysByMode[tripMode] !== ''
          ? Math.floor(Number(manualDaysByMode[tripMode]) || 1)
          : dateInfo.days || 1
      );

  // Toll & Parking itemized lists (sum of entries replaces single total & central allowance — zero double-counting!)
  const tollEntries = tollEntriesByMode[tripMode] || EMPTY_ENTRIES;
  const parkEntries = parkEntriesByMode[tripMode] || EMPTY_ENTRIES;
  const tollEntriesSum = sumChargeEntries(tollEntries);
  const parkEntriesSum = sumChargeEntries(parkEntries);
  const singleTollVal = parseNullableAdj(tollTotalByMode[tripMode]);
  const singleParkVal = parseNullableAdj(parkTotalByMode[tripMode]);

  const effectiveTollOverride =
    currentAdj.toll !== undefined && currentAdj.toll !== null
      ? currentAdj.toll
      : tollEntriesSum !== null
        ? tollEntriesSum
        : singleTollVal;
  const effectiveParkOverride =
    currentAdj.parking !== undefined && currentAdj.parking !== null
      ? currentAdj.parking
      : parkEntriesSum !== null
        ? parkEntriesSum
        : singleParkVal;

  const effectiveAdj = useMemo(() => {
    const out = { ...currentAdj };
    if (effectiveTollOverride !== null && effectiveTollOverride !== undefined) out.toll = effectiveTollOverride;
    if (effectiveParkOverride !== null && effectiveParkOverride !== undefined) out.parking = effectiveParkOverride;
    return out;
  }, [currentAdj, effectiveTollOverride, effectiveParkOverride]);

  const addChargeLine = (kind) => {
    const setter = kind === 'toll' ? setTollEntriesByMode : setParkEntriesByMode;
    setter((prev) => ({
      ...prev,
      [tripMode]: [...(prev[tripMode] || []), { id: makeLineId(kind), label: kind === 'toll' ? `Toll #${(prev[tripMode] || []).length + 1}` : `Parking #${(prev[tripMode] || []).length + 1}`, amount: '' }],
    }));
  };

  const updateChargeLine = (kind, id, field, value) => {
    const setter = kind === 'toll' ? setTollEntriesByMode : setParkEntriesByMode;
    setter((prev) => ({
      ...prev,
      [tripMode]: (prev[tripMode] || []).map((it) => (it.id === id ? { ...it, [field]: value } : it)),
    }));
  };

  const removeChargeLine = (kind, id) => {
    const setter = kind === 'toll' ? setTollEntriesByMode : setParkEntriesByMode;
    setter((prev) => ({
      ...prev,
      [tripMode]: (prev[tripMode] || []).filter((it) => it.id !== id),
    }));
  };

  // Resolve Multi-Day active day (strictly by stable UUID activeDayId!)
  const currentDay = isMulti
    ? multiDayStore.days.find((d) => d.id === multiDayStore.activeDayId) || multiDayStore.days[0] || null
    : null;
  const currentDayPos = currentDay ? multiDayStore.days.findIndex((d) => d.id === currentDay.id) : -1;

  // Informational day-by-day distances for Multi-Day (pooled total KM is passed into computeUnifiedQuotation
  // so Day-Rent NEVER overcharges extra KM on heavy days while ignoring light days!)
  const multiDayMetrics = useMemo(() => {
    if (!isMulti) return null;
    let totalKm = 0;
    let totalStops = 0;
    const breakdown = multiDayStore.days.map((d) => {
      const hasOv = d.manualTotalKmOverride !== null && d.manualTotalKmOverride !== undefined && d.manualTotalKmOverride !== '';
      const dKm = hasOv ? Number(d.manualTotalKmOverride) : (Number(d.actual_km) || 0) + (Number(d.local_sightseeing_km) || 0);
      totalKm += dKm;
      totalStops += (d.stops || []).length;
      return {
        id: d.id,
        day_number: d.day_number,
        title: d.title,
        overnight_halt: d.overnight_halt,
        stops: d.stops || [],
        includeReturn: Boolean(d.includeReturn),
        total_km: Math.round(dKm * 100) / 100,
      };
    });

    const hasPkgOverride =
      multiDayStore.packageTotalKmOverride !== null &&
      multiDayStore.packageTotalKmOverride !== undefined &&
      multiDayStore.packageTotalKmOverride !== '';
    const finalTotalKm = hasPkgOverride ? Number(multiDayStore.packageTotalKmOverride) : Math.round(totalKm * 100) / 100;
    return {
      calculatedKm: Math.round(totalKm * 100) / 100,
      totalKm: finalTotalKm,
      isPkgOverridden: hasPkgOverride,
      daysCount: multiDayStore.days.length,
      stopsCount: totalStops,
      breakdown,
    };
  }, [isMulti, multiDayStore.days, multiDayStore.packageTotalKmOverride]);

  // Single authoritative calculation source!
  const effectiveSingleKm = (() => {
    if (isMulti) return multiDayMetrics?.totalKm ?? 0;
    const hasOv =
      singleStore.manualTotalKmOverride !== null &&
      singleStore.manualTotalKmOverride !== undefined &&
      singleStore.manualTotalKmOverride !== '';
    return hasOv
      ? Number(singleStore.manualTotalKmOverride)
      : (Number(singleStore.totalKm) || 0) + (Number(singleStore.localSightseeingKm) || 0);
  })();

  const quote = useMemo(
    () =>
      computeUnifiedQuotation({
        tripMode,
        totalKm: effectiveSingleKm,
        tripDays: resolvedTripDays,
        driverDays: driverDaysByMode[tripMode] === '' ? null : driverDaysByMode[tripMode],
        stopsCount: isMulti ? multiDayMetrics?.stopsCount ?? 0 : (singleStore.stops || []).length,
        vehicleName: activeVehicleName || 'Vehicle',
        vehicleTariff: matchedVehicle?.tariff || null,
        tariffRule: currentRule,
        adminAdjustments: effectiveAdj,
        rentalDays: resolvedTripDays,
        dayBreakdown: isMulti ? multiDayMetrics?.breakdown : null,
        quotationNumber: quoteNumbers[tripMode],
      }),
    [
      tripMode,
      effectiveSingleKm,
      resolvedTripDays,
      driverDaysByMode,
      isMulti,
      multiDayMetrics,
      singleStore.stops,
      activeVehicleName,
      matchedVehicle,
      currentRule,
      effectiveAdj,
      quoteNumbers,
    ]
  );

  // Debounced backend verification using existing POST /api/calculator/oneday (zero duplicate engine!)
  useEffect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const res = await apiClient.post(
          '/calculator/oneday',
          {
            actual_km: quote.total_km,
            trip_days: quote.chargeable_days,
            min_billing_days: 1,
            tariff_method: quote.method,
            day_rent: quote.day_rent_per_day,
            included_km: quote.included_km_per_day,
            included_km_scope: 'per_day',
            extra_km_rate: quote.extra_km_rate,
            km_rate: quote.km_rate,
            fuel_cost_per_km: 0,
            driver_bata: quote.driver_bata_source === 'ADMIN_OVERRIDE' ? 0 : quote.driver_bata_per_day,
            bata_days: quote.driver_days,
            driver_bata_mode: quote.driver_bata_source === 'ADMIN_OVERRIDE' ? 'total' : 'daily',
            manual_driver_bata_total: quote.driver_bata_source === 'ADMIN_OVERRIDE' ? quote.driver_bata : 0,
            discount: quote.discount,
            additional_charges: {
              toll: quote.toll,
              parking: quote.parking,
              other: quote.other,
              other_label: quote.other_label,
            },
            vehicle_name: activeVehicleName || 'Vehicle',
          },
          { timeout: 3500 }
        );
        if (!active) return;
        const bPaise = res.data?.final_amount_paise;
        setBackendVerify({
          status: 'verified',
          matched: bPaise === quote.final_amount_paise,
          backendTotal: res.data?.final_amount ?? null,
        });
      } catch {
        if (!active) return;
        setBackendVerify({ status: 'offline', matched: false, backendTotal: null });
      }
    }, 450);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [
    quote.total_km,
    quote.chargeable_days,
    quote.method,
    quote.day_rent_per_day,
    quote.included_km_per_day,
    quote.extra_km_rate,
    quote.km_rate,
    quote.driver_bata_source,
    quote.driver_bata_per_day,
    quote.driver_days,
    quote.driver_bata,
    quote.discount,
    quote.toll,
    quote.parking,
    quote.other,
    quote.other_label,
    quote.final_amount_paise,
    activeVehicleName,
  ]);

  // Validation checklist (Section 11)
  const tripValidations = useMemo(() => {
    const msgs = [];
    if (dateInfo.invalid) msgs.push('Trip end date cannot be earlier than start date.');
    if (!String(activeVehicleName || '').trim()) msgs.push('Select a vehicle to apply vehicle-specific tariff rates.');
    const allStops = isMulti ? multiDayStore.days.flatMap((d) => d.stops || []) : singleStore.stops || [];
    if (allStops.length === 0) msgs.push('Starting location is missing.');
    else if (allStops.length === 1 && !singleStore.includeReturn) msgs.push('Final destination is missing (add a second stop or enable return journey).');
    if (quote.total_km < 0) msgs.push('Distance cannot be negative.');
    if (resolvedTripDays < 1) msgs.push('Number of days must be at least 1.');
    return msgs;
  }, [dateInfo.invalid, activeVehicleName, isMulti, multiDayStore.days, singleStore.stops, singleStore.includeReturn, quote.total_km, resolvedTripDays]);

  // Build strict CUSTOMER-FACING export payload (NO leg distances, NO daily KM/costs, NO formulas!)
  const buildCustomerPayload = () => {
    const tripTitle = isMulti
      ? multiDayStore.tourName.trim() || 'Multi-Day Tour Package'
      : singleStore.tripName.trim() || (isLocal ? 'Local Trip Quotation' : 'One-Day Trip Quotation');
    const stops = isMulti
      ? multiDayStore.days.flatMap((d) => (d.stops || []).map((s) => s.name))
      : (singleStore.stops || []).map((s) => s.name);
    const startPoint = isMulti
      ? multiDayStore.days[0]?.stops?.[0]?.name || ''
      : singleStore.stops?.[0]?.name || '';
    const lastStop = stops.filter(Boolean).at(-1) || '';
    const finalPoint = !isMulti && singleStore.includeReturn && startPoint ? startPoint : lastStop;
    const uniqueDestinations = [...new Set(stops.filter(Boolean))];
    const tourTypeKey = isLocal ? 'local_sightseeing' : isOneDay ? 'one_day' : 'multi_day';

    return {
      title: tripTitle,
      quotation_number: quote.quotation_number,
      tour_type: tourTypeKey,
      customer_safe: true,
      is_multiday: isMulti,
      vehicle_name: activeVehicleName.trim() || 'Tourist Vehicle',
      total_km: quote.total_km,
      total_cost: quote.final_amount,
      customer: {
        ...activeCustomer,
        passengers: activeCustomer.passengers ? parseInt(activeCustomer.passengers, 10) || null : null,
      },
      company,
      details: {
        tour_type: tourTypeKey,
        quotation_number: quote.quotation_number,
        starting_location: startPoint,
        final_destination: finalPoint,
        method_label: quote.method_label,
        destination_summary: uniqueDestinations,
        stops: uniqueDestinations.map((name) => ({ name })),
        includeReturn: isMulti ? false : Boolean(singleStore.includeReturn),
        duration_label: `${quote.chargeable_days} ${quote.chargeable_days === 1 ? 'Day' : 'Days'}`,
        itinerary_names_only: isMulti
          ? multiDayStore.days.map((d) => ({
              day_number: d.day_number,
              title: d.title || `Day ${d.day_number}`,
              overnight_halt: d.overnight_halt || '',
              places: (d.stops || []).map((s) => s.name).filter(Boolean),
            }))
          : [],
        customer_charges: {
          total_rental: quote.total_rental,
          toll: quote.toll,
          toll_is_estimate: quote.toll_is_estimate,
          parking: quote.parking,
          parking_is_estimate: quote.parking_is_estimate,
          driver_bata: quote.driver_bata,
          other: quote.other,
          other_label: quote.other_label,
          discount: quote.discount,
          final_amount: quote.final_amount,
        },
      },
    };
  };

  const handleDownloadPdf = async () => {
    if (isDownloadingPdf) return;
    setIsDownloadingPdf(true);
    try {
      const res = await downloadQuotationPdf(buildCustomerPayload());
      flashNotice(res.source === 'backend' ? 'Customer PDF downloaded (ReportLab).' : 'Customer PDF downloaded (client fallback).');
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  const handleCopyWhatsApp = async () => {
    const text = await getWhatsAppText(buildCustomerPayload());
    try {
      await navigator.clipboard.writeText(text);
      setIsCopied(true);
      flashNotice('Customer WhatsApp quotation copied!');
      setTimeout(() => setIsCopied(false), 2500);
    } catch {
      flashNotice('Clipboard blocked — use Open WhatsApp.');
    }
  };

  const handleOpenWhatsApp = async () => {
    const text = await getWhatsAppText(buildCustomerPayload());
    openWhatsAppShare(text, activeCustomer.phone);
  };

  const handleSaveToHistory = () => {
    if (isSaving) return;
    if (dateInfo.invalid) {
      setValidationMsg('Trip end date cannot be earlier than start date.');
      return;
    }
    if (isMulti && multiDayStore.days.length === 0) {
      setValidationMsg('Add at least one tour day before saving.');
      return;
    }
    setIsSaving(true);
    const payload = buildCustomerPayload();
    addHistoryEntry({
      type: isLocal ? 'local_sightseeing' : isOneDay ? 'oneday' : 'multiday',
      title: `${payload.title} (${payload.quotation_number})`,
      vehicleName: payload.vehicle_name,
      totalKm: quote.total_km,
      totalCost: quote.final_amount,
      daysCount: quote.chargeable_days,
      methodLabel: isLocal ? 'Local Trip' : isOneDay ? 'One-Day Trip' : `Multi-Day (${quote.chargeable_days}d)`,
      snapshot: isMulti
        ? {
            title: multiDayStore.tourName,
            vehicleName: multiDayStore.vehicleName,
            days: multiDayStore.days,
            customer: multiDayStore.customer,
          }
        : {
            title: singleStore.tripName,
            vehicleName: singleStore.vehicleName,
            stops: singleStore.stops,
            includeReturn: singleStore.includeReturn,
            manualOverrides: singleStore.manualOverrides,
            manualTotalKmOverride: singleStore.manualTotalKmOverride,
            legs: singleStore.legs,
            totalKm: singleStore.totalKm,
            customer: singleStore.customer,
          },
      exportPayload: payload,
    });
    setQuoteNumbers((p) => ({ ...p, [tripMode]: generateQuotationNumber() }));
    flashNotice('Quotation saved to Session History.');
    setTimeout(() => setIsSaving(false), 500);
  };

  const handleApplyManualLeg = (legKey) => {
    const raw = manualDrafts[legKey];
    if (raw === undefined) return;
    const res = isMulti
      ? multiDayStore.setManualLegKmForDay(currentDay.id, legKey, raw)
      : singleStore.setManualLegKm(legKey, raw);
    if (res && !res.ok) setValidationMsg(res.error);
    else {
      setValidationMsg('');
      if (raw === '') {
        setManualDrafts((p) => {
          const next = { ...p };
          delete next[legKey];
          return next;
        });
      }
    }
  };

  const activeStops = isMulti ? currentDay?.stops || [] : singleStore.stops || [];
  const activeLegs = isMulti ? currentDay?.legs || [] : singleStore.legs || [];
  const activeCalcBusy = isMulti
    ? Boolean(currentDay && multiDayStore.calculatingDayIds?.[currentDay.id])
    : Boolean(singleStore.isCalculatingDistance);
  const activeDistError = isMulti ? currentDay?.distanceError : singleStore.distanceError;
  const activeRouteSource = isMulti ? currentDay?.routeSource : singleStore.routeSource;
  const activeManualOverride = isMulti ? currentDay?.manualTotalKmOverride : singleStore.manualTotalKmOverride;

  const customerPayload = buildCustomerPayload();
  const printDetails = customerPayload.details || {};
  const printCharges = printDetails.customer_charges || {};
  const printTripLabel = isLocal ? 'Local Trip' : isOneDay ? 'One-Day Trip' : 'Multi-Day Tour Package';

  return (
    <div className="page-wrapper">
      <div className="no-print">
      {/* Header & Unified Mode Tabs */}
      <div className="card" style={{ marginBottom: '16px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '10px', marginBottom: '12px' }}>
          <div>
            <span className="badge badge-gold" style={{ marginBottom: '4px' }}>Unified Tariff Calculator</span>
            <h1 style={{ fontSize: 'clamp(1.16rem, 3.8vw, 1.38rem)', fontWeight: 800 }}>
              Local, One-Day &amp; Multi-Day Quotation
            </h1>
          </div>
          <span className="badge badge-manual tabular" style={{ fontSize: '0.72rem' }}>
            Quote #{quote.quotation_number}
          </span>
        </div>

        {/* Segmented Trip Mode Navigation */}
        <div
          role="tablist"
          aria-label="Trip calculation mode"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
            gap: '6px',
            background: 'var(--bg-surface-elevated)',
            padding: '5px',
            borderRadius: 'var(--radius-md)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          {TRIP_MODES.map((m) => {
            const Icon = m.icon;
            const active = tripMode === m.id;
            return (
              <button
                key={m.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => {
                  setTripMode(m.id);
                  setEditingStopId(null);
                  setValidationMsg('');
                }}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '2px',
                  padding: '8px 4px',
                  borderRadius: 'var(--radius-sm)',
                  background: active ? 'var(--bg-surface)' : 'transparent',
                  border: active ? '1.5px solid var(--accent-brand)' : '1px solid transparent',
                  color: active ? 'var(--text-heading)' : 'var(--text-secondary)',
                  fontWeight: active ? 700 : 500,
                  minHeight: '48px',
                  minWidth: 0,
                  textAlign: 'center',
                }}
              >
                <span className="calc-tab-label" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '4px', fontSize: 'clamp(0.72rem, 2.7vw, 0.82rem)', lineHeight: 1.2 }}>
                  <Icon size={13} color={active ? 'var(--accent-gold)' : 'currentColor'} />
                  <span>{m.label}</span>
                </span>
                <span className="calc-tab-sub" style={{ fontSize: '0.65rem', color: 'var(--text-muted)' }}>{m.sub}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Notices, Validation & Missing-Config Warnings */}
      {notice && <div className="alert-bar alert-success" role="status"><Check size={16} /> <span>{notice}</span></div>}
      {validationMsg && <div className="alert-bar alert-error" role="alert"><AlertCircle size={16} /> <span>{validationMsg}</span></div>}
      {dateInfo.invalid && <div className="alert-bar alert-error" role="alert"><AlertCircle size={16} /> <span>Trip end date cannot be earlier than start date.</span></div>}
      {activeDistError && <div className="alert-bar alert-warn" role="alert"><AlertCircle size={16} /> <span>{activeDistError}</span></div>}

      {quote.warnings.length > 0 && (
        <div className="alert-bar alert-warn" role="alert" style={{ flexDirection: 'column', gap: '6px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '7px', fontWeight: 700 }}>
            <AlertTriangle size={16} style={{ flexShrink: 0 }} />
            <span>Configuration Warnings ({quote.warnings.length}) — Missing rates are never silently assumed zero</span>
          </div>
          <ul style={{ paddingLeft: '20px', fontSize: '0.78rem', display: 'flex', flexDirection: 'column', gap: '2px' }}>
            {quote.warnings.map((w, i) => (
              <li key={`warn-${i}`}>{w}</li>
            ))}
          </ul>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '2px' }}>
            {onOpenVehicles && (
              <button type="button" className="btn-secondary" style={{ minHeight: '30px', padding: '2px 10px', fontSize: '0.73rem' }} onClick={onOpenVehicles}>
                Configure Vehicle Rates
              </button>
            )}
            {onOpenSettings && (
              <button type="button" className="btn-secondary" style={{ minHeight: '30px', padding: '2px 10px', fontSize: '0.73rem' }} onClick={onOpenSettings}>
                Configure Central Toll/Parking/Bata
              </button>
            )}
          </div>
        </div>
      )}

      {/* Main 2-Column Layout */}
      <div className="grid-2col-calc">
        {/* LEFT COLUMN: Trip Details, Vehicle, Locations & Admin Route Distances */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', minWidth: 0 }}>
          {/* Trip Title, Vehicle, Method & Dates */}
          <div className="card">
            <div className="grid-form-2">
              <div>
                <label className="label-text" htmlFor="uc-trip-title">
                  {isLocal ? 'Local Trip Title' : isOneDay ? 'One-Day Trip Title' : 'Tour Package Title'}
                </label>
                <input
                  id="uc-trip-title"
                  type="text"
                  className="input-field"
                  placeholder="Optional title for quotation"
                  value={isMulti ? multiDayStore.tourName : singleStore.tripName}
                  onChange={(e) =>
                    isMulti ? multiDayStore.setTourName(e.target.value) : singleStore.setTripName(e.target.value)
                  }
                  style={{ fontWeight: 600 }}
                />
              </div>
              <div>
                <VehicleSelect
                  inputId="uc-vehicle"
                  label="Select Vehicle"
                  value={activeVehicleName}
                  onChange={(name) =>
                    isMulti ? multiDayStore.setVehicleName(name) : singleStore.setVehicleName(name)
                  }
                />
              </div>
            </div>

            <div className="grid-form-auto" style={{ marginTop: '11px', paddingTop: '10px', borderTop: '1px solid var(--border-subtle)' }}>
              <div>
                <label className="label-text" htmlFor="uc-method">Tariff Method</label>
                <select
                  id="uc-method"
                  className="input-field"
                  value={quote.method === 'km_wise' ? 'km_wise' : 'day_rent'}
                  onChange={(e) => updateAdj('method', e.target.value)}
                >
                  <option value="day_rent">Day-Rent (Incl. KM + Extra KM)</option>
                  <option value="km_wise">KM-Based (Per-KM Rate)</option>
                </select>
              </div>
              <div>
                <label className="label-text" htmlFor="uc-start-date">Trip Start Date</label>
                <input
                  id="uc-start-date"
                  type="date"
                  className="input-field"
                  value={activeCustomer.pickup_date || ''}
                  onChange={(e) => (isMulti ? multiDayStore.setCustomerField('pickup_date', e.target.value) : singleStore.setCustomerField('pickup_date', e.target.value))}
                />
              </div>
              <div>
                <label className="label-text" htmlFor="uc-end-date">Trip End Date</label>
                <input
                  id="uc-end-date"
                  type="date"
                  className="input-field"
                  value={activeCustomer.return_date || ''}
                  onChange={(e) => (isMulti ? multiDayStore.setCustomerField('return_date', e.target.value) : singleStore.setCustomerField('return_date', e.target.value))}
                />
              </div>
              {!isMulti && (
                <div>
                  <label className="label-text" htmlFor="uc-trip-days">Number of Days</label>
                  <input
                    id="uc-trip-days"
                    type="number"
                    min="1"
                    max="90"
                    className="input-field tabular"
                    value={manualDaysByMode[tripMode] ?? (dateInfo.days || 1)}
                    onChange={(e) => {
                      const raw = e.target.value;
                      setManualDaysByMode((p) => ({
                        ...p,
                        [tripMode]: raw === '' ? null : Math.max(1, Math.min(90, parseInt(raw, 10) || 1)),
                      }));
                    }}
                  />
                </div>
              )}
              <div>
                <label className="label-text" htmlFor="uc-driver-days">Driver Batta Days</label>
                <input
                  id="uc-driver-days"
                  type="number"
                  min="0"
                  max="90"
                  className="input-field tabular"
                  placeholder={`Auto (${quote.chargeable_days}d)`}
                  value={driverDaysByMode[tripMode] ?? ''}
                  onChange={(e) => setDriverDaysByMode((p) => ({ ...p, [tripMode]: e.target.value }))}
                />
              </div>
            </div>

            {dateInfo.days != null && !dateInfo.invalid && (
              <div style={{ marginTop: '8px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                <span className="badge badge-manual tabular">Date Span: {dateInfo.days} {dateInfo.days === 1 ? 'Day' : 'Days'}</span>
                {isMulti && dateInfo.days !== multiDayStore.days.length && (
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ minHeight: '28px', padding: '2px 9px', fontSize: '0.72rem' }}
                    onClick={() => {
                      if (dateInfo.days < multiDayStore.days.length) setPendingShrinkCount(dateInfo.days);
                      else {
                        multiDayStore.setDayCount(dateInfo.days);
                        flashNotice(`Synced tour itinerary to ${dateInfo.days} day(s).`);
                      }
                    }}
                  >
                    Sync Days to Dates ({dateInfo.days})
                  </button>
                )}
              </div>
            )}

            {isMulti && (
              <div style={{ marginTop: '12px', paddingTop: '10px', borderTop: '1px solid var(--border-subtle)', display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: '10px' }}>
                <div>
                  <label className="label-text" htmlFor="uc-day-count">Number of Travel Days</label>
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <input
                      id="uc-day-count"
                      type="number"
                      min="0"
                      max="90"
                      className="input-field tabular"
                      style={{ width: '80px', fontWeight: 700 }}
                      value={dayCountInput !== '' ? dayCountInput : multiDayStore.days.length}
                      onChange={(e) => setDayCountInput(e.target.value)}
                    />
                    <button
                      type="button"
                      className="btn-secondary"
                      style={{ minHeight: '42px', padding: '0 12px', fontSize: '0.78rem' }}
                      onClick={() => {
                        const raw = dayCountInput !== '' ? dayCountInput : multiDayStore.days.length;
                        const target = Math.max(0, Math.min(90, parseInt(raw, 10) || 0));
                        setDayCountInput('');
                        if (target < multiDayStore.days.length) setPendingShrinkCount(target);
                        else {
                          multiDayStore.setDayCount(target);
                          flashNotice(`Tour set to ${target} day(s).`);
                        }
                      }}
                    >
                      Set Days
                    </button>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn-primary"
                  style={{ minHeight: '42px' }}
                  onClick={() => {
                    const added = multiDayStore.addDay();
                    flashNotice(`Added Day ${added.day_number}.`);
                  }}
                >
                  <Plus size={14} /> Add Day
                </button>
              </div>
            )}
          </div>

          {/* Multi-Day Day Selector Strip */}
          {isMulti && (
            <div className="h-scroll-strip" style={{ gap: '7px', paddingBottom: '4px' }}>
              {multiDayStore.days.map((d) => {
                const active = currentDay?.id === d.id;
                const dMetric = multiDayMetrics?.breakdown?.find((x) => x.id === d.id);
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => {
                      multiDayStore.setActiveDayId(d.id);
                      setEditingStopId(null);
                    }}
                    style={{
                      padding: '7px 12px',
                      borderRadius: 'var(--radius-md)',
                      border: active ? '1.5px solid var(--accent-brand)' : '1px solid var(--border-subtle)',
                      background: active ? 'var(--accent-gold-subtle)' : 'var(--bg-surface)',
                      textAlign: 'left',
                      whiteSpace: 'nowrap',
                      flexShrink: 0,
                    }}
                  >
                    <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-heading)' }}>
                      Day {d.day_number}
                    </div>
                    <div className="tabular" style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                      {formatKm(dMetric?.total_km ?? 0)} km
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* Locations Card */}
          {isMulti && !currentDay ? (
            <div className="card" style={{ textAlign: 'center', padding: '32px 18px' }}>
              <CalendarDays size={30} color="var(--accent-gold)" style={{ margin: '0 auto 8px' }} />
              <h2 style={{ fontSize: '1rem', fontWeight: 700, marginBottom: '4px' }}>No tour days yet</h2>
              <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginBottom: '12px' }}>
                Add days above to build your South India itinerary across TN, Kerala, Karnataka, AP, Telangana &amp; Puducherry.
              </p>
              <button type="button" className="btn-primary" onClick={() => multiDayStore.addDay()}>
                <Plus size={14} /> Add Day 1
              </button>
            </div>
          ) : (
            <div className="card">
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <h2 style={{ fontSize: '0.98rem', fontWeight: 700 }}>
                    {isMulti ? `Day ${currentDay.day_number} Locations` : 'Route & Destinations'}
                  </h2>
                  {activeRouteSource && <DistanceBadge source={activeRouteSource} />}
                </div>
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                  {isMulti && currentDay && (
                    <button type="button" className="btn-danger" style={{ minHeight: '32px', padding: '4px 9px', fontSize: '0.74rem' }} onClick={() => setPendingRemoveDay(currentDay)}>
                      <Trash2 size={12} /> Delete Day {currentDay.day_number}
                    </button>
                  )}
                  {!isMulti && activeStops.length > 0 && (
                    <button type="button" className="btn-secondary" style={{ minHeight: '32px', padding: '4px 9px', fontSize: '0.74rem', color: 'var(--accent-rose)' }} onClick={() => setConfirmClearRoute(true)}>
                      <RotateCcw size={12} /> Clear
                    </button>
                  )}
                </div>
              </div>

              {isMulti && currentDay && (
                <div className="grid-form-2" style={{ marginBottom: '11px' }}>
                  <div>
                    <label className="label-text" htmlFor={`uc-day-title-${currentDay.id}`}>Day {currentDay.day_number} Title</label>
                    <input
                      id={`uc-day-title-${currentDay.id}`}
                      type="text"
                      className="input-field"
                      placeholder={`Day ${currentDay.day_number} summary`}
                      value={currentDay.title}
                      onChange={(e) => multiDayStore.updateDayProperty(currentDay.id, 'title', e.target.value)}
                    />
                  </div>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '2px' }}>
                      <span className="label-text" style={{ marginBottom: 0, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <BedDouble size={12} /> Overnight Halt
                      </span>
                      {currentDayPos < multiDayStore.days.length - 1 && (
                        <button type="button" style={{ fontSize: '0.68rem', fontWeight: 700, color: 'var(--text-gold)' }} onClick={() => multiDayStore.syncNextDayStartFromHalt(currentDay.id)}>
                          Sync → Day {currentDay.day_number + 1}
                        </button>
                      )}
                    </div>
                    <LocationInput
                      key={`uc-halt-${currentDay.id}-${currentDay.overnight_halt || ''}`}
                      inputId={`uc-halt-${currentDay.id}`}
                      initialQuery={currentDay.overnight_halt || ''}
                      placeholder="Select halt location..."
                      submitLabel="Set"
                      onSelectLocation={(loc) => multiDayStore.updateDayProperty(currentDay.id, 'overnight_halt', loc.name)}
                    />
                  </div>
                </div>
              )}

              {activeStops.length === 0 ? (
                <div className="card-inset" style={{ textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.82rem', marginBottom: '12px' }}>
                  No locations added yet. Pick from TN, Kerala, Karnataka, AP, Telangana, Puducherry or type any custom place.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '7px', marginBottom: '12px' }}>
                  {activeStops.map((stop, idx) => {
                    const isStart = idx === 0;
                    const isEnd = idx === activeStops.length - 1 && activeStops.length > 1;
                    const isEditing = editingStopId === stop.id;
                    return (
                      <div key={stop.id} style={{ padding: '9px 10px', borderRadius: 'var(--radius-md)', background: 'var(--bg-surface-elevated)', border: isEditing ? '1px solid var(--accent-gold)' : '1px solid var(--border-subtle)' }}>
                        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: '1 1 150px', minWidth: 0 }}>
                            <span style={{ width: '24px', height: '24px', borderRadius: '50%', background: isStart ? 'var(--accent-brand)' : isEnd ? 'var(--accent-gold)' : 'var(--bg-surface)', color: isStart || isEnd ? '#fff' : 'var(--text-heading)', border: '1px solid var(--border-medium)', fontSize: '0.73rem', fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                              {idx + 1}
                            </span>
                            <div style={{ minWidth: 0 }}>
                              <div style={{ fontSize: '0.86rem', fontWeight: 600, wordBreak: 'break-word' }}>{stop.name}</div>
                              <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                                {isStart ? 'Starting Location' : isEnd ? 'Final Destination' : `Stop #${idx}`}
                                {stop.lat == null ? ' • Enter manual KM' : ''}
                              </div>
                            </div>
                          </div>
                          <div style={{ display: 'flex', gap: '3px', marginLeft: 'auto' }}>
                            <button type="button" className="btn-icon" aria-label={`Edit ${stop.name}`} onClick={() => setEditingStopId(isEditing ? null : stop.id)}><Edit2 size={13} /></button>
                            <button type="button" className="btn-icon" disabled={idx === 0} aria-label={`Move ${stop.name} up`} onClick={() => (isMulti ? multiDayStore.reorderStopsInDay(currentDay.id, idx, idx - 1) : singleStore.reorderStops(idx, idx - 1))}><MoveUp size={13} /></button>
                            <button type="button" className="btn-icon" disabled={idx === activeStops.length - 1} aria-label={`Move ${stop.name} down`} onClick={() => (isMulti ? multiDayStore.reorderStopsInDay(currentDay.id, idx, idx + 1) : singleStore.reorderStops(idx, idx + 1))}><MoveDown size={13} /></button>
                            <button type="button" className="btn-icon" style={{ color: 'var(--accent-rose)' }} aria-label={`Remove ${stop.name}`} onClick={() => setPendingRemoveStop(stop)}><Trash2 size={13} /></button>
                          </div>
                        </div>
                        {isEditing && (
                          <div style={{ marginTop: '8px', paddingTop: '8px', borderTop: '1px solid var(--border-subtle)' }}>
                            <LocationInput
                              inputId={`uc-edit-${stop.id}`}
                              initialQuery={stop.name}
                              submitLabel="Save"
                              onSelectLocation={(loc) => {
                                const res = isMulti
                                  ? multiDayStore.updateStopInDay(currentDay.id, stop.id, loc)
                                  : singleStore.updateStop(stop.id, loc);
                                if (res && !res.ok) setValidationMsg(res.error);
                                else {
                                  setEditingStopId(null);
                                  setValidationMsg('');
                                }
                              }}
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              <LocationInput
                inputId="uc-add-stop"
                label={activeStops.length === 0 ? 'Add Starting Location' : 'Add Stop / Final Destination'}
                placeholder="Search South India (TN, KL, KA, AP, TS, PY) or custom..."
                onSelectLocation={(loc) => {
                  const res = isMulti
                    ? multiDayStore.addStopToDay(currentDay.id, loc)
                    : singleStore.addStop(loc);
                  if (res && !res.ok) setValidationMsg(res.error);
                  else setValidationMsg('');
                }}
              />

              <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '10px', padding: '9px 11px', borderRadius: 'var(--radius-md)', background: 'var(--card-inner-bg)', border: '1px solid var(--border-subtle)', fontSize: '0.82rem', cursor: 'pointer' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '7px', fontWeight: 600 }}>
                  <Repeat size={14} color="var(--accent-gold)" /> Return to starting location
                </span>
                <input
                  type="checkbox"
                  checked={isMulti ? Boolean(currentDay?.includeReturn) : Boolean(singleStore.includeReturn)}
                  onChange={(e) =>
                    isMulti
                      ? multiDayStore.updateDayProperty(currentDay.id, 'includeReturn', e.target.checked)
                      : singleStore.setIncludeReturn(e.target.checked)
                  }
                  style={{ width: '17px', height: '17px', accentColor: 'var(--accent-gold)' }}
                />
              </label>

              {activeStops.length >= 2 && (
                <div className="route-sequence" style={{ marginTop: '10px' }}>
                  {((isMulti ? currentDay?.includeReturn : singleStore.includeReturn)
                    ? [...activeStops, activeStops[0]]
                    : activeStops
                  ).map((st, idx, arr) => (
                    <React.Fragment key={`${st.id}-${idx}`}>
                      <span className="route-pill">{st.name}</span>
                      {idx < arr.length - 1 && <ArrowRight size={12} color="var(--text-muted)" />}
                    </React.Fragment>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Admin Detailed Distance Breakdown (NOT shown in Customer PDF!) */}
          <div className="card">
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
              <div>
                <h2 style={{ fontSize: '0.96rem', fontWeight: 700 }}>Admin View — Route Distances</h2>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Internal only — hidden from customer PDF</div>
              </div>
              <button
                type="button"
                className="btn-secondary"
                style={{ minHeight: '32px', padding: '4px 10px', fontSize: '0.74rem' }}
                disabled={activeCalcBusy || activeStops.length < 2}
                onClick={() => (isMulti ? multiDayStore.calculateDayDistances(currentDay.id) : singleStore.calculateDistances())}
              >
                <RefreshCw size={12} className={activeCalcBusy ? 'spin' : undefined} /> Recalculate
              </button>
            </div>

            {activeLegs.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '10px' }}>
                {activeLegs.map((leg) => (
                  <div key={leg.leg_key} className="card-inset" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '8px', fontSize: '0.79rem' }}>
                    <div style={{ flex: '1 1 150px', minWidth: 0 }}>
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
                        style={{ width: '78px', minHeight: '32px', fontSize: '0.76rem' }}
                        placeholder="KM"
                        value={manualDrafts[leg.leg_key] ?? ''}
                        onChange={(e) => setManualDrafts((p) => ({ ...p, [leg.leg_key]: e.target.value }))}
                      />
                      <button type="button" className="btn-secondary" style={{ minHeight: '32px', padding: '0 8px', fontSize: '0.72rem' }} onClick={() => handleApplyManualLeg(leg.leg_key)}>Set</button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="card-inset">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px', marginBottom: '5px', flexWrap: 'wrap' }}>
                <label className="label-text" htmlFor="uc-total-km-override" style={{ marginBottom: 0 }}>
                  {isMulti ? 'Day Total KM Override' : 'Total Distance Override (KM)'}
                </label>
                {activeManualOverride != null && <DistanceBadge source="TOTAL_OVERRIDE" />}
              </div>
              <input
                id="uc-total-km-override"
                type="number"
                min="0"
                step="0.5"
                className="input-field tabular"
                placeholder={`Auto distance: ${formatKm(isMulti ? currentDay?.actual_km || 0 : singleStore.totalKm || 0)} km`}
                value={activeManualOverride ?? ''}
                onChange={(e) => {
                  const res = isMulti
                    ? multiDayStore.setDayTotalKmOverride(currentDay.id, e.target.value)
                    : singleStore.setManualTotalKmOverride(e.target.value);
                  if (res && !res.ok) setValidationMsg(res.error);
                  else setValidationMsg('');
                }}
              />
            </div>
          </div>

          {/* Toll & Parking Charges (Direct Total OR Multiple Entries — Auto-Summed, Zero Double-Counting) */}
          <div className="card">
            <div style={{ display: 'flex', alignItems: 'center', gap: '7px', marginBottom: '10px' }}>
              <Receipt size={16} color="var(--accent-gold)" />
              <h2 style={{ fontSize: '0.96rem', fontWeight: 700 }}>Toll &amp; Parking Charges</h2>
            </div>

            <div className="grid-form-2" style={{ gap: '12px' }}>
              {/* TOLL */}
              <div className="card-inset" style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-heading)' }}>Toll Charges</span>
                  <span className="badge badge-gold tabular">Total: ₹{formatINR(quote.toll)}</span>
                </div>
                {tollEntries.length === 0 ? (
                  <input
                    id="uc-toll-total"
                    type="number"
                    min="0"
                    step="10"
                    aria-label="Total Toll Charges"
                    className="input-field tabular"
                    placeholder={`Default: ₹${Number(currentRule.toll_value || 0)}`}
                    value={tollTotalByMode[tripMode]}
                    onChange={(e) => setTollTotalByMode((p) => ({ ...p, [tripMode]: e.target.value }))}
                  />
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                    {tollEntries.map((item) => (
                      <div key={item.id} style={{ display: 'flex', gap: '5px', alignItems: 'center' }}>
                        <input type="text" className="input-field" style={{ flex: 1, minHeight: '34px', fontSize: '0.78rem' }} placeholder="Toll plaza" value={item.label} onChange={(e) => updateChargeLine('toll', item.id, 'label', e.target.value)} />
                        <input type="number" min="0" step="10" className="input-field tabular" style={{ width: '82px', minHeight: '34px', fontSize: '0.78rem' }} placeholder="₹" value={item.amount} onChange={(e) => updateChargeLine('toll', item.id, 'amount', e.target.value)} />
                        <button type="button" className="btn-icon" style={{ color: 'var(--accent-rose)' }} aria-label="Remove toll entry" onClick={() => removeChargeLine('toll', item.id)}><Trash2 size={13} /></button>
                      </div>
                    ))}
                  </div>
                )}
                <button type="button" className="btn-secondary" style={{ minHeight: '30px', padding: '2px 9px', fontSize: '0.73rem', alignSelf: 'flex-start' }} onClick={() => addChargeLine('toll')}>
                  <Plus size={12} /> Add Toll Entry
                </button>
              </div>

              {/* PARKING */}
              <div className="card-inset" style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-heading)' }}>Parking Charges</span>
                  <span className="badge badge-gold tabular">Total: ₹{formatINR(quote.parking)}</span>
                </div>
                {parkEntries.length === 0 ? (
                  <input
                    id="uc-parking-total"
                    type="number"
                    min="0"
                    step="10"
                    aria-label="Total Parking Charges"
                    className="input-field tabular"
                    placeholder={`Default: ₹${Number(currentRule.parking_value || 0)}`}
                    value={parkTotalByMode[tripMode]}
                    onChange={(e) => setParkTotalByMode((p) => ({ ...p, [tripMode]: e.target.value }))}
                  />
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                    {parkEntries.map((item) => (
                      <div key={item.id} style={{ display: 'flex', gap: '5px', alignItems: 'center' }}>
                        <input type="text" className="input-field" style={{ flex: 1, minHeight: '34px', fontSize: '0.78rem' }} placeholder="Location" value={item.label} onChange={(e) => updateChargeLine('parking', item.id, 'label', e.target.value)} />
                        <input type="number" min="0" step="10" className="input-field tabular" style={{ width: '82px', minHeight: '34px', fontSize: '0.78rem' }} placeholder="₹" value={item.amount} onChange={(e) => updateChargeLine('parking', item.id, 'amount', e.target.value)} />
                        <button type="button" className="btn-icon" style={{ color: 'var(--accent-rose)' }} aria-label="Remove parking entry" onClick={() => removeChargeLine('parking', item.id)}><Trash2 size={13} /></button>
                      </div>
                    ))}
                  </div>
                )}
                <button type="button" className="btn-secondary" style={{ minHeight: '30px', padding: '2px 9px', fontSize: '0.73rem', alignSelf: 'flex-start' }} onClick={() => addChargeLine('parking')}>
                  <Plus size={12} /> Add Parking Entry
                </button>
              </div>
            </div>
          </div>

          <CustomerInfoCard
            customer={activeCustomer}
            onChangeField={(k, v) => (isMulti ? multiDayStore.setCustomerField(k, v) : singleStore.setCustomerField(k, v))}
            showReturnDate={isMulti}
          />
        </div>

        {/* RIGHT COLUMN: Automatic Price Breakdown (Admin View) + Customer PDF Actions */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', minWidth: 0 }}>
          {/* Prominent Auto-Calculated Summary Card */}
          <div id="uc-summary" className="card card-highlight">
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px', marginBottom: '12px' }}>
              <div>
                <div className="label-text" style={{ marginBottom: '2px' }}>
                  {TRIP_MODES.find((m) => m.id === tripMode)?.label} • {quote.method_label}
                </div>
                <h2 style={{ fontSize: '1.08rem', fontWeight: 800 }}>{activeVehicleName || 'Select Vehicle'}</h2>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '4px' }}>
                <span className="badge badge-gold tabular">{formatKm(quote.total_km)} km • {quote.chargeable_days}d</span>
                {backendVerify.status === 'verified' && (
                  <span className={`badge ${backendVerify.matched ? 'badge-live' : 'badge-error'}`} style={{ fontSize: '0.6rem' }}>
                    <ShieldCheck size={10} /> {backendVerify.matched ? 'Backend Verified' : 'Check Sync'}
                  </span>
                )}
              </div>
            </div>

            {tripValidations.length > 0 && (
              <div className="alert-bar alert-info" style={{ fontSize: '0.73rem', flexDirection: 'column', gap: '2px', marginBottom: '10px', padding: '7px 10px' }}>
                {tripValidations.map((m, idx) => (
                  <div key={`tv-${idx}`}>• {m}</div>
                ))}
              </div>
            )}

            {/* Day-wise internal route distances (pooled KM used for Day-Rent!) */}
            {isMulti && multiDayMetrics?.breakdown?.length > 0 && (
              <div className="card-inset" style={{ marginBottom: '10px', fontSize: '0.76rem' }}>
                <div style={{ fontWeight: 700, color: 'var(--text-heading)', marginBottom: '5px' }}>
                  Day-Wise Internal Distances (Hidden from Customer PDF)
                </div>
                {multiDayMetrics.breakdown.map((d) => (
                  <div key={`adm-d-${d.id}`} style={{ display: 'flex', justifyContent: 'space-between', padding: '2px 0', borderBottom: '1px solid var(--border-subtle)' }}>
                    <span>Day {d.day_number}{d.title ? `: ${d.title}` : ''}</span>
                    <strong className="tabular">{formatKm(d.total_km)} km</strong>
                  </div>
                ))}
                <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: '4px', fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                  <span>Pooled Total Coverage</span>
                  <strong className="tabular">{formatKm(quote.total_km)} km</strong>
                </div>
              </div>
            )}

            {/* Internal Charge Lines + Configuration Source Tags */}
            <div className="card-inset" style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '0.82rem', marginBottom: '12px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                <span>{quote.method === 'km_wise' || quote.method === 'per_km' || quote.method === 'per_km_flat' ? 'KM Charge' : `Base Day Rent (${quote.chargeable_days}d)`}</span>
                <strong className="tabular">₹{formatINR(quote.base_rental)}</strong>
              </div>
              {quote.method !== 'km_wise' && quote.method !== 'per_km' && quote.method !== 'per_km_flat' && (
                <>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', fontSize: '0.77rem', color: 'var(--text-muted)' }}>
                    <span>Included KM ({quote.chargeable_days}d × {quote.included_km_per_day})</span>
                    <span className="tabular">{formatKm(quote.included_km)} km</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', fontSize: '0.77rem', color: 'var(--text-muted)' }}>
                    <span>Extra KM</span>
                    <span className="tabular">{formatKm(quote.extra_km)} km</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                    <span>Extra KM Charge</span>
                    <strong className="tabular">₹{formatINR(quote.extra_km_charge)}</strong>
                  </div>
                </>
              )}
              {quote.fuel_charge > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                  <span>Fuel Charges</span>
                  <strong className="tabular">₹{formatINR(quote.fuel_charge)}</strong>
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                <span>Driver Batta ({quote.driver_days}d) <span className="badge badge-manual" style={{ fontSize: '0.57rem', marginLeft: '4px' }}>{SOURCE_LABELS[quote.driver_bata_source]}</span></span>
                <strong className="tabular">₹{formatINR(quote.driver_bata)}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                <span>Toll {quote.toll_is_estimate && quote.toll > 0 ? '(Est.)' : ''}{tollEntries.length > 0 ? ` (${tollEntries.length})` : ''}</span>
                <strong className="tabular">₹{formatINR(quote.toll)}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                <span>Parking {quote.parking_is_estimate && quote.parking > 0 ? '(Est.)' : ''}{parkEntries.length > 0 ? ` (${parkEntries.length})` : ''}</span>
                <strong className="tabular">₹{formatINR(quote.parking)}</strong>
              </div>
              {quote.other > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                  <span>{quote.other_label}</span>
                  <strong className="tabular">₹{formatINR(quote.other)}</strong>
                </div>
              )}
              {quote.discount > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', color: 'var(--accent-emerald)' }}>
                  <span>Discount</span>
                  <strong className="tabular">−₹{formatINR(quote.discount)}</strong>
                </div>
              )}
              <div style={{ height: '1px', background: 'var(--border-subtle)', margin: '2px 0' }} />
              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                <strong>Internal Formula:</strong> {quote.internal_formula}
              </div>
            </div>

            {/* Final Price Box (solid light fill — zero gradients!) */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', padding: '14px 16px', borderRadius: 'var(--radius-md)', background: 'var(--accent-gold-subtle)', border: '1.5px solid var(--accent-gold)', marginBottom: '12px' }}>
              <div>
                <div style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-gold)' }}>Final Trip Price</div>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Total Coverage: {formatKm(quote.total_km)} km</div>
              </div>
              <div className="tabular" style={{ fontSize: 'clamp(1.38rem, 5vw, 1.7rem)', fontWeight: 800, color: 'var(--text-heading)' }}>
                ₹{formatINR(quote.final_amount)}
              </div>
            </div>

            {/* Export Actions */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <button type="button" className="btn-primary" style={{ width: '100%' }} onClick={handleDownloadPdf} disabled={isDownloadingPdf}>
                {isDownloadingPdf ? <Loader2 size={15} className="spin" /> : <FileDown size={15} />}
                Download Customer PDF
              </button>
              <button type="button" className="btn-secondary" style={{ width: '100%' }} onClick={() => setShowPreview(true)}>
                <Eye size={15} /> Preview Customer Quotation
              </button>
              <div className="grid-form-2">
                <button type="button" className="btn-secondary" onClick={handleCopyWhatsApp}>
                  {isCopied ? <Check size={14} color="var(--accent-emerald)" /> : <Copy size={14} />}
                  {isCopied ? 'Copied!' : 'Copy WhatsApp'}
                </button>
                <button type="button" className="btn-secondary" onClick={handleOpenWhatsApp}>
                  <MessageCircle size={14} color="var(--accent-emerald)" /> WhatsApp
                </button>
                <button type="button" className="btn-secondary" onClick={() => window.print()}>
                  <Printer size={14} /> Print Quote
                </button>
                <button type="button" className="btn-secondary" onClick={handleSaveToHistory} disabled={isSaving}>
                  <BookmarkPlus size={14} /> Save Quote
                </button>
              </div>
            </div>
          </div>

          {/* Collapsible Admin Adjustments (only when an override is needed) */}
          <div className="card no-print">
            <button
              type="button"
              onClick={() => setShowAdminAdj((v) => !v)}
              aria-expanded={showAdminAdj}
              style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-heading)' }}
            >
              <span>Admin Adjustments (Optional Overrides)</span>
              {showAdminAdj ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            </button>
            {showAdminAdj && (
              <div style={{ marginTop: '12px', paddingTop: '10px', borderTop: '1px solid var(--border-subtle)' }}>
                <p style={{ fontSize: '0.73rem', color: 'var(--text-muted)', marginBottom: '9px' }}>
                  Leave blank to use automatic vehicle &amp; central tariff settings. Overrides apply only to this quotation and replace (never double-charge) the automatic allowance.
                </p>
                <div className="grid-form-auto" style={{ marginBottom: '10px' }}>
                  <div>
                    <label className="label-text">Method Override</label>
                    <select className="input-field" value={currentAdj.method || ''} onChange={(e) => updateAdj('method', e.target.value || undefined)}>
                      <option value="">Use Default</option>
                      <option value="day_rent">Day Rent + Incl./Extra KM</option>
                      <option value="km_wise">Per-KM Basis</option>
                      <option value="day_rent_fuel">Day Rent + Fuel/KM</option>
                    </select>
                  </div>
                  <div><label className="label-text">Day Rent (₹)</label><input type="number" min="0" className="input-field tabular" placeholder="Auto" value={currentAdj.day_rent ?? ''} onChange={(e) => updateAdj('day_rent', parseNullableAdj(e.target.value))} /></div>
                  <div><label className="label-text">Incl. KM / Day</label><input type="number" min="0" className="input-field tabular" placeholder="Auto" value={currentAdj.included_km ?? ''} onChange={(e) => updateAdj('included_km', parseNullableAdj(e.target.value))} /></div>
                  <div><label className="label-text">Extra KM Rate (₹)</label><input type="number" min="0" className="input-field tabular" placeholder="Auto" value={currentAdj.extra_km_rate ?? ''} onChange={(e) => updateAdj('extra_km_rate', parseNullableAdj(e.target.value))} /></div>
                  <div><label className="label-text">Per-KM Rate (₹)</label><input type="number" min="0" className="input-field tabular" placeholder="Auto" value={currentAdj.km_rate ?? ''} onChange={(e) => updateAdj('km_rate', parseNullableAdj(e.target.value))} /></div>
                  <div><label className="label-text">Total Driver Batta (₹)</label><input type="number" min="0" className="input-field tabular" placeholder="Auto" value={currentAdj.driver_bata ?? ''} onChange={(e) => updateAdj('driver_bata', parseNullableAdj(e.target.value))} /></div>
                  <div><label className="label-text">Total Toll (₹)</label><input type="number" min="0" className="input-field tabular" placeholder="Auto Est." value={currentAdj.toll ?? ''} onChange={(e) => updateAdj('toll', parseNullableAdj(e.target.value))} /></div>
                  <div><label className="label-text">Total Parking (₹)</label><input type="number" min="0" className="input-field tabular" placeholder="Auto Est." value={currentAdj.parking ?? ''} onChange={(e) => updateAdj('parking', parseNullableAdj(e.target.value))} /></div>
                  <div><label className="label-text">Other Charges (₹)</label><input type="number" min="0" className="input-field tabular" placeholder="Auto" value={currentAdj.other ?? ''} onChange={(e) => updateAdj('other', parseNullableAdj(e.target.value))} /></div>
                  <div><label className="label-text">Discount (₹)</label><input type="number" min="0" className="input-field tabular" placeholder="0" value={currentAdj.discount ?? ''} onChange={(e) => updateAdj('discount', parseNullableAdj(e.target.value))} /></div>
                </div>
                <button type="button" className="btn-secondary" style={{ minHeight: '34px', fontSize: '0.76rem' }} onClick={resetModeAdj}>
                  <RotateCcw size={13} /> Clear Overrides
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Customer Quotation Preview Modal */}
      <QuotationPreviewModal
        open={showPreview}
        payload={customerPayload}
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
        message={`Remove "${pendingRemoveStop?.name}"?`}
        confirmLabel="Remove"
        onCancel={() => setPendingRemoveStop(null)}
        onConfirm={() => {
          if (pendingRemoveStop) {
            if (isMulti && currentDay) multiDayStore.removeStopFromDay(currentDay.id, pendingRemoveStop.id);
            else singleStore.removeStop(pendingRemoveStop.id);
          }
          setPendingRemoveStop(null);
        }}
      />

      <ConfirmModal
        open={Boolean(pendingRemoveDay)}
        title="Delete Tour Day"
        message={`Delete Day ${pendingRemoveDay?.day_number || ''}?`}
        confirmLabel="Delete Day"
        onCancel={() => setPendingRemoveDay(null)}
        onConfirm={() => {
          if (pendingRemoveDay) multiDayStore.removeDay(pendingRemoveDay.id);
          setPendingRemoveDay(null);
        }}
      />

      <ConfirmModal
        open={pendingShrinkCount !== null}
        title="Reduce Days?"
        message={`Reduce from ${multiDayStore.days.length} to ${pendingShrinkCount} day(s)? Trailing days will be removed.`}
        confirmLabel="Reduce"
        onCancel={() => setPendingShrinkCount(null)}
        onConfirm={() => {
          if (pendingShrinkCount !== null) multiDayStore.setDayCount(pendingShrinkCount);
          setPendingShrinkCount(null);
        }}
      />

      <ConfirmModal
        open={confirmClearRoute}
        title="Clear Route"
        message="Remove all locations and manual distances for this trip mode?"
        confirmLabel="Clear"
        onCancel={() => setConfirmClearRoute(false)}
        onConfirm={() => { singleStore.resetRoute(); setManualDrafts({}); setConfirmClearRoute(false); }}
      />
      </div>

      {/* Strict CUSTOMER-ONLY A4 Print Sheet (NO leg distances, NO daily KM/costs, NO internal formulas!) */}
      <div className="print-only" style={{ fontSize: '9.5pt', color: '#0f172a', lineHeight: 1.4 }}>
        <div style={{ textAlign: 'center', borderBottom: '2px solid #b45309', paddingBottom: '8px', marginBottom: '12px' }}>
          <img
            src="/Centered%20Rithish%20Tours%20Logo.png"
            alt="Rithish Tours & Travels"
            className="print-logo-img"
          />
          <h1 style={{ fontSize: '15pt', fontWeight: 800, marginBottom: '2px' }}>
            {String(company.name || 'Rithish Tours & Travels').toUpperCase()}
          </h1>
          <div style={{ fontSize: '9pt', fontWeight: 600, marginBottom: '2px' }}>
            {company.tagline || 'South India Tour Packages & Tourist Vehicle Rentals'}
          </div>
          <div style={{ fontSize: '8pt' }}>
            {[company.address, company.phone && `Phone: ${company.phone}`, company.email && `Email: ${company.email}`, company.website].filter(Boolean).join(' | ')}
          </div>
        </div>

        <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: '12px', fontSize: '8.8pt' }}>
          <tbody>
            <tr>
              <td style={{ padding: '5px 8px', border: '1px solid #cbd5e1', width: '55%' }}><strong>Quotation #:</strong> {customerPayload.quotation_number}</td>
              <td style={{ padding: '5px 8px', border: '1px solid #cbd5e1' }}><strong>Trip Type:</strong> {printTripLabel}</td>
            </tr>
            <tr>
              <td style={{ padding: '5px 8px', border: '1px solid #cbd5e1' }}><strong>Quotation Title:</strong> {customerPayload.title}</td>
              <td style={{ padding: '5px 8px', border: '1px solid #cbd5e1' }}><strong>Vehicle:</strong> {customerPayload.vehicle_name}</td>
            </tr>
            <tr>
              <td style={{ padding: '5px 8px', border: '1px solid #cbd5e1' }}><strong>Customer:</strong> {activeCustomer.name || '—'} {activeCustomer.phone ? `(${activeCustomer.phone})` : ''}</td>
              <td style={{ padding: '5px 8px', border: '1px solid #cbd5e1' }}><strong>Duration:</strong> {printDetails.duration_label}</td>
            </tr>
            <tr>
              <td style={{ padding: '5px 8px', border: '1px solid #cbd5e1' }}>
                <strong>Travel Dates:</strong> {activeCustomer.pickup_date || '—'}{activeCustomer.return_date ? ` to ${activeCustomer.return_date}` : ''}{activeCustomer.pickup_time ? ` (${activeCustomer.pickup_time})` : ''}
              </td>
              <td style={{ padding: '5px 8px', border: '1px solid #cbd5e1' }}><strong>Total KM Coverage:</strong> {formatKm(customerPayload.total_km)} km</td>
            </tr>
            <tr>
              <td style={{ padding: '5px 8px', border: '1px solid #cbd5e1' }}><strong>Starting Location:</strong> {printDetails.starting_location || '—'}</td>
              <td style={{ padding: '5px 8px', border: '1px solid #cbd5e1' }}><strong>Final Destination:</strong> {printDetails.final_destination || '—'}</td>
            </tr>
            <tr>
              <td style={{ padding: '5px 8px', border: '1px solid #cbd5e1' }}><strong>Tariff Method:</strong> {printDetails.method_label || 'Day-Rent'}</td>
              <td style={{ padding: '5px 8px', border: '1px solid #cbd5e1' }}><strong>Passengers:</strong> {activeCustomer.passengers || '—'}</td>
            </tr>
            {activeCustomer.pickup_address && (
              <tr>
                <td colSpan={2} style={{ padding: '5px 8px', border: '1px solid #cbd5e1' }}><strong>Pickup Address:</strong> {activeCustomer.pickup_address}</td>
              </tr>
            )}
          </tbody>
        </table>

        {isMulti && printDetails.itinerary_names_only?.length > 0 ? (
          <div style={{ marginBottom: '12px' }}>
            <div style={{ fontWeight: 700, fontSize: '9.5pt', marginBottom: '4px' }}>Destination Summary</div>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '8.5pt' }}>
              <tbody>
                {printDetails.itinerary_names_only.map((d) => (
                  <tr key={`pr-d-${d.day_number}`}>
                    <td style={{ padding: '4px 8px', border: '1px solid #cbd5e1', width: '18%' }}><strong>Day {d.day_number}</strong></td>
                    <td style={{ padding: '4px 8px', border: '1px solid #cbd5e1' }}>
                      {d.places?.length ? d.places.join(' → ') : d.title}
                      {d.overnight_halt ? ` (Night Halt: ${d.overnight_halt})` : ''}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : printDetails.destination_summary?.length > 0 ? (
          <div style={{ border: '1px solid #cbd5e1', padding: '6px 9px', marginBottom: '12px', fontSize: '8.7pt' }}>
            <strong>Destination Summary:</strong> {printDetails.destination_summary.join(', ')}
          </div>
        ) : null}

        <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: '12px', fontSize: '9pt' }}>
          <thead>
            <tr style={{ background: '#e2e8f0' }}>
              <th style={{ padding: '6px 9px', border: '1px solid #cbd5e1', textAlign: 'left' }}>Quotation Summary</th>
              <th style={{ padding: '6px 9px', border: '1px solid #cbd5e1', textAlign: 'right' }}>Amount (INR)</th>
            </tr>
          </thead>
          <tbody>
            <tr><td style={{ padding: '5px 9px', border: '1px solid #cbd5e1' }}>Total Kilometre Coverage</td><td style={{ padding: '5px 9px', border: '1px solid #cbd5e1', textAlign: 'right' }}><strong>{formatKm(customerPayload.total_km)} km</strong></td></tr>
            <tr><td style={{ padding: '5px 9px', border: '1px solid #cbd5e1' }}>Total Rental</td><td style={{ padding: '5px 9px', border: '1px solid #cbd5e1', textAlign: 'right' }}>₹{formatINR(printCharges.total_rental)}</td></tr>
            <tr><td style={{ padding: '5px 9px', border: '1px solid #cbd5e1' }}>Toll Charges{printCharges.toll_is_estimate ? ' (Estimated)' : ''}</td><td style={{ padding: '5px 9px', border: '1px solid #cbd5e1', textAlign: 'right' }}>₹{formatINR(printCharges.toll)}</td></tr>
            <tr><td style={{ padding: '5px 9px', border: '1px solid #cbd5e1' }}>Parking Charges{printCharges.parking_is_estimate ? ' (Estimated)' : ''}</td><td style={{ padding: '5px 9px', border: '1px solid #cbd5e1', textAlign: 'right' }}>₹{formatINR(printCharges.parking)}</td></tr>
            <tr><td style={{ padding: '5px 9px', border: '1px solid #cbd5e1' }}>Driver Batta</td><td style={{ padding: '5px 9px', border: '1px solid #cbd5e1', textAlign: 'right' }}>₹{formatINR(printCharges.driver_bata)}</td></tr>
            {Number(printCharges.other) > 0 && (
              <tr><td style={{ padding: '5px 9px', border: '1px solid #cbd5e1' }}>{printCharges.other_label || 'Other Charges'}</td><td style={{ padding: '5px 9px', border: '1px solid #cbd5e1', textAlign: 'right' }}>₹{formatINR(printCharges.other)}</td></tr>
            )}
            {Number(printCharges.discount) > 0 && (
              <tr><td style={{ padding: '5px 9px', border: '1px solid #cbd5e1' }}>Discount</td><td style={{ padding: '5px 9px', border: '1px solid #cbd5e1', textAlign: 'right' }}>−₹{formatINR(printCharges.discount)}</td></tr>
            )}
            <tr style={{ background: '#f8fafc' }}>
              <td style={{ padding: '8px 9px', border: '1.5px solid #0f2942', fontWeight: 800, fontSize: '10.5pt' }}>FINAL TRIP AMOUNT</td>
              <td style={{ padding: '8px 9px', border: '1.5px solid #0f2942', textAlign: 'right', fontWeight: 800, fontSize: '11.5pt' }}>₹{formatINR(customerPayload.total_cost)}</td>
            </tr>
          </tbody>
        </table>

        {activeCustomer.notes && (
          <div style={{ fontSize: '8.4pt', marginBottom: '6px' }}><strong>Trip Notes:</strong> {activeCustomer.notes}</div>
        )}
        <div style={{ fontSize: '7.8pt', marginBottom: '4px' }}><strong>Terms &amp; Conditions:</strong> {company.terms}</div>
        <div style={{ fontSize: '7.8pt' }}>
          <strong>Contact:</strong> {[company.address, company.phone && `Phone: ${company.phone}`, company.email && `Email: ${company.email}`, company.website].filter(Boolean).join(' | ')}
        </div>
      </div>
    </div>
  );
}
