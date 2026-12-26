/**
 * Centralized Tariff Calculation Engine for Rithish Tours & Travels.
 *
 * Uses EXACT BigInt integer-paise arithmetic with ROUND_HALF_UP so every calculation
 * matches Python's backend Decimal engine bit-for-bit (zero IEEE 754 float drift).
 *
 * Primary user-facing methods (UI selectors normalize saved legacy configs via normalizeToTwoMethods):
 *   - km_wise       — Total Coverage KM * Per-KM Rate + Driver Batta + Expenses (+ Night - Discount)
 *   - day_rent_fuel — Chargeable Days * Daily Rent + Total Coverage KM * Fuel Rate/KM
 *                     + Driver Batta + Expenses (+ Night - Discount)
 *
 * Mutually exclusive driver batta rule:
 *   - driver_bata_mode === 'daily' -> chargeableDays * driver_bata (manual total ignored)
 *   - driver_bata_mode === 'total' -> manual_driver_bata_total once (per-day rate ignored)
 *
 * Legacy API-compatible methods retained in SUPPORTED_METHODS:
 *   - per_km_flat, fixed_daily, day_rent, per_km, hybrid, legacy_fuel, custom
 */

const DECIMAL_RE = /^-?\d+(?:\.\d+)?$/;

export const SUPPORTED_METHODS = [
  'km_wise',
  'day_rent_fuel',
  'day_rent',
  'per_km',
  'per_km_flat',
  'fixed_daily',
  'hybrid',
  'legacy_fuel',
  'custom',
];

export function normalizeToTwoMethods(method) {
  const m = String(method || '').trim().toLowerCase();
  if (m === 'km_wise' || m === 'per_km' || m === 'per_km_flat') return 'km_wise';
  return 'day_rent_fuel';
}

export function getMethodShortLabel(tariffMethod, legacyAppliedMethod, isManualOverride = false) {
  if (tariffMethod === 'km_wise') return 'KM-Based';
  if (tariffMethod === 'day_rent_fuel') return 'Day-Rent';
  if (tariffMethod === 'day_rent') return 'Day-Rent (Incl. KM)';
  if (tariffMethod === 'per_km') return 'Per-KM (Min)';
  if (tariffMethod === 'per_km_flat') return 'Per-KM (Flat)';
  if (tariffMethod === 'fixed_daily') return 'Fixed Daily';
  if (tariffMethod === 'hybrid') return 'Hybrid';
  if (tariffMethod === 'custom') return 'Custom';
  if (tariffMethod === 'legacy_fuel') {
    return `Legacy M${legacyAppliedMethod || 1}${isManualOverride ? ' (Forced)' : ''}`;
  }
  return 'Day-Rent';
}

function parseToScaledBigInt(val, fallbackStr = '0', scaleDigits = 2) {
  if (val === null || val === undefined || val === '' || typeof val === 'boolean') {
    val = fallbackStr;
  }
  let s =
    typeof val === 'number'
      ? Number.isFinite(val)
        ? String(val)
        : fallbackStr
      : String(val).replaceAll(',', '').trim();
  if (!s) s = fallbackStr;

  if (/e/i.test(s)) {
    const n = Number(s);
    if (!Number.isFinite(n)) return parseToScaledBigInt(fallbackStr, '0', scaleDigits);
    if (n < 0) return 0n;
    const match = s.match(/^([0-9]+)(?:\.([0-9]+))?[eE]([+-]?[0-9]+)$/);
    if (match) {
      const intPart = match[1];
      const fracPart = match[2] || '';
      const exp = parseInt(match[3], 10);
      if (Math.abs(exp) <= 30) {
        const digits = intPart + fracPart;
        const pointPos = intPart.length + exp;
        if (pointPos <= 0) {
          s = `0.${'0'.repeat(-pointPos)}${digits}`;
        } else if (pointPos >= digits.length) {
          s = `${digits}${'0'.repeat(pointPos - digits.length)}`;
        } else {
          s = `${digits.slice(0, pointPos)}.${digits.slice(pointPos)}`;
        }
      } else {
        s = n.toFixed(scaleDigits + 6);
      }
    } else {
      s = n.toFixed(scaleDigits + 6);
    }
  }

  if (!DECIMAL_RE.test(s)) {
    return parseToScaledBigInt(fallbackStr, '0', scaleDigits);
  }
  if (s.startsWith('-')) return 0n;

  const [intStr, fracRaw = ''] = s.split('.');
  const padded = fracRaw.padEnd(scaleDigits + 1, '0');
  const keepFrac = padded.slice(0, scaleDigits);
  const nextDigit = Number(padded[scaleDigits] || '0');
  let scaled = BigInt(intStr || '0') * 10n ** BigInt(scaleDigits) + BigInt(keepFrac || '0');
  if (nextDigit >= 5) scaled += 1n;
  return scaled;
}

function mulPaise(aPaise, bPaise) {
  return (aPaise * bPaise + 50n) / 100n;
}

function paiseToNumber(p) {
  return Number(p) / 100;
}

function formatPaiseRaw(p) {
  const abs = p < 0n ? -p : p;
  const intPart = abs / 100n;
  const fracPart = String(abs % 100n).padStart(2, '0');
  return `${p < 0n ? '-' : ''}${intPart}.${fracPart}`;
}

export function formatIndianCurrency(val, prefix = '₹') {
  const p = typeof val === 'bigint' ? val : parseToScaledBigInt(val, '0', 2);
  const raw = formatPaiseRaw(p);
  const neg = raw.startsWith('-');
  const clean = neg ? raw.slice(1) : raw;
  const [intPart, fracPart] = clean.split('.');
  let grouped = intPart;
  if (intPart.length > 3) {
    const last3 = intPart.slice(-3);
    let rest = intPart.slice(0, -3);
    const groups = [];
    while (rest.length > 2) {
      groups.unshift(rest.slice(-2));
      rest = rest.slice(0, -2);
    }
    if (rest) groups.unshift(rest);
    grouped = `${groups.join(',')},${last3}`;
  }
  return `${neg ? '-' : ''}${prefix}${grouped}.${fracPart}`;
}

