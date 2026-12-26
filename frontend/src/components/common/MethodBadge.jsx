import React from 'react';
import { CalendarClock, Gauge } from 'lucide-react';
import { getMethodShortLabel, normalizeToTwoMethods } from '../../store/pricingEngine';

export default function MethodBadge({ tariffMethod, legacyAppliedMethod, isManualOverride }) {
  const normalized = normalizeToTwoMethods(tariffMethod);
  const label = getMethodShortLabel(tariffMethod, legacyAppliedMethod, isManualOverride);
  if (normalized === 'km_wise') {
    return (
      <span className="badge badge-purple">
        <Gauge size={12} />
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
