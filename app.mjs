import { DEFAULT_GAP, INITIAL_SHIFT_IDS, MINIMUM_REST_HOURS, SHIFTS, SURVEYS_PER_SHIFT } from './data.mjs?v=2';
import { buildPlan, clock, eligibleCount, replaceShift, scheduleCsv } from './scheduler.mjs?v=2';

const days = document.querySelector('#schedule-days');
const detail = document.querySelector('#shift-detail');
const replacementInput = document.querySelector('#replacement');
const gapInput = document.querySelector('#gap');
const replacementNote = document.querySelector('#replacement-note');
const rebuildNote = document.querySelector('#rebuild-note');
const download = document.querySelector('#download');
const verified = document.querySelector('#verified');
const results = document.querySelector('#validation-results');

const dateLabel = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
const displayDate = shift => dateLabel.format(new Date(`${shift.date}T00:00:00Z`));
const hours = shift => `${clock(shift.start)}–${clock(shift.end)}`;
const defaultRebuildNote = rebuildNote.textContent;
const defaultReplacementNote = replacementNote.textContent;

let plan = buildPlan();
let activeShift = INITIAL_SHIFT_IDS[1];

function showNote(element, message, warning = false) {
  element.textContent = message;
  element.classList.toggle('warning', warning);
}

function renderDays() {
  days.innerHTML = plan.assignments.map(({ shift, flights }) => `
    <button type="button" class="day" data-shift="${shift.id}" aria-pressed="${shift.id === activeShift}">
      <strong>${displayDate(shift)}</strong>
      <span>${hours(shift)}</span>
      <small>${flights.length} scheduled</small>
    </button>`).join('');
}

function renderShift() {
  const { shift, flights, candidates } = plan.assignments.find(assignment => assignment.shift.id === activeShift);
  const marks = [...candidates.filter(flight => flight.eligible && !flights.includes(flight)), ...flights];
  const dots = marks.map(flight => {
    const position = (flight.departure - shift.start) / (shift.end - shift.start) * 100;
    return `<span class="departure ${flights.includes(flight) ? 'sampled' : ''}" style="--at:${position}%"></span>`;
  }).join('');
  const ticks = [0, 0.25, 0.5, 0.75, 1].map(fraction =>
    `<span>${clock(shift.start + (shift.end - shift.start) * fraction)}</span>`).join('');
  const rows = flights.map((flight, index) => {
    const gap = index === 0 ? '—' : `${flight.departure - flights[index - 1].departure} min`;
    return `<tr>
      <td><time datetime="${clock(flight.departure)}">${clock(flight.departure)}</time></td>
      <td>${flight.id}</td>
      <td>${flight.destination}<small class="table-detail${flight.gateArea === 'Satellite' ? ' satellite' : ''}">${flight.gateArea}</small></td>
      <td>${flight.route}<small class="table-detail">${flight.schengenArea}</small></td>
      <td>${gap}</td>
    </tr>`;
  }).join('');

  detail.innerHTML = `
    <div class="shift-head">
      <h3 id="shift-title">${displayDate(shift)} departures</h3>
      <p>${flights.length} selected / ${eligibleCount(shift.id)} eligible</p>
    </div>
    <div class="timeline" aria-hidden="true">
      <div class="track">${dots}</div>
      <div class="ticks">${ticks}</div>
    </div>
    <div class="legend" aria-hidden="true"><span>Selected flight</span><span>Other eligible flight</span></div>
    <div class="table-wrap" tabindex="0" role="region" aria-label="Selected flights table">
      <table>
        <thead><tr><th scope="col">Departs</th><th scope="col">Flight</th><th scope="col">Destination</th><th scope="col">Route</th><th scope="col">Gap</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>`;
}

