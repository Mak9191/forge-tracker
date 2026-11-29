// Month calendar: every day coloured by how it went, with a detail panel for the day you tap.
import { S, today, dkey, parseKey, addDays, showW, unit } from '../store.js';
import { A, bus, esc, icon, sheet, setSheet, closeAllSheets, num, duration, longDate } from '../ui.js';
import { dayTotals, onTarget, workoutVolume } from '../calc.js';
import { setDay } from './food.js';

const cal = { y: 0, m: 0, mode: 'all', sel: null };
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MODES = [['all', 'Overall'], ['training', 'Training'], ['food', 'Food']];
const LEGEND = {
  all: [['good', 'Trained, or hit your food target'], ['warn', 'Logged something'], ['bad', 'Nothing logged']],
  training: [['good', 'Trained'], ['none', 'Rest day']],
  food: [['good', 'On target'], ['warn', 'A little off (within 20%)'], ['bad', 'Far off target'], ['none', 'Not logged']],
};

/** The first day the app has any record of, so earlier days are not shown as missed. */
function firstDay() {
  const ks = [dkey(new Date(S.createdAt))];
  if (S.workouts.length) ks.push(dkey(new Date(S.workouts[0].start)));
  const food = Object.keys(S.foodLog).filter((k) => S.foodLog[k].length).sort()[0];
  if (food) ks.push(food);
  if (S.weights.length) ks.push(S.weights[0].d);
  return ks.sort()[0];
}
function workoutsByDay() {
  const map = new Map();
  for (const w of S.workouts) {
    const k = dkey(new Date(w.start));
    map.set(k, [...(map.get(k) || []), w]);
  }
  return map;
}
function statusOf(k, byDay, start) {
  const now = today();
  if (k > now) return 'future';
  const trained = byDay.has(k), logged = (S.foodLog[k] || []).length > 0, hit = logged && onTarget(k);
  if (cal.mode === 'training') return trained ? 'good' : 'none';
  if (cal.mode === 'food') {
    if (!logged) return 'none';
    if (hit) return 'good';
    const T = S.targets.kcal || 1;
    return Math.abs(dayTotals(k).kcal - T) / T <= 0.2 ? 'warn' : 'bad';
  }
  if (trained || hit) return 'good';
  if (logged) return 'warn';
  return k < now && k >= start ? 'bad' : 'none';
}
const WORDS = { good: 'good day', warn: 'partly done', bad: 'missed', none: 'nothing logged', future: 'not yet' };

function dayHTML(k, byDay) {
  const ws = byDay.get(k) || [], log = S.foodLog[k] || [], u = unit();
  const t = dayTotals(k), T = S.targets;
  const workouts = ws.map((w) => `<button class="row tap" data-a="tr.hist" data-id="${esc(w.id)}">${icon('dumbbell', 20)}<div class="row-main"><div class="row-title">${esc(w.name)}</div>
      <div class="row-sub tnum">${duration(w.end - w.start)} · ${num(showW(workoutVolume(w), 0))} ${u}${(w.prs || []).length ? ` · ${w.prs.length} ${w.prs.length === 1 ? 'record' : 'records'}` : ''}</div></div>${icon('chev', 16)}</button>`).join('');
  const food = log.length ? `<button class="row tap" data-a="cal.food" data-k="${k}">${icon('food', 20)}<div class="row-main"><div class="row-title tnum">${num(t.kcal)} of ${num(T.kcal)} kcal${onTarget(k) ? ' · on target' : ''}</div>
      <div class="row-sub tnum">Protein ${num(t.p)} / ${T.p} g · ${log.length} ${log.length === 1 ? 'food' : 'foods'}</div></div>${icon('chev', 16)}</button>` : '';
  const weight = S.weights.find((w) => w.d === k);
  const wrow = weight ? `<div class="row">${icon('scale', 20)}<div class="row-main"><div class="row-title tnum">${showW(weight.kg, 1)} ${u}</div><div class="row-sub">Body weight</div></div></div>` : '';
  return `<div class="sec-head" style="margin-top:18px"><h3>${esc(k === today() ? 'Today' : longDate(parseKey(k)))}</h3></div>
    ${workouts || food || wrow ? `<div class="list plain">${workouts}${food}${wrow}</div>` : `<p class="muted sm">${k > today() ? 'This day has not happened yet.' : 'Nothing was logged on this day.'}</p>`}
    ${!log.length && k <= today() ? `<button class="btn soft sm" data-a="cal.food" data-k="${k}" style="margin-top:10px">${icon('plus', 16)} Log food for this day</button>` : ''}`;
}

