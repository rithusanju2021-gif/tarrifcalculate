import React from 'react';
import { CalendarClock, Gauge, Layers, Sliders, Sparkles } from 'lucide-react';

export default function MethodBadge({ tariffMethod, legacyAppliedMethod, isManualOverride }) {
  if (tariffMethod === 'per_km') {
    return (
      <span className="badge badge-purple">
        <Gauge size={12} />
        <span>Per-KM (Min)</span>
      </span>
    );
  }
  if (tariffMethod === 'per_km_flat') {
    return (
      <span className="badge badge-purple">
        <Gauge size={12} />
        <span>Per-KM (Flat)</span>
      </span>
    );
  }
  if (tariffMethod === 'fixed_daily') {
    return (
      <span className="badge badge-gold">
        <CalendarClock size={12} />
        <span>Fixed Daily</span>
      </span>
    );
  }
  if (tariffMethod === 'hybrid') {
    return (
      <span className="badge badge-live">
        <Sparkles size={12} />
        <span>Hybrid</span>
      </span>
    );
  }
  if (tariffMethod === 'custom') {
    return (
      <span className="badge badge-manual">
        <Sliders size={12} />
        <span>Custom</span>
      </span>
    );
  }
  if (tariffMethod === 'legacy_fuel') {
    return (
      <span className="badge badge-manual">
        <Layers size={12} />
        <span>
          Legacy M{legacyAppliedMethod || 1}
          {isManualOverride ? ' (Forced)' : ''}
        </span>
      </span>
    );
  }
  return (
    <span className="badge badge-live">
      <CalendarClock size={12} />
      <span>Day-Rent</span>
    </span>
  );
}
