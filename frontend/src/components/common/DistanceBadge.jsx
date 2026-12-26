import React from 'react';
import { Wifi, Database, Edit3, AlertCircle, Layers, AlertTriangle, CheckCircle2 } from 'lucide-react';

export default function DistanceBadge({ source, error }) {
  if (source === 'TOTAL_OVERRIDE') {
    return (
      <span className="badge badge-purple" title="Total journey distance manually overridden">
        <Edit3 size={11} />
        <span>Total Override</span>
      </span>
    );
  }
  if (source === 'AUTO') {
    return (
      <span className="badge badge-live" title="Automatically calculated distance">
        <CheckCircle2 size={11} />
        <span>Auto</span>
      </span>
    );
  }
  if (source === 'NEEDS_RECALCULATION') {
    return (
      <span className="badge badge-gold" title="Endpoint location changed — manual distance preserved until you click Recalc or update it">
        <AlertTriangle size={11} />
        <span>Needs Recalc</span>
      </span>
    );
  }
  if (source === 'MANUAL') {
    return (
      <span className="badge badge-manual" title="Manually entered road distance">
        <Edit3 size={11} />
        <span>Manual</span>
      </span>
    );
  }
  if (source === 'CACHED') {
    return (
      <span className="badge badge-cached" title="Retrieved from route cache">
        <Database size={11} />
        <span>Cached</span>
      </span>
    );
  }
  if (source === 'LIVE') {
    return (
      <span className="badge badge-live" title="Calculated live from OSRM road routing">
        <Wifi size={11} />
        <span>Live</span>
      </span>
    );
  }
  if (source === 'MIXED') {
    return (
      <span className="badge badge-purple" title="Combination of automatic and manually modified route legs">
        <Layers size={11} />
        <span>Modified</span>
      </span>
    );
  }
  if (source === 'PARTIAL') {
    return (
      <span className="badge badge-gold" title="Some route legs are unavailable — enter manual KM or override total distance">
        <AlertTriangle size={11} />
        <span>Partial</span>
      </span>
    );
  }
  return (
    <span className="badge badge-error" title={error || 'Route distance unavailable'}>
      <AlertCircle size={11} />
      <span>Unavailable</span>
    </span>
  );
}