function html() {
  const byDay = workoutsByDay(), start = firstDay(), now = today();
  const first = new Date(cal.y, cal.m, 1), days = new Date(cal.y, cal.m + 1, 0).getDate();
  const lead = (first.getDay() + 6) % 7; // Monday first
  const cells = [];
  const tally = { good: 0, warn: 0, bad: 0 };
  let workouts = 0, foodHit = 0;
  for (let i = 0; i < lead; i++) cells.push('<span class="cd blank"></span>');
  for (let d = 1; d <= days; d++) {
    const k = dkey(new Date(cal.y, cal.m, d)), st = statusOf(k, byDay, start);
    if (tally[st] != null) tally[st]++;
    if (k <= now) {
      workouts += (byDay.get(k) || []).length;
      if ((S.foodLog[k] || []).length && onTarget(k)) foodHit++;
    }
    cells.push(`<button class="cd ${st}${k === cal.sel ? ' sel' : ''}${k === now ? ' now' : ''}" data-a="cal.day" data-k="${k}" aria-label="${d}, ${WORDS[st]}${byDay.has(k) ? ', trained' : ''}">
      <span class="tnum">${d}</span>${byDay.has(k) && cal.mode !== 'training' ? '<i></i>' : ''}</button>`);
  }
  const isNow = cal.y === new Date().getFullYear() && cal.m === new Date().getMonth();
  const summary = [`${workouts} ${workouts === 1 ? 'workout' : 'workouts'}`, `${foodHit} ${foodHit === 1 ? 'day' : 'days'} on food target`];
  if (cal.mode === 'all' && tally.bad) summary.push(`${tally.bad} missed`);
  return `<div class="cal-head"><button class="icon-btn" data-a="cal.month" data-d="-1" aria-label="Previous month">${icon('left', 18)}</button>
      <h2 class="sh-title">${MONTHS[cal.m]} ${cal.y}</h2><button class="icon-btn" data-a="cal.month" data-d="1" aria-label="Next month" ${isNow ? 'disabled' : ''}>${icon('chev', 18)}</button></div>
    <div class="seg wide" style="margin:12px 0 14px">${MODES.map(([m, l]) => `<button class="${cal.mode === m ? 'on' : ''}" data-a="cal.mode" data-m="${m}">${l}</button>`).join('')}</div>
    <div class="cal-dow">${'MTWTFSS'.split('').map((x) => `<span>${x}</span>`).join('')}</div>
    <div class="cal-grid">${cells.join('')}</div>
    <div class="cal-legend">${LEGEND[cal.mode].map(([c, text]) => `<span><i class="cd-key ${c}"></i>${text}</span>`).join('')}${cal.mode !== 'training' ? `<span><i class="cd-dot"></i>Workout that day</span>` : ''}</div>
    <p class="muted sm center tnum" style="margin-top:12px">${summary.join(' · ')}</p>
    ${dayHTML(cal.sel, byDay)}`;
}

A['cal.open'] = () => {
  const d = new Date();
  Object.assign(cal, { y: d.getFullYear(), m: d.getMonth(), sel: today() });
  sheet(html(), { tall: true });
};
A['cal.month'] = ({ d }) => {
  const next = new Date(cal.y, cal.m + Number(d), 1);
  if (next > new Date()) return;
  cal.y = next.getFullYear();
  cal.m = next.getMonth();
  const now = new Date();
  cal.sel = cal.y === now.getFullYear() && cal.m === now.getMonth() ? today() : dkey(next);
  setSheet(html());
};
A['cal.mode'] = ({ m }) => {
  cal.mode = m;
  setSheet(html());
};
A['cal.day'] = ({ k }) => {
  cal.sel = k;
  setSheet(html());
};
A['cal.food'] = ({ k }) => {
  closeAllSheets();
  bus.go('food');
  setDay(k);
  bus.refresh();
};
