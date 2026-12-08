import { DEFAULT_GAP, FLIGHTS, INITIAL_SHIFT_IDS, MINIMUM_REST_HOURS, QUOTAS, SHIFTS, SURVEYS_PER_SHIFT } from './data.mjs?v=2';

const shiftById = new Map(SHIFTS.map(shift => [shift.id, shift]));
const flightById = new Map(FLIGHTS.map(flight => [flight.id, flight]));
const target = QUOTAS.map(quota => quota.target);
const splitCounts = flights => QUOTAS.map(quota => flights.filter(flight => flight[quota.field] === quota.label).length);
const sameOrder = (left, right) => left.length === right.length && left.every((item, index) => item === right[index]);

function bounds(shift) {
  const midnight = Date.parse(`${shift.date}T00:00:00Z`) / 60000;
  return [midnight + shift.start, midnight + shift.end];
}

function hasEnoughRest(shifts) {
  return shifts.every((shift, index) => index === 0 ||
    bounds(shift)[0] - bounds(shifts[index - 1])[1] >= MINIMUM_REST_HOURS * 60);
}

const inWindow = (flight, shift) => flight.departure >= shift.start && flight.departure < shift.end;
const isAvailable = shift => shift.scenario !== 'blocked';

function validGateSequence(flights) {
  const satellite = flights.map(flight => flight.gateArea === 'Satellite');
  return satellite.every((isSatellite, index) => {
    const previous = satellite[index - 1];
    const next = satellite[index + 1];
    return isSatellite ? previous || next : !(previous && next);
  });
}

function departuresFor(shift) {
  return FLIGHTS.filter(flight => flight.shiftId === shift.id && inWindow(flight, shift))
    .sort((left, right) => left.departure - right.departure);
}

export function eligibleCount(shiftId) {
  return departuresFor(shiftById.get(shiftId)).filter(flight => flight.eligible).length;
}

export function validatePlan(assignments, minimumGap) {
  const flights = assignments.flatMap(assignment => assignment.flights);
  const actual = splitCounts(flights);
  const shifts = assignments.map(assignment => assignment.shift);
  return {
    coverage: assignments.length === INITIAL_SHIFT_IDS.length &&
      new Set(shifts.map(shift => shift.date)).size === shifts.length &&
      assignments.every(assignment => assignment.flights.length === SURVEYS_PER_SHIFT),
    calendar: shifts.every(isAvailable),
    eligibility: new Set(flights.map(flight => flight.id)).size === flights.length &&
      assignments.every(({ shift, flights: selected }) => selected.every(flight =>
        flightById.get(flight.id) === flight && flight.eligible && flight.shiftId === shift.id && inWindow(flight, shift)
      )),
    spacing: assignments.every(({ flights: selected }) => selected.every(
      (flight, index) => index === 0 || flight.departure - selected[index - 1].departure >= minimumGap
    )),
    rest: hasEnoughRest(shifts),
    satellite: assignments.every(({ flights: selected }) => validGateSequence(selected)),
    quotas: QUOTAS.map((quota, index) => ({ ...quota, actual: actual[index] })),
    quotaTargets: sameOrder(actual, target),
  };
}

// Keep the earliest valid shift selection for each quota contribution.
function candidateSelections(shift, minimumGap) {
  const eligible = departuresFor(shift).filter(flight => flight.eligible);
  const choices = new Map();
  const selected = [];

  function collect(from) {
    if (selected.length === SURVEYS_PER_SHIFT) {
      if (!validGateSequence(selected)) return;
      const counts = splitCounts(selected);
      const key = counts.join(',');
      if (!choices.has(key)) choices.set(key, { counts, flights: selected.slice() });
      return;
    }

    const remaining = SURVEYS_PER_SHIFT - selected.length;
    for (let index = from; index <= eligible.length - remaining; index += 1) {
      const flight = eligible[index];
      const previous = selected.at(-1);
      if (previous && flight.departure - previous.departure < minimumGap) continue;
      selected.push(flight);
      collect(index + 1);
      selected.pop();
    }
  }

  collect(0);
  return [...choices.values()];
}

function solve(shiftIds, minimumGap, locked = new Map()) {
  const shifts = shiftIds.map(id => shiftById.get(id)).sort((left, right) => bounds(left)[0] - bounds(right)[0]);
  if (!shifts.every(isAvailable) || !hasEnoughRest(shifts)) return null;

  const options = shifts.map(shift => {
    const fixed = locked.get(shift.id);
    return fixed
      ? [{ counts: splitCounts(fixed), flights: fixed }]
      : candidateSelections(shift, minimumGap);
  });

  const selected = [];
  function matchQuotas(index, remaining) {
    if (index === shifts.length) return remaining.every(amount => amount === 0);

    for (const option of options[index]) {
      const after = remaining.map((amount, slot) => amount - option.counts[slot]);
      if (after.some(amount => amount < 0)) continue;
      selected.push({ shift: shifts[index], flights: option.flights, candidates: departuresFor(shifts[index]) });
      if (matchQuotas(index + 1, after)) return true;
      selected.pop();
    }

    return false;
  }

  if (!matchQuotas(0, target)) return null;
  const validation = validatePlan(selected, minimumGap);
  if (Object.entries(validation).some(([key, result]) => key !== 'quotas' && !result)) return null;
  return { assignments: selected, minimumGap, validation };
}

export function buildPlan(shiftIds = INITIAL_SHIFT_IDS, minimumGap = DEFAULT_GAP) {
  return solve(shiftIds, minimumGap);
}

export function replaceShift(plan, removeId, addId) {
  const locked = new Map(plan.assignments.filter(({ shift }) => shift.id !== removeId)
    .map(({ shift, flights }) => [shift.id, flights]));
  const replacement = solve([...locked.keys(), addId], plan.minimumGap, locked);
  if (!replacement) return null;

  const preserved = replacement.assignments.filter(({ shift, flights }) => {
    const previous = locked.get(shift.id);
    return previous && sameOrder(previous.map(flight => flight.id), flights.map(flight => flight.id));
  }).length;
  return { plan: replacement, preserved, lockedCount: locked.size };
}

export function clock(minutes) {
  return [Math.floor(minutes / 60), minutes % 60].map(value => String(value).padStart(2, '0')).join(':');
}

const csvCell = value => '"' + String(value).replaceAll('"', '""') + '"';

export function scheduleCsv(plan) {
  const rows = [['shift_date', 'shift_start', 'shift_end', 'departure', 'flight', 'carrier',
    'destination', 'route', 'schengen_area', 'gate_area']];
  for (const { shift, flights } of plan.assignments) {
    for (const flight of flights) {
      rows.push([shift.date, clock(shift.start), clock(shift.end), clock(flight.departure),
        flight.id, flight.carrier, flight.destination, flight.route, flight.schengenArea, flight.gateArea]);
    }
  }
  return rows.map(row => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}