function formatKmPaise(p) {
  return formatPaiseRaw(p).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1');
}

export function validateTariffInputs(data = {}) {
  const errors = [];
  const checks = [
    ['actual_km', 'Total KM'],
    ['local_sightseeing_km', 'Local Sightseeing KM'],
    ['day_rent', 'Daily Rental'],
    ['included_km', 'Included KM'],
    ['extra_km_rate', 'Extra KM Rate'],
    ['km_rate', 'Per-KM Rate'],
    ['min_km_per_day', 'Minimum KM / Day'],
    ['fuel_cost_per_km', 'Fuel Cost / KM'],
    ['driver_bata', 'Driver Bata'],
    ['manual_driver_bata_total', 'Manual Total Driver Bata'],
    ['night_charge', 'Night Charge'],
    ['discount', 'Discount'],
    ['custom_base_fee', 'Custom Base Fee'],
  ];

  for (const [key, label] of checks) {
    if (data[key] === undefined || data[key] === null || data[key] === '') continue;
    if (typeof data[key] === 'boolean') {
      errors.push(`${label} must be a valid number.`);
      continue;
    }
    const n = Number(String(data[key]).replaceAll(',', '').trim());
    if (!Number.isFinite(n)) {
      errors.push(`${label} must be a finite number.`);
    } else if (n < 0) {
      errors.push(`${label} cannot be negative.`);
    }
  }

  for (const [key, label] of [
    ['trip_days', 'Trip Days'],
    ['min_billing_days', 'Minimum Billing Days'],
  ]) {
    if (data[key] === undefined || data[key] === null || data[key] === '') continue;
    const n = Number(data[key]);
    if (!Number.isInteger(n) || n < 1) {
      errors.push(`${label} must be a whole number >= 1.`);
    }
  }

  if (data.vehicle_name !== undefined && !String(data.vehicle_name || '').trim()) {
    errors.push('Vehicle name is required.');
  }

  return errors;
}

export function normalizeAdditionalCharges(raw = {}) {
  const tollP = parseToScaledBigInt(raw?.toll, '0', 2);
  const parkingP = parseToScaledBigInt(raw?.parking, '0', 2);
  const permitP = parseToScaledBigInt(raw?.permit, '0', 2);
  const additionalP = parseToScaledBigInt(raw?.additional, '0', 2);
  const otherP = parseToScaledBigInt(raw?.other, '0', 2);
  const other_label = String(raw?.other_label || 'Other Expenses').trim().slice(0, 80) || 'Other Expenses';

  let customTotalP = 0n;
  const custom_expenses = Array.isArray(raw?.custom_expenses)
    ? raw.custom_expenses
        .filter((item) => item && typeof item === 'object')
        .map((item, idx) => {
          const amtP = parseToScaledBigInt(item.amount, '0', 2);
          customTotalP += amtP;
          return {
            id: String(item.id || `exp-${idx + 1}`).trim().slice(0, 80),
            label: String(item.label || `Expense ${idx + 1}`).trim().slice(0, 80) || `Expense ${idx + 1}`,
            amount: paiseToNumber(amtP),
            amount_paise: Number(amtP),
          };
        })
    : [];

  const totalP = tollP + parkingP + permitP + additionalP + otherP + customTotalP;

  return {
    toll: paiseToNumber(tollP),
    toll_paise: Number(tollP),
    parking: paiseToNumber(parkingP),
    parking_paise: Number(parkingP),
    permit: paiseToNumber(permitP),
    permit_paise: Number(permitP),
    additional: paiseToNumber(additionalP),
    additional_paise: Number(additionalP),
    other: paiseToNumber(otherP),
    other_paise: Number(otherP),
    other_label,
    custom_expenses,
    custom_expenses_total: paiseToNumber(customTotalP),
    custom_expenses_total_paise: Number(customTotalP),
    total: paiseToNumber(totalP),
    total_paise: Number(totalP),
  };
}

function resolveKmRatePaise(tripType, baseRateP, oneWayKmRate, roundTripKmRate) {
  if (tripType === 'one_way' && oneWayKmRate !== null && oneWayKmRate !== undefined && oneWayKmRate !== '') {
    const owP = parseToScaledBigInt(oneWayKmRate, '0', 2);
    if (owP > 0n) return owP;
  }
  if (tripType === 'round_trip' && roundTripKmRate !== null && roundTripKmRate !== undefined && roundTripKmRate !== '') {
    const rtP = parseToScaledBigInt(roundTripKmRate, '0', 2);
    if (rtP > 0n) return rtP;
  }
  return baseRateP;
}

