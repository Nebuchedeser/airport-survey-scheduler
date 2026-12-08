export const SURVEYS_PER_SHIFT = 6;
export const SHIFT_HOURS = 6;
export const MINIMUM_REST_HOURS = 11;
export const DEFAULT_GAP = 30;

export const QUOTAS = [
  { field: 'route', label: 'Domestic', target: 9 },
  { field: 'route', label: 'International', target: 9 },
  { field: 'carrier', label: 'Aster Air', target: 6 },
  { field: 'carrier', label: 'Cobalt Wings', target: 6 },
  { field: 'carrier', label: 'Juniper Jet', target: 6 },
];

export const SHIFTS = [
  { id: 'jan-12', date: '2027-01-12', start: 360, scenario: 'initial' },
  { id: 'jan-14', date: '2027-01-14', start: 720, scenario: 'initial' },
  { id: 'jan-16', date: '2027-01-16', start: 900, scenario: 'initial' },
  { id: 'jan-15', date: '2027-01-15', start: 420, scenario: 'replacement' },
  { id: 'jan-18', date: '2027-01-18', start: 480, scenario: 'limited' },
].map(shift => ({ ...shift, end: shift.start + SHIFT_HOURS * 60 }));

export const INITIAL_SHIFT_IDS = SHIFTS.filter(shift => shift.scenario === 'initial').map(shift => shift.id);

const carriers = QUOTAS.filter(quota => quota.field === 'carrier').map(quota => quota.label);
const codes = ['AST', 'CBW', 'JJP'];
const destination = {
  Domestic: ['Redwater', 'Cedar Bay', 'Millhaven'],
  International: ['Lake Verdan', 'Port Arlen', 'Isla Brisa'],
};

function makeFlight(shift, index, slot, offset, alternative = false) {
  const rotation = shift.scenario === 'replacement' ? 1 : index;
  const carrierIndex = (slot + rotation + Number(alternative)) % carriers.length;
  const route = (slot + rotation + Number(alternative)) % 2 === 0 ? 'Domestic' : 'International';
  return {
    id: `${codes[carrierIndex]} ${(index + 1) * 100 + slot * 2 + Number(alternative)}`,
    shiftId: shift.id,
    departure: shift.start + offset,
    carrier: carriers[carrierIndex],
    destination: destination[route][(slot + carrierIndex) % 3],
    route,
    eligible: shift.scenario !== 'limited' || (!alternative && slot < 5),
  };
}

export const FLIGHTS = SHIFTS.flatMap((shift, index) =>
  [12, 50, 135, 197, 260, 323].flatMap((offset, slot) => {
    const rotation = shift.scenario === 'replacement' ? 1 : index;
    const primary = offset + ((slot * 3 + rotation * 2) % 7);
    return [
      makeFlight(shift, index, slot, primary),
      makeFlight(shift, index, slot, primary + 14 + (rotation + slot) % 5, true),
    ];
  })
);
