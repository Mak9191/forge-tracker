// Month calendar: every day coloured by how it went, with a detail panel for the day you tap.
// Works for your own data and, inside Friend Verse, for a friend's.
import { S, today, dkey, parseKey, showW, unit } from '../store.js';
import { A, bus, esc, icon, sheet, setSheet, closeAllSheets, num, duration, longDate } from '../ui.js';
import { using, dayTotals, onTarget, workoutVolume, dayStatus, firstDayKey, workoutDays } from '../calc.js';
import { setDay } from './food.js';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MODES = [['all', 'Overall'], ['training', 'Training'], ['food', 'Food']];
const LEGEND = {
  all: [['good', 'Trained, or hit the food target'], ['warn', 'Logged something'], ['bad', 'Nothing logged']],
  training: [['good', 'Trained'], ['none', 'Rest day']],
  food: [['good', 'On target'], ['warn', 'A little off (within 20%)'], ['bad', 'Far off target'], ['none', 'Not logged']],
};
const WORDS = { good: 'good day', warn: 'partly done', bad: 'missed', none: 'nothing logged', future: 'not yet' };
export const newCal = () => {
  const d = new Date();
  return { y: d.getFullYear(), m: d.getMonth(), mode: 'all', sel: today() };
};
export const legendHTML = (mode) => `<div class="cal-legend">${LEGEND[mode].map(([c, text]) => `<span><i class="cd-key ${c}"></i>${text}</span>`).join('')}${mode !== 'training' ? `<span><i class="cd-dot"></i>Workout that day</span>` : ''}</div>`;

/** What happened on one day. `own` adds the links that only make sense for your own diary. */
function dayHTML(st, k, own, ns) {
  const ws = st.workouts.filter((w) => dkey(new Date(w.start)) === k), log = st.foodLog[k] || [], u = unit();
  const t = dayTotals(k), T = st.targets;
  const workouts = ws.map((w) => `<button class="row tap" data-a="${own ? 'tr.hist' : 'fr.workout'}" data-id="${esc(w.id)}">${icon('dumbbell', 20)}<div class="row-main"><div class="row-title">${esc(w.name)}</div>
      <div class="row-sub tnum">${duration(w.end - w.start)} · ${num(showW(workoutVolume(w), 0))} ${u}${(w.prs || []).length ? ` · ${w.prs.length} ${w.prs.length === 1 ? 'record' : 'records'}` : ''}</div></div>${icon('chev', 16)}</button>`).join('');
  const food = log.length ? `<button class="row tap" data-a="${ns}.food" data-k="${k}">${icon('food', 20)}<div class="row-main"><div class="row-title tnum">${num(t.kcal)} of ${num(T.kcal)} kcal${onTarget(k) ? ' · on target' : ''}</div>
      <div class="row-sub tnum">Protein ${num(t.p)} / ${T.p} g · ${log.length} ${log.length === 1 ? 'food' : 'foods'}</div></div>${icon('chev', 16)}</button>` : '';
  const weight = st.weights.find((w) => w.d === k);
  const wrow = weight ? `<div class="row">${icon('scale', 20)}<div class="row-main"><div class="row-title tnum">${showW(weight.kg, 1)} ${u}</div><div class="row-sub">Body weight</div></div></div>` : '';
  return `<div class="sec-head" style="margin-top:18px"><h3>${esc(k === today() ? 'Today' : longDate(parseKey(k)))}</h3></div>
    ${workouts || food || wrow ? `<div class="list plain">${workouts}${food}${wrow}</div>` : `<p class="muted sm">${k > today() ? 'This day has not happened yet.' : 'Nothing was logged on this day.'}</p>`}
    ${own && !log.length && k <= today() ? `<button class="btn soft sm" data-a="cal.food" data-k="${k}" style="margin-top:10px">${icon('plus', 16)} Log food for this day</button>` : ''}`;
}

/**
 * The month grid plus legend, summary and day detail.
 * c = { y, m, mode, sel }; ns = action prefix ('cal' for yours, 'pcal' in a friend's profile); state = whose data.
 */
