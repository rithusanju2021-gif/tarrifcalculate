/** Pure, testable validators for vehicle CRUD & JSON backup imports (v3.0). */

const VALID_METHODS = new Set(['day_rent', 'per_km', 'legacy_fuel']);

export function hasValidCoordinates(stop) {
  if (!stop || stop.lat === null || stop.lat === undefined || stop.lng === null || stop.lng === undefined) {
    return false;
  }
  const lat = Number(stop.lat);
  const lng = Number(stop.lng);
  return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
}

export function validateVehicleForm(form) {
  const errors = [];
  const name = String(form?.name || '').trim();
  if (!name) errors.push('Vehicle name is required.');
  if (name.length > 120) errors.push('Vehicle name must be 120 characters or fewer.');

  const seats = Number(form?.seating_capacity);
  if (!Number.isInteger(seats) || seats < 1 || seats > 80) {
    errors.push('Seating capacity must be a whole number between 1 and 80.');
  }

  const numericChecks = [
    ['day_rent', 'Daily rental'],
    ['included_km', 'Included KM'],
    ['extra_km_rate', 'Extra KM rate'],
    ['km_rate', 'Per-KM rate'],
    ['min_km_per_day', 'Minimum KM / day'],
    ['fuel_cost_per_km', 'Fuel cost / KM'],
    ['driver_bata', 'Driver bata'],
  ];
  for (const [key, label] of numericChecks) {
    const val = Number(form?.[key]);
    if (!Number.isFinite(val) || val < 0) {
      errors.push(`${label} must be a finite number >= 0.`);
    }
  }

  const minDays = Number(form?.min_billing_days);
  if (!Number.isInteger(minDays) || minDays < 1 || minDays > 365) {
    errors.push('Minimum billing days must be a whole number between 1 and 365.');
  }

  if (!VALID_METHODS.has(form?.one_day_tariff_method)) {
    errors.push('Invalid default one-day tariff method.');
  }
  if (!VALID_METHODS.has(form?.multi_day_tariff_method)) {
    errors.push('Invalid default multi-day tariff method.');
  }

  return errors;
}

export function validateConfigBackup(parsed) {
  const errors = [];
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, errors: ['Backup file must be a JSON object.'] };
  }
  const hasVehicles = Array.isArray(parsed.vehicles);
  const hasCompany = parsed.company && typeof parsed.company === 'object' && !Array.isArray(parsed.company);
  if (!hasVehicles && !hasCompany) {
    return { ok: false, errors: ['Backup JSON must contain a "vehicles" array or "company" settings object.'] };
  }
  if (hasVehicles) {
    if (parsed.vehicles.length === 0) {
      errors.push('Vehicles array is empty.');
    }
    parsed.vehicles.forEach((v, idx) => {
      if (!v || typeof v !== 'object' || !String(v.name || '').trim()) {
        errors.push(`Vehicle #${idx + 1} is missing a valid name.`);
        return;
      }
      const t = v.tariff || v;
      for (const field of ['day_rent', 'included_km', 'extra_km_rate', 'km_rate', 'driver_bata']) {
        if (t[field] !== undefined && t[field] !== null) {
          const n = Number(t[field]);
          if (!Number.isFinite(n) || n < 0) {
            errors.push(`Vehicle "${v.name}" has invalid ${field}.`);
          }
        }
      }
    });
  }
  if (errors.length > 0) return { ok: false, errors };
  return {
    ok: true,
    errors: [],
    summary: {
      vehicleCount: hasVehicles ? parsed.vehicles.length : 0,
      hasCompany: Boolean(hasCompany),
    },
  };
}