export function calculateTripTariff({
  actual_km = 0,
  local_sightseeing_km = 0,
  trip_days = 1,
  min_billing_days = 1,
  tariff_method = 'day_rent',
  trip_type = 'round_trip',
  day_rent = 0,
  included_km = 250,
  included_km_scope = 'per_day',
  extra_km_rate = 0,
  km_rate = 0,
  one_way_km_rate = null,
  round_trip_km_rate = null,
  min_km_per_day = 250,
  fuel_cost_per_km = 0,
  driver_bata = 0,
  bata_days = null,
  driver_bata_mode = 'daily',
  manual_driver_bata_total = 0,
  night_charge = 0,
  discount = 0,
  custom_base_fee = 0,
  legacy_sub_method = null,
  additional_charges = null,
  vehicle_name = '',
}) {
  const routeKmP = parseToScaledBigInt(actual_km, '0', 2);
  const sightseeingKmP = parseToScaledBigInt(local_sightseeing_km, '0', 2);
  const kmP = routeKmP + sightseeingKmP;
  const tDaysInt = Math.max(1, Number.isFinite(Number(trip_days)) ? Math.floor(Math.max(1, Number(trip_days))) : 1);
  const minDaysInt = Math.max(1, Number.isFinite(Number(min_billing_days)) ? Math.floor(Math.max(1, Number(min_billing_days))) : 1);
  const chargeableDays = Math.max(tDaysInt, minDaysInt);
  const cDaysBig = BigInt(chargeableDays);

  let tType = String(trip_type || 'round_trip').trim().toLowerCase();
  if (!['one_way', 'round_trip', 'multi_day'].includes(tType)) tType = 'round_trip';

  const rentP = parseToScaledBigInt(day_rent, '0', 2);
  const incKmP = parseToScaledBigInt(included_km, '250', 2);
  const incScope = String(included_km_scope || 'per_day').trim().toLowerCase() === 'per_trip' ? 'per_trip' : 'per_day';
  const extraRateP = parseToScaledBigInt(extra_km_rate, '0', 2);
  const baseKmRateP = parseToScaledBigInt(km_rate, '0', 2);
  const perKmRateP = resolveKmRatePaise(tType, baseKmRateP, one_way_km_rate, round_trip_km_rate);
  const minKmDayP = parseToScaledBigInt(min_km_per_day, '250', 2);
  const fuelRateP = parseToScaledBigInt(fuel_cost_per_km, '0', 2);
  const bataP = parseToScaledBigInt(driver_bata, '0', 2);
  const bataMode = String(driver_bata_mode || 'daily').trim().toLowerCase() === 'total' ? 'total' : 'daily';
  const effectiveBataDays =
    bata_days === null || bata_days === undefined || bata_days === ''
      ? chargeableDays
      : Math.max(0, Number.isFinite(Number(bata_days)) ? Math.floor(Math.max(0, Number(bata_days))) : chargeableDays);
  const eBataBig = BigInt(effectiveBataDays);
  const manualBataP = parseToScaledBigInt(manual_driver_bata_total, '0', 2);
  const nightP = parseToScaledBigInt(night_charge, '0', 2);
  const rawDiscountP = parseToScaledBigInt(discount, '0', 2);
  const customBaseP = parseToScaledBigInt(custom_base_fee, '0', 2);

  const add = normalizeAdditionalCharges(additional_charges || {});
  const addTotalP = BigInt(add.total_paise);

  let method = String(tariff_method || 'day_rent').trim().toLowerCase();
  if (!SUPPORTED_METHODS.includes(method)) method = 'day_rent';

  let includedDistP = 0n;
  let minBillableDistP = 0n;
  let billableDistP = kmP;
  let extraDistP = 0n;
  let baseRentalP = 0n;
  let extraKmChargeP = 0n;
  let fuelChargeP = 0n;
  // Mutually exclusive: daily = effectiveBataDays * driver_bata; total = manual_driver_bata_total.
  const bataTotalP = bataMode === 'total' ? manualBataP : bataP * eBataBig;
  const bataFormulaPiece =
    bataMode === 'total'
      ? `(${formatIndianCurrency(bataTotalP)} Bata Manual Total)`
      : `(${effectiveBataDays} day(s) × ${formatIndianCurrency(bataP)} = ${formatIndianCurrency(bataTotalP)} Bata)`;
  const bataExplanationLine =
    bataMode === 'total'
      ? `Driver batta (manual total): ${formatIndianCurrency(bataTotalP)}`
      : `Driver batta: ${effectiveBataDays} × ${formatIndianCurrency(bataP)} = ${formatIndianCurrency(bataTotalP)}`;
  let subtotalP = 0n;
  let isManualOverride = false;
  let legacyApplied = null;
  let methodLabel = '';
  let methodExplanation = '';
  let formulaParts = [];
  const explanationLines = [];

  if (vehicle_name) explanationLines.push(`Vehicle: ${vehicle_name}`);

  if (method === 'km_wise') {
    billableDistP = kmP;
    baseRentalP = mulPaise(kmP, perKmRateP);
    subtotalP = baseRentalP + bataTotalP;
    methodLabel = 'KM-Wise Calculation';
    methodExplanation = `Total distance (${formatKmPaise(kmP)} km) × ${formatIndianCurrency(perKmRateP)}/km + driver batta (${bataMode === 'total' ? 'manual total' : `${effectiveBataDays} day(s)`}) + applicable expenses.`;
    explanationLines.push(
      `Total distance: ${formatKmPaise(kmP)} KM`,
      `KM charges: ${formatKmPaise(kmP)} × ${formatIndianCurrency(perKmRateP)}/km = ${formatIndianCurrency(baseRentalP)}`,
      bataExplanationLine
    );
    formulaParts = [
      `(${formatKmPaise(kmP)} km × ${formatIndianCurrency(perKmRateP)}/km = ${formatIndianCurrency(baseRentalP)} KM Charges)`,
      bataFormulaPiece,
    ];
  } else if (method === 'day_rent_fuel') {
    baseRentalP = rentP * cDaysBig;
    fuelChargeP = mulPaise(kmP, fuelRateP);
    subtotalP = baseRentalP + fuelChargeP + bataTotalP;
    methodLabel = 'Day-Rent Calculation';
    methodExplanation = `Vehicle rent for ${chargeableDays} day(s) + fuel charges (${formatKmPaise(kmP)} km × ${formatIndianCurrency(fuelRateP)}/km) + driver batta (${bataMode === 'total' ? 'manual total' : `${effectiveBataDays} day(s)`}) + applicable expenses.`;
    explanationLines.push(
      `Duration: ${chargeableDays} day(s) | Total distance: ${formatKmPaise(kmP)} KM`,
      `Vehicle rent: ${chargeableDays} × ${formatIndianCurrency(rentP)} = ${formatIndianCurrency(baseRentalP)}`,
      `Fuel charges: ${formatKmPaise(kmP)} × ${formatIndianCurrency(fuelRateP)}/km = ${formatIndianCurrency(fuelChargeP)}`,
      bataExplanationLine
    );
    formulaParts = [
      `(${chargeableDays} day(s) × ${formatIndianCurrency(rentP)} = ${formatIndianCurrency(baseRentalP)} Rent)`,
      `(${formatKmPaise(kmP)} km × ${formatIndianCurrency(fuelRateP)}/km = ${formatIndianCurrency(fuelChargeP)} Fuel)`,
      bataFormulaPiece,
    ];
  } else if (method === 'day_rent' || method === 'hybrid') {
    includedDistP = incScope === 'per_trip' ? incKmP : incKmP * cDaysBig;
    const scopeLabel = incScope === 'per_trip' ? 'entire trip' : `${chargeableDays} day(s) × ${formatKmPaise(incKmP)} KM`;
    extraDistP = kmP > includedDistP ? kmP - includedDistP : 0n;
    baseRentalP = rentP * cDaysBig;
    extraKmChargeP = mulPaise(extraDistP, extraRateP);
    subtotalP = baseRentalP + extraKmChargeP + bataTotalP;

    methodLabel =
      method === 'hybrid'
        ? 'Hybrid Pricing (Day Rent + Included/Extra KM + Bata + Charges)'
        : 'Day-Rent Method (Included KM + Extra KM)';
    explanationLines.push(
      `Total distance: ${formatKmPaise(kmP)} KM`,
      `Included distance: ${formatKmPaise(includedDistP)} KM (${scopeLabel})`,
      `Extra distance: ${formatKmPaise(extraDistP)} KM`,
      `Base rental: ${chargeableDays} × ${formatIndianCurrency(rentP)} = ${formatIndianCurrency(baseRentalP)}`,
      `Extra KM charges: ${formatKmPaise(extraDistP)} × ${formatIndianCurrency(extraRateP)} = ${formatIndianCurrency(extraKmChargeP)}`,
      bataExplanationLine
    );

    if (extraDistP > 0n) {
      methodExplanation = `Total distance (${formatKmPaise(kmP)} km) exceeds included limit (${formatKmPaise(includedDistP)} km — ${scopeLabel}). Extra KM rate applies ONLY to ${formatKmPaise(extraDistP)} km (included KM are never double-charged).`;
      formulaParts = [
        `(${chargeableDays} day(s) × ${formatIndianCurrency(rentP)} = ${formatIndianCurrency(baseRentalP)} Base)`,
        `(${formatKmPaise(extraDistP)} extra km × ${formatIndianCurrency(extraRateP)} = ${formatIndianCurrency(extraKmChargeP)})`,
        bataFormulaPiece,
      ];
    } else {
      methodExplanation = `Total distance (${formatKmPaise(kmP)} km) is within included limit (${formatKmPaise(includedDistP)} km — ${scopeLabel}). No extra KM charge applies.`;
      formulaParts = [
        `(${chargeableDays} day(s) × ${formatIndianCurrency(rentP)} = ${formatIndianCurrency(baseRentalP)} Base)`,
        '(0 extra km = ₹0.00)',
        bataFormulaPiece,
      ];
    }
  } else if (method === 'per_km_flat') {
    billableDistP = kmP;
    baseRentalP = mulPaise(kmP, perKmRateP);
    subtotalP = baseRentalP + bataTotalP;
    methodLabel = 'Per-Kilometre Flat Rate (No Minimum KM)';
    methodExplanation = `Charged strictly on actual distance (${formatKmPaise(kmP)} km) × ${formatIndianCurrency(perKmRateP)}/km (${tType.replace('_', ' ')} rate).`;
    explanationLines.push(
      `Total distance: ${formatKmPaise(kmP)} KM`,
      `Per-KM charge: ${formatKmPaise(kmP)} × ${formatIndianCurrency(perKmRateP)}/km = ${formatIndianCurrency(baseRentalP)}`,
      `Driver bata: ${chargeableDays} × ${formatIndianCurrency(bataP)} = ${formatIndianCurrency(bataTotalP)}`
    );
    formulaParts = [
      `(${formatKmPaise(kmP)} km × ${formatIndianCurrency(perKmRateP)}/km = ${formatIndianCurrency(baseRentalP)})`,
      `(${chargeableDays} day(s) × ${formatIndianCurrency(bataP)} = ${formatIndianCurrency(bataTotalP)} Bata)`,
    ];
  } else if (method === 'fixed_daily') {
    baseRentalP = rentP * cDaysBig;
    subtotalP = baseRentalP + bataTotalP;
    methodLabel = 'Fixed Daily Rental (No Extra KM Charge)';
    methodExplanation = `Fixed rental charged for ${chargeableDays} chargeable day(s) regardless of distance (${formatKmPaise(kmP)} km recorded).`;
    explanationLines.push(
      `Recorded distance: ${formatKmPaise(kmP)} KM (informational)`,
      `Fixed daily rental: ${chargeableDays} × ${formatIndianCurrency(rentP)} = ${formatIndianCurrency(baseRentalP)}`,
      `Driver bata: ${chargeableDays} × ${formatIndianCurrency(bataP)} = ${formatIndianCurrency(bataTotalP)}`
    );
    formulaParts = [
      `(${chargeableDays} day(s) × ${formatIndianCurrency(rentP)} = ${formatIndianCurrency(baseRentalP)} Fixed)`,
      `(${chargeableDays} day(s) × ${formatIndianCurrency(bataP)} = ${formatIndianCurrency(bataTotalP)} Bata)`,
    ];
  } else if (method === 'per_km') {
    minBillableDistP = minKmDayP * cDaysBig;
    includedDistP = minBillableDistP;
    billableDistP = kmP > minBillableDistP ? kmP : minBillableDistP;
    extraDistP = kmP > minBillableDistP ? kmP - minBillableDistP : 0n;
    baseRentalP = mulPaise(billableDistP, perKmRateP);
    subtotalP = baseRentalP + bataTotalP;

    methodLabel = 'Per-Kilometre Method (with Minimum Billing)';
    explanationLines.push(
      `Actual distance: ${formatKmPaise(kmP)} KM`,
      `Minimum billable distance: ${formatKmPaise(minBillableDistP)} KM (${chargeableDays} day(s) × ${formatKmPaise(minKmDayP)} KM)`,
      `Final billable distance: ${formatKmPaise(billableDistP)} KM`,
      `Base amount: ${formatKmPaise(billableDistP)} × ${formatIndianCurrency(perKmRateP)}/km = ${formatIndianCurrency(baseRentalP)}`,
      `Driver bata: ${chargeableDays} × ${formatIndianCurrency(bataP)} = ${formatIndianCurrency(bataTotalP)}`
    );
    methodExplanation =
      kmP < minBillableDistP
        ? `Actual distance (${formatKmPaise(kmP)} km) is below minimum billable distance (${formatKmPaise(minBillableDistP)} km = ${chargeableDays} day(s) × ${formatKmPaise(minKmDayP)} km). Minimum billing applied.`
        : `Actual distance (${formatKmPaise(kmP)} km) meets or exceeds minimum (${formatKmPaise(minBillableDistP)} km). Billed once on ${formatKmPaise(billableDistP)} km (${formatKmPaise(extraDistP)} km above minimum is already included — no double-charging).`;
    formulaParts = [
      `(${formatKmPaise(billableDistP)} billable km × ${formatIndianCurrency(perKmRateP)}/km = ${formatIndianCurrency(baseRentalP)})`,
      `(${chargeableDays} day(s) × ${formatIndianCurrency(bataP)} = ${formatIndianCurrency(bataTotalP)} Bata)`,
    ];
  } else if (method === 'custom') {
    includedDistP = incKmP * cDaysBig;
    extraDistP = kmP > includedDistP ? kmP - includedDistP : 0n;
    const dayRentPartP = rentP * cDaysBig;
    const kmPartP = mulPaise(kmP, perKmRateP);
    baseRentalP = customBaseP + dayRentPartP + kmPartP;
    extraKmChargeP = mulPaise(extraDistP, extraRateP);
    subtotalP = baseRentalP + extraKmChargeP + bataTotalP;

    methodLabel = 'Custom Configurable Pricing Formula';
    methodExplanation =
      'Declarative formula combining Custom Base Fee + (Days × Rent) + (KM × Per-KM Rate) + (Extra KM beyond Included × Extra Rate) + Bata + Charges − Discount.';
    explanationLines.push(
      `Custom base fee: ${formatIndianCurrency(customBaseP)}`,
      `Daily rent component: ${chargeableDays} × ${formatIndianCurrency(rentP)} = ${formatIndianCurrency(dayRentPartP)}`,
      `Distance component: ${formatKmPaise(kmP)} × ${formatIndianCurrency(perKmRateP)}/km = ${formatIndianCurrency(kmPartP)}`,
      `Extra KM charges (>${formatKmPaise(includedDistP)} km): ${formatKmPaise(extraDistP)} × ${formatIndianCurrency(extraRateP)} = ${formatIndianCurrency(extraKmChargeP)}`,
      `Driver bata: ${chargeableDays} × ${formatIndianCurrency(bataP)} = ${formatIndianCurrency(bataTotalP)}`
    );
    formulaParts = [
      `(${formatIndianCurrency(customBaseP)} Fee + ${formatIndianCurrency(dayRentPartP)} Rent + ${formatIndianCurrency(kmPartP)} KM)`,
      `(${formatKmPaise(extraDistP)} extra km × ${formatIndianCurrency(extraRateP)} = ${formatIndianCurrency(extraKmChargeP)})`,
      `(${chargeableDays} day(s) × ${formatIndianCurrency(bataP)} = ${formatIndianCurrency(bataTotalP)} Bata)`,
    ];
  } else {
    includedDistP = incKmP * cDaysBig;
    if (legacy_sub_method === 1 || legacy_sub_method === '1' || legacy_sub_method === 'method_1') {
      legacyApplied = 1;
      isManualOverride = true;
    } else if (legacy_sub_method === 2 || legacy_sub_method === '2' || legacy_sub_method === 'method_2') {
      legacyApplied = 2;
      isManualOverride = true;
    } else {
      legacyApplied = kmP <= includedDistP ? 1 : 2;
      isManualOverride = false;
    }

    if (legacyApplied === 1) {
      baseRentalP = rentP * cDaysBig;
      fuelChargeP = mulPaise(kmP, fuelRateP);
      subtotalP = baseRentalP + fuelChargeP + bataTotalP;
      methodLabel = 'Legacy RTT Method 1: Day Rent + Fuel Cost';
      methodExplanation = `Actual distance (${formatKmPaise(kmP)} km) is within included limit (${formatKmPaise(includedDistP)} km)${isManualOverride ? ' [Manual Override].' : '.'}`;
      explanationLines.push(
        `Total distance: ${formatKmPaise(kmP)} KM (Included limit: ${formatKmPaise(includedDistP)} KM)`,
        `Day rent: ${chargeableDays} × ${formatIndianCurrency(rentP)} = ${formatIndianCurrency(baseRentalP)}`,
        `Fuel cost: ${formatKmPaise(kmP)} × ${formatIndianCurrency(fuelRateP)} = ${formatIndianCurrency(fuelChargeP)}`,
        `Driver bata: ${chargeableDays} × ${formatIndianCurrency(bataP)} = ${formatIndianCurrency(bataTotalP)}`
      );
      formulaParts = [
        `(${chargeableDays} day(s) × ${formatIndianCurrency(rentP)} = ${formatIndianCurrency(baseRentalP)} Rent)`,
        `(${formatKmPaise(kmP)} km × ${formatIndianCurrency(fuelRateP)} Fuel = ${formatIndianCurrency(fuelChargeP)})`,
        `(${chargeableDays} day(s) × ${formatIndianCurrency(bataP)} = ${formatIndianCurrency(bataTotalP)} Bata)`,
      ];
    } else {
      billableDistP = kmP;
      extraDistP = kmP > includedDistP ? kmP - includedDistP : 0n;
      baseRentalP = mulPaise(kmP, perKmRateP);
      subtotalP = baseRentalP + bataTotalP;
      methodLabel = 'Legacy RTT Method 2: Entire Distance × KM Rate';
      methodExplanation = `Actual distance (${formatKmPaise(kmP)} km) exceeds included limit (${formatKmPaise(includedDistP)} km). KM rate applies to entire distance; day rent & fuel are NOT added${isManualOverride ? ' [Manual Override].' : '.'}`;
      explanationLines.push(
        `Total distance: ${formatKmPaise(kmP)} KM (Exceeds ${formatKmPaise(includedDistP)} KM limit)`,
        `Entire KM charge: ${formatKmPaise(kmP)} × ${formatIndianCurrency(perKmRateP)}/km = ${formatIndianCurrency(baseRentalP)}`,
        `Driver bata: ${chargeableDays} × ${formatIndianCurrency(bataP)} = ${formatIndianCurrency(bataTotalP)}`
      );
      formulaParts = [
        `(${formatKmPaise(kmP)} km entire distance × ${formatIndianCurrency(perKmRateP)}/km = ${formatIndianCurrency(baseRentalP)})`,
        `(${chargeableDays} day(s) × ${formatIndianCurrency(bataP)} = ${formatIndianCurrency(bataTotalP)} Bata)`,
      ];
    }
  }

  if (addTotalP > 0n) {
    explanationLines.push(`Additional charges: ${formatIndianCurrency(addTotalP)}`);
    formulaParts.push(`${formatIndianCurrency(addTotalP)} Additional Charges`);
  }
  if (nightP > 0n) {
    explanationLines.push(`Night charge: ${formatIndianCurrency(nightP)}`);
    formulaParts.push(`${formatIndianCurrency(nightP)} Night Charge`);
  }

  const grossTotalP = subtotalP + addTotalP + nightP;
  const discountAmtP = rawDiscountP > grossTotalP ? grossTotalP : rawDiscountP;
  const finalAmountP = grossTotalP > discountAmtP ? grossTotalP - discountAmtP : 0n;

  let formula = `${formulaParts.join(' + ')} = ${formatIndianCurrency(finalAmountP)}`;
  if (discountAmtP > 0n) {
    explanationLines.push(`Discount: -${formatIndianCurrency(discountAmtP)}`);
    formula = `${formulaParts.join(' + ')} − ${formatIndianCurrency(discountAmtP)} Discount = ${formatIndianCurrency(finalAmountP)}`;
  }
  explanationLines.push(`Grand Total = ${formatIndianCurrency(finalAmountP)}`);

  return {
    tariff_method: method,
    trip_type: tType,
    method_label: methodLabel,
    method_explanation: methodExplanation,
    legacy_applied_method: legacyApplied,
    is_manual_override: isManualOverride,
    trip_days: tDaysInt,
    min_billing_days: minDaysInt,
    chargeable_days: chargeableDays,
    route_distance_km: paiseToNumber(routeKmP),
    local_sightseeing_km: paiseToNumber(sightseeingKmP),
    total_coverage_km: paiseToNumber(kmP),
    total_distance_km: paiseToNumber(kmP),
    included_distance_km: paiseToNumber(includedDistP),
    min_billable_distance_km: paiseToNumber(minBillableDistP),
    billable_distance_km: paiseToNumber(billableDistP),
    extra_distance_km: paiseToNumber(extraDistP),
    day_rent_per_day: paiseToNumber(rentP),
    included_km_per_day: paiseToNumber(incKmP),
    included_km_scope: incScope,
    extra_km_rate: paiseToNumber(extraRateP),
    km_rate: paiseToNumber(perKmRateP),
    min_km_per_day: paiseToNumber(minKmDayP),
    fuel_cost_per_km: paiseToNumber(fuelRateP),
    driver_bata_per_day: paiseToNumber(bataP),
    bata_days: effectiveBataDays,
    driver_bata_mode: bataMode,
    manual_driver_bata_total: paiseToNumber(manualBataP),
    custom_base_fee: paiseToNumber(customBaseP),
    base_rental: paiseToNumber(baseRentalP),
    base_rental_paise: Number(baseRentalP),
    extra_km_charge: paiseToNumber(extraKmChargeP),
    extra_km_charge_paise: Number(extraKmChargeP),
    fuel_charge: paiseToNumber(fuelChargeP),
    fuel_charge_paise: Number(fuelChargeP),
    driver_bata_total: paiseToNumber(bataTotalP),
    driver_bata_total_paise: Number(bataTotalP),
    additional_charges: add,
    additional_charges_total: paiseToNumber(addTotalP),
    additional_charges_total_paise: Number(addTotalP),
    night_charge: paiseToNumber(nightP),
    night_charge_paise: Number(nightP),
    gross_total: paiseToNumber(grossTotalP),
    gross_total_paise: Number(grossTotalP),
    discount_amount: paiseToNumber(discountAmtP),
    discount_amount_paise: Number(discountAmtP),
    subtotal: paiseToNumber(subtotalP),
    subtotal_paise: Number(subtotalP),
    final_amount: paiseToNumber(finalAmountP),
    final_amount_paise: Number(finalAmountP),
    formula,
    explanation_lines: explanationLines,
  };
}