export function monthHTML(c, { ns = 'cal', state = S, own = true } = {}) {
  return using(state, () => {
    const trained = workoutDays(), start = firstDayKey(), now = today();
    const first = new Date(c.y, c.m, 1), days = new Date(c.y, c.m + 1, 0).getDate();
    const lead = (first.getDay() + 6) % 7; // Monday first
    const cells = [], tally = { good: 0, warn: 0, bad: 0 };
    let workouts = 0, foodHit = 0;
    for (let i = 0; i < lead; i++) cells.push('<span class="cd blank"></span>');
    for (let d = 1; d <= days; d++) {
      const k = dkey(new Date(c.y, c.m, d)), stt = dayStatus(k, c.mode, trained, start);
      if (tally[stt] != null) tally[stt]++;
      if (k <= now) {
        workouts += state.workouts.filter((w) => dkey(new Date(w.start)) === k).length;
        if ((state.foodLog[k] || []).length && onTarget(k)) foodHit++;
      }
      cells.push(`<button class="cd ${stt}${k === c.sel ? ' sel' : ''}${k === now ? ' now' : ''}" data-a="${ns}.day" data-k="${k}" aria-label="${d}, ${WORDS[stt]}${trained.has(k) ? ', trained' : ''}">
        <span class="tnum">${d}</span>${trained.has(k) && c.mode !== 'training' ? '<i></i>' : ''}</button>`);
    }
    const isNow = c.y === new Date().getFullYear() && c.m === new Date().getMonth();
    const summary = [`${workouts} ${workouts === 1 ? 'workout' : 'workouts'}`, `${foodHit} ${foodHit === 1 ? 'day' : 'days'} on food target`];
    if (c.mode === 'all' && tally.bad) summary.push(`${tally.bad} missed`);
    return `<div class="cal-head"><button class="icon-btn" data-a="${ns}.month" data-d="-1" aria-label="Previous month">${icon('left', 18)}</button>
        <h2 class="sh-title">${MONTHS[c.m]} ${c.y}</h2><button class="icon-btn" data-a="${ns}.month" data-d="1" aria-label="Next month" ${isNow ? 'disabled' : ''}>${icon('chev', 18)}</button></div>
      <div class="seg wide" style="margin:12px 0 14px">${MODES.map(([m, l]) => `<button class="${c.mode === m ? 'on' : ''}" data-a="${ns}.mode" data-m="${m}">${l}</button>`).join('')}</div>
      <div class="cal-dow">${'MTWTFSS'.split('').map((x) => `<span>${x}</span>`).join('')}</div>
      <div class="cal-grid">${cells.join('')}</div>
      ${legendHTML(c.mode)}
      <p class="muted sm center tnum" style="margin-top:12px">${summary.join(' · ')}</p>
      ${dayHTML(state, c.sel, own, ns)}`;
  });
}
/** Move a calendar to another month. Returns false when that month is in the future. */
export function shiftMonth(c, d) {
  const next = new Date(c.y, c.m + Number(d), 1);
  if (next > new Date()) return false;
  c.y = next.getFullYear();
  c.m = next.getMonth();
  const now = new Date();
  c.sel = c.y === now.getFullYear() && c.m === now.getMonth() ? today() : dkey(next);
  return true;
}

// ---------- your own calendar ----------
let cal = newCal();
A['cal.open'] = () => {
  cal = newCal();
  sheet(monthHTML(cal), { tall: true });
};
A['cal.month'] = ({ d }) => shiftMonth(cal, d) && setSheet(monthHTML(cal));
A['cal.mode'] = ({ m }) => {
  cal.mode = m;
  setSheet(monthHTML(cal));
};
A['cal.day'] = ({ k }) => {
  cal.sel = k;
  setSheet(monthHTML(cal));
};
A['cal.food'] = ({ k }) => {
  closeAllSheets();
  bus.go('food');
  setDay(k);
  bus.refresh();
};
