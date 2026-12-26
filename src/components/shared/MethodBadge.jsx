import React from 'react';
import { CalendarClock, Gauge, Layers } from 'lucide-react';

export default function MethodBadge({ tariffMethod, legacyAppliedMethod, isManualOverride }) {
  if (tariffMethod === 'per_km') {
    return (
      <span className="badge badge-purple">
        <Gauge size={12} />
        <span>Per-KM Method</span>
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
      <span>Day-Rent Method</span>
    </span>
  );
}
