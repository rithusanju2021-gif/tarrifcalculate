import React from 'react';
import { CalendarClock, Gauge, Layers, Sliders, Sparkles } from 'lucide-react';
import { getMethodShortLabel } from '../../store/pricingEngine';

export default function MethodBadge({ tariffMethod, legacyAppliedMethod, isManualOverride }) {
  const label = getMethodShortLabel(tariffMethod, legacyAppliedMethod, isManualOverride);
  if (tariffMethod === 'per_km' || tariffMethod === 'per_km_flat') {
    return (
      <span className="badge badge-purple">
        <Gauge size={12} />
        <span>{label}</span>
      </span>
    );
  }
  if (tariffMethod === 'fixed_daily') {
    return (
      <span className="badge badge-gold">
        <CalendarClock size={12} />
        <span>{label}</span>
      </span>
    );
  }
  if (tariffMethod === 'hybrid') {
    return (
      <span className="badge badge-live">
        <Sparkles size={12} />
        <span>{label}</span>
      </span>
    );
  }
  if (tariffMethod === 'custom') {
    return (
      <span className="badge badge-manual">
        <Sliders size={12} />
        <span>{label}</span>
      </span>
    );
  }
  if (tariffMethod === 'legacy_fuel') {
    return (
      <span className="badge badge-manual">
        <Layers size={12} />
        <span>{label}</span>
      </span>
    );
  }
  return (
    <span className="badge badge-live">
      <CalendarClock size={12} />
      <span>{label}</span>
    </span>
  );
}