function renderValidation() {
  const { validation, minimumGap } = plan;
  const checks = [
    [validation.coverage, `${plan.assignments.length} shifts · ${SURVEYS_PER_SHIFT} flights each`],
    [validation.calendar, 'Blocked dates excluded'],
    [validation.eligibility, 'All flights eligible and within shift'],
    [validation.spacing, `${minimumGap}-minute minimum gap`],
    [validation.rest, `At least ${MINIMUM_REST_HOURS} hours between shifts`],
    [validation.satellite, 'No isolated satellite flights or single terminal flights between satellite groups'],
  ];
  const groups = validation.quotas.filter(quota => quota.field === 'trafficGroup');
  const carriers = validation.quotas.filter(quota => quota.field === 'carrier');
  const meters = quotas => quotas.map(({ label, actual, target }) =>
    `<div class="quota"><span>${label}</span><strong>${actual} / ${target}</strong>
      <meter min="0" max="${target}" value="${actual}" aria-label="${label} quota"></meter></div>`).join('');

  verified.textContent = checks.every(([pass]) => pass) && validation.quotaTargets ? 'Passed' : 'Review';
  results.innerHTML = `
    <ul class="checks">${checks.map(([pass, label]) => `<li><span aria-hidden="true">${pass ? '✓' : '!'}</span>${label}</li>`).join('')}</ul>
    <div class="quota-group"><h3>Traffic-group quotas</h3>${meters(groups)}</div>
    <div class="quota-group"><h3>Carrier quotas</h3>${meters(carriers)}</div>`;
}

function render() {
  renderDays();
  renderShift();
  renderValidation();
  const inUse = new Set(plan.assignments.map(({ shift }) => shift.id));
  replacementInput.innerHTML = SHIFTS.filter(shift => !inUse.has(shift.id) && shift.id !== activeShift)
    .map(shift => {
      const restriction = { limited: ' · limited', blocked: ' · blocked' }[shift.scenario] ?? '';
      return `<option value="${shift.id}">${displayDate(shift)} · ${hours(shift)}${restriction}</option>`;
    }).join('');
  gapInput.value = String(plan.minimumGap);
  download.disabled = false;
}

days.addEventListener('click', event => {
  const button = event.target.closest('button[data-shift]');
  if (!button || button.dataset.shift === activeShift) return;
  activeShift = button.dataset.shift;
  showNote(replacementNote, defaultReplacementNote);
  render();
  days.querySelector('[aria-pressed="true"]').focus();
});

document.querySelector('#replace-form').addEventListener('submit', event => {
  event.preventDefault();
  const nextId = replacementInput.value;
  const chosen = SHIFTS.find(shift => shift.id === nextId);
  if (chosen.scenario === 'blocked') {
    showNote(replacementNote, `${displayDate(chosen)} is blocked for fieldwork. Your current schedule is still active.`, true);
    return;
  }
  const result = replaceShift(plan, activeShift, nextId);
  if (!result) {
    const eligible = eligibleCount(nextId);
    const reason = eligible < SURVEYS_PER_SHIFT
      ? `Only ${eligible} eligible flights on ${displayDate(chosen)}. The shift needs ${SURVEYS_PER_SHIFT}.`
      : `${displayDate(chosen)} cannot meet the current validation rules with the other shifts locked.`;
    showNote(replacementNote, `${reason} Your current schedule is still active.`, true);
    return;
  }
  plan = result.plan;
  activeShift = nextId;
  render();
  showNote(replacementNote, `Shift moved to ${displayDate(chosen)}. ${result.preserved} of ${result.lockedCount} other shifts preserved, including every selected flight.`);
});

document.querySelector('#rebuild-form').addEventListener('submit', event => {
  event.preventDefault();
  const requestedGap = Number(gapInput.value);
  const rebuilt = buildPlan(plan.assignments.map(({ shift }) => shift.id), requestedGap);
  if (!rebuilt) {
    gapInput.value = String(plan.minimumGap);
    showNote(rebuildNote, `No valid plan at ${requestedGap} minutes. The current schedule still uses ${plan.minimumGap} minutes.`, true);
    return;
  }
  plan = rebuilt;
  render();
  showNote(rebuildNote, `Rebuilt and validated at a ${requestedGap}-minute minimum gap.`);
  showNote(replacementNote, defaultReplacementNote);
});

download.addEventListener('click', () => {
  const url = URL.createObjectURL(new Blob([scheduleCsv(plan)], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'airport-survey-schedule.csv';
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
});

if (plan) {
  render();
} else {
  showNote(rebuildNote, `No schedule found at the ${DEFAULT_GAP}-minute minimum gap.`, true);
}