export function compareTariffMethods(params = {}) {
  return SUPPORTED_METHODS.map((method) => {
    const res = calculateTripTariff({ ...params, tariff_method: method });
    return {
      tariff_method: method,
      method_label: res.method_label,
      base_rental: res.base_rental,
      extra_km_charge: res.extra_km_charge,
      fuel_charge: res.fuel_charge,
      driver_bata_total: res.driver_bata_total,
      additional_charges_total: res.additional_charges_total,
      night_charge: res.night_charge,
      discount_amount: res.discount_amount,
      final_amount: res.final_amount,
      final_amount_paise: res.final_amount_paise,
      formula: res.formula,
    };
  });
}

export function calculateMultiDayTour(
  daysData = [],
  minBillingDays = 1,
  packageAdditionalCharges = null,
  packageNightCharge = 0,
  packageDiscount = 0,
  packageTotalKmOverride = null
) {
  let totalRouteKmP = 0n;
  let totalSightseeingKmP = 0n;
  let totalKmP = 0n;
  let totalIncP = 0n;
  let totalExtraP = 0n;
  let totalBaseP = 0n;
  let totalExtraChgP = 0n;
  let totalFuelP = 0n;
  let totalBataP = 0n;
  let totalNightP = 0n;
  let totalDayDiscountP = 0n;
  let totalDayAddP = 0n;
  let totalTollP = 0n;
  let totalParkingP = 0n;
  let totalPermitP = 0n;
  let totalAdditionalFeeP = 0n;
  let totalOtherP = 0n;
  let totalCustomExpP = 0n;
  let totalDistanceChargeP = 0n;
  let totalRentChargeP = 0n;
  let totalSegmentDays = 0;
  let daysSubtotalP = 0n;

  const calculatedDays = daysData.map((day, idx) => {
    const segDays = Math.max(1, Number.isFinite(Number(day.trip_days)) ? Math.floor(Math.max(1, Number(day.trip_days))) : 1);
    const calc = calculateTripTariff({
      actual_km: day.actual_km,
      local_sightseeing_km: day.local_sightseeing_km ?? 0,
      trip_days: segDays,
      min_billing_days: 1,
      tariff_method: day.tariff_method || 'day_rent',
      trip_type: 'multi_day',
      day_rent: day.day_rent,
      included_km: day.included_km,
      included_km_scope: day.included_km_scope || 'per_day',
      extra_km_rate: day.extra_km_rate,
      km_rate: day.km_rate,
      min_km_per_day: day.min_km_per_day,
      fuel_cost_per_km: day.fuel_cost_per_km,
      driver_bata: day.driver_bata,
      bata_days: day.bata_days ?? null,
      driver_bata_mode: day.driver_bata_mode || 'daily',
      manual_driver_bata_total: day.manual_driver_bata_total ?? 0,
      night_charge: day.night_charge ?? 0,
      discount: day.discount ?? 0,
      custom_base_fee: day.custom_base_fee ?? 0,
      legacy_sub_method: day.legacy_sub_method ?? null,
      additional_charges: day.additional_charges ?? null,
      vehicle_name: day.vehicle_name || '',
    });

    totalSegmentDays += segDays;
    totalRouteKmP += parseToScaledBigInt(calc.route_distance_km, '0', 2);
    totalSightseeingKmP += parseToScaledBigInt(calc.local_sightseeing_km, '0', 2);
    totalKmP += parseToScaledBigInt(calc.total_distance_km, '0', 2);
    totalIncP += parseToScaledBigInt(calc.included_distance_km, '0', 2);
    totalExtraP += parseToScaledBigInt(calc.extra_distance_km, '0', 2);
    totalBaseP += BigInt(calc.base_rental_paise);
    if (calc.tariff_method === 'km_wise' || calc.tariff_method === 'per_km' || calc.tariff_method === 'per_km_flat') {
      totalDistanceChargeP += BigInt(calc.base_rental_paise);
    } else {
      totalRentChargeP += BigInt(calc.base_rental_paise);
    }
    totalExtraChgP += BigInt(calc.extra_km_charge_paise);
    totalFuelP += BigInt(calc.fuel_charge_paise);
    totalBataP += BigInt(calc.driver_bata_total_paise);
    totalDayAddP += BigInt(calc.additional_charges_total_paise);
    totalTollP += BigInt(calc.additional_charges.toll_paise);
    totalParkingP += BigInt(calc.additional_charges.parking_paise);
    totalPermitP += BigInt(calc.additional_charges.permit_paise);
    totalAdditionalFeeP += BigInt(calc.additional_charges.additional_paise);
    totalOtherP += BigInt(calc.additional_charges.other_paise);
    totalCustomExpP += BigInt(calc.additional_charges.custom_expenses_total_paise);
    totalNightP += BigInt(calc.night_charge_paise);
    totalDayDiscountP += BigInt(calc.discount_amount_paise);
    daysSubtotalP += BigInt(calc.final_amount_paise);

    return {
      ...day,
      day_number: day.day_number || idx + 1,
      ...calc,
    };
  });

  const actualDaysCount = calculatedDays.length;
  const minDays = Math.max(1, Number.isFinite(Number(minBillingDays)) ? Math.floor(Math.max(1, Number(minBillingDays))) : 1);
  const effectiveDays = actualDaysCount > 0 ? totalSegmentDays : 0;
  const extraMinDays = actualDaysCount > 0 ? Math.max(0, minDays - effectiveDays) : 0;
  let minDayAdjP = 0n;
  let minDayAdjDetail = '';

  if (extraMinDays > 0 && calculatedDays.length > 0) {
    const ref = calculatedDays[0];
    let refDayP = 0n;
    if (ref.tariff_method === 'per_km') {
      refDayP = mulPaise(parseToScaledBigInt(ref.min_km_per_day, '0', 2), parseToScaledBigInt(ref.km_rate, '0', 2));
    } else if (ref.tariff_method === 'km_wise' || ref.tariff_method === 'per_km_flat') {
      refDayP = 0n;
    } else {
      refDayP = parseToScaledBigInt(ref.day_rent_per_day, '0', 2);
    }
    const refBataP = ref.driver_bata_mode === 'total' ? 0n : parseToScaledBigInt(ref.driver_bata_per_day, '0', 2);
    const extraBig = BigInt(extraMinDays);
    minDayAdjP = (refDayP + refBataP) * extraBig;
    totalBaseP += refDayP * extraBig;
    if (ref.tariff_method === 'km_wise' || ref.tariff_method === 'per_km' || ref.tariff_method === 'per_km_flat') {
      totalDistanceChargeP += refDayP * extraBig;
    } else {
      totalRentChargeP += refDayP * extraBig;
    }
    totalBataP += refBataP * extraBig;
    minDayAdjDetail = `${extraMinDays} minimum billing day(s) added: ${extraMinDays} × (${formatIndianCurrency(refDayP)} base + ${formatIndianCurrency(refBataP)} bata)`;
  }

  const pkgAdd = normalizeAdditionalCharges(packageAdditionalCharges || {});
  const pkgAddP = BigInt(pkgAdd.total_paise);
  totalTollP += BigInt(pkgAdd.toll_paise);
  totalParkingP += BigInt(pkgAdd.parking_paise);
  totalPermitP += BigInt(pkgAdd.permit_paise);
  totalAdditionalFeeP += BigInt(pkgAdd.additional_paise);
  totalOtherP += BigInt(pkgAdd.other_paise);
  totalCustomExpP += BigInt(pkgAdd.custom_expenses_total_paise);
  const combinedAddP = totalDayAddP + pkgAddP;
  const pkgNightP = parseToScaledBigInt(packageNightCharge, '0', 2);
  totalNightP += pkgNightP;

  const grossP = daysSubtotalP + minDayAdjP + pkgAddP + pkgNightP;
  const rawPkgDiscountP = parseToScaledBigInt(packageDiscount, '0', 2);
  const appliedPkgDiscountP = rawPkgDiscountP > grossP ? grossP : rawPkgDiscountP;
  const finalP = grossP > appliedPkgDiscountP ? grossP - appliedPkgDiscountP : 0n;

  const hasOverride = packageTotalKmOverride !== null && packageTotalKmOverride !== undefined && packageTotalKmOverride !== '';
  const displayKmP = hasOverride ? parseToScaledBigInt(packageTotalKmOverride, '0', 2) : totalKmP;

  return {
    days: calculatedDays,
    days_count: actualDaysCount,
    total_segment_days: totalSegmentDays,
    min_billing_days: minDays,
    chargeable_days: actualDaysCount === 0 ? 0 : Math.max(effectiveDays, minDays),
    min_day_adjustment: paiseToNumber(minDayAdjP),
    min_day_adjustment_paise: Number(minDayAdjP),
    min_day_adjustment_detail: minDayAdjDetail,
    calculated_distance_km: paiseToNumber(totalKmP),
    route_distance_km: paiseToNumber(totalRouteKmP),
    local_sightseeing_km: paiseToNumber(totalSightseeingKmP),
    total_coverage_km: paiseToNumber(displayKmP),
    is_total_distance_overridden: hasOverride,
    total_distance_km: paiseToNumber(displayKmP),
    included_distance_km: paiseToNumber(totalIncP),
    extra_distance_km: paiseToNumber(totalExtraP),
    base_rental: paiseToNumber(totalBaseP),
    base_rental_paise: Number(totalBaseP),
    rent_charge_total: paiseToNumber(totalRentChargeP),
    rent_charge_total_paise: Number(totalRentChargeP),
    distance_charge_total: paiseToNumber(totalDistanceChargeP),
    distance_charge_total_paise: Number(totalDistanceChargeP),
    extra_km_charge: paiseToNumber(totalExtraChgP),
    extra_km_charge_paise: Number(totalExtraChgP),
    fuel_charge: paiseToNumber(totalFuelP),
    fuel_charge_paise: Number(totalFuelP),
    driver_bata_total: paiseToNumber(totalBataP),
    driver_bata_total_paise: Number(totalBataP),
    night_charge: paiseToNumber(totalNightP),
    night_charge_paise: Number(totalNightP),
    package_night_charge: paiseToNumber(pkgNightP),
    package_night_charge_paise: Number(pkgNightP),
    package_additional_charges: pkgAdd,
    additional_charges_total: paiseToNumber(pkgAddP),
    additional_charges_total_paise: Number(pkgAddP),
    day_additional_charges_total: paiseToNumber(totalDayAddP),
    day_additional_charges_total_paise: Number(totalDayAddP),
    combined_additional_charges_total: paiseToNumber(combinedAddP),
    combined_additional_charges_total_paise: Number(combinedAddP),
    toll_total: paiseToNumber(totalTollP),
    toll_total_paise: Number(totalTollP),
    parking_total: paiseToNumber(totalParkingP),
    parking_total_paise: Number(totalParkingP),
    permit_total: paiseToNumber(totalPermitP),
    permit_total_paise: Number(totalPermitP),
    additional_fee_total: paiseToNumber(totalAdditionalFeeP),
    additional_fee_total_paise: Number(totalAdditionalFeeP),
    other_total: paiseToNumber(totalOtherP),
    other_total_paise: Number(totalOtherP),
    custom_expenses_total: paiseToNumber(totalCustomExpP),
    custom_expenses_total_paise: Number(totalCustomExpP),
    discount_amount: paiseToNumber(totalDayDiscountP + appliedPkgDiscountP),
    discount_amount_paise: Number(totalDayDiscountP + appliedPkgDiscountP),
    package_discount: paiseToNumber(appliedPkgDiscountP),
    package_discount_paise: Number(appliedPkgDiscountP),
    final_amount: paiseToNumber(finalP),
    final_amount_paise: Number(finalP),
  };
}
