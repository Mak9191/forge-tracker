// Today tab: the daily overview.
import { S, save, today, parseKey, showW, unit, dkey } from '../store.js';
import { A, bus, esc, icon, sheet, num, longDate, ago } from '../ui.js';
import { streak, weekDays, weeklyScore, workoutDays, latestWeight, exById } from '../calc.js';
import { summaryCard, waterCard } from './food.js';
import { cloud } from '../cloud.js';
import { friendCount } from './friends.js';

A['score.info'] = () => {
  const s = weeklyScore();
  sheet(`<div class="sh-eyebrow">This week</div><h2 class="sh-title">Weekly score · ${s.total}</h2>
    <p class="muted sm" style="margin:4px 0 14px">Points reward showing up and improving on your own numbers, not how heavy you lift. Beginners and advanced lifters compete on equal terms. The week runs Monday to Sunday.</p>
    <div class="list plain">${s.parts.map((p) => `<div class="row"><div class="row-main"><div class="row-title">${p.label}</div><div class="row-sub tnum">${p.count} × ${p.each} points${p.count > p.cap ? ` · capped at ${p.cap}` : ''}</div></div><b class="tnum">${p.points}</b></div>`).join('')}</div>`);
};

A['start.hide'] = () => {
  S.settings.hideStart = true;
  save();
  bus.refresh();
};
/** A short to-do list that shows new users what to do first. */
function gettingStarted() {
  if (S.settings.hideStart) return '';
  const steps = [
    [Object.values(S.foodLog).some((d) => d.length), 'Log your first meal', 'Search a food and add it to today', 'data-a="go" data-to="food"'],
    [S.workouts.length > 0, 'Do your first workout', 'Pick a ready-made routine and start', 'data-a="go" data-to="train"'],
    [S.weights.length > 0, 'Log your body weight', 'See your trend over time', 'data-a="wt.log"'],
    [!!cloud.user, 'Create your account', 'Back up your data and use it on any device', 'data-a="au.open" data-m="up"'],
    [friendCount() > 0, 'Add a friend', 'See each other\'s progress and compete', 'data-a="go" data-to="friends"'],
  ];
  const done = steps.filter((s) => s[0]).length;
  if (done === steps.length) return '';
  return `<section class="card start"><div class="card-head"><div><div class="card-title">Getting started</div><div class="muted sm">${done} of ${steps.length} done</div></div>
      <button class="icon-btn subtle" data-a="start.hide" aria-label="Hide getting started">${icon('x', 18)}</button></div>
    <div class="track" style="margin-bottom:6px"><div class="fill" style="width:${(done / steps.length) * 100}%"></div></div>
    ${steps.map(([ok, title, text, attrs]) => `<button class="row tap${ok ? ' is-done' : ''}" ${ok ? 'disabled' : attrs}><i class="tick">${ok ? icon('check', 14, 2.6) : ''}</i>
      <div class="row-main"><div class="row-title">${title}</div><div class="row-sub">${text}</div></div>${ok ? '' : icon('chev', 16)}</button>`).join('')}</section>`;
}

function nextRoutine() {
  if (!S.routines.length) return null;
  const last = [...S.workouts].reverse().find((w) => w.routineId && S.routines.some((r) => r.id === w.routineId));
  if (!last) return S.routines[0];
  const i = S.routines.findIndex((r) => r.id === last.routineId);
  return S.routines[(i + 1) % S.routines.length];
}

export function view() {
  const now = new Date(), k = today(), h = now.getHours();
  const hello = h < 5 ? 'Good evening' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
  const st = streak(), score = weeklyScore();
  const trained = workoutDays();
  const week = weekDays(k).map((d) => {
    const cls = [d === k ? 'today' : '', trained.has(d) ? 'done' : (S.foodLog[d] || []).length ? 'logged' : '', d > k ? 'future' : ''].join(' ');
    return `<div class="wk ${cls}"><span>${'SMTWTFS'[parseKey(d).getDay()]}</span><i>${trained.has(d) ? icon('check', 14, 2.6) : parseKey(d).getDate()}</i></div>`;
  }).join('');

  let train;
  if (S.active) {
    train = `<button class="card resume" data-a="go" data-to="workout"><span class="live-dot"></span><div class="row-main"><div class="card-title">${esc(S.active.name)}</div><div class="muted sm">Workout in progress · <span data-elapsed></span></div></div><span class="btn primary sm">Resume</span></button>`;
  } else {
    const r = nextRoutine();
    const doneToday = S.workouts.some((w) => dkey(new Date(w.start)) === k);
    train = r
      ? `<section class="card up"><div class="row-main"><div class="card-label">${doneToday ? 'Trained today · next up' : 'Up next'}</div><div class="card-title lg">${esc(r.name)}</div>
          <div class="muted sm clamp2">${esc(r.items.slice(0, 3).map((i) => exById(i.exId).name).join(', '))}${r.items.length > 3 ? ` +${r.items.length - 3}` : ''}</div></div>
          <button class="btn primary" data-a="tr.start" data-id="${r.id}">Start</button></section>`
      : `<section class="card up"><div class="row-main"><div class="card-label">Training</div><div class="card-title lg">No routine yet</div><div class="muted sm">Pick a ready-made routine to get going.</div></div>
          <button class="btn primary" data-a="go" data-to="train">Choose</button></section>`;
  }

  const lw = latestWeight(), lastW = S.weights[S.weights.length - 1];
  return `<header class="top hero"><div class="hero-row"><div class="eyebrow">${esc(longDate(now))}</div>
      <div class="streak${st ? ' on' : ''}" data-tip="Days in a row with a workout or food logged">${icon('flame', 15)}<b class="tnum">${st}</b><span>day streak</span></div></div>
      <h1>${hello}${S.profile.name ? ', ' + esc(S.profile.name.split(' ')[0]) : ''}</h1></header>
    ${gettingStarted()}
    ${summaryCard(k, true)}
    ${train}
    <section class="card"><div class="card-head"><div class="card-label">This week</div>
        <button class="score" data-a="score.info">Weekly score <b class="tnum">${score.total}</b> ${icon('chev', 14)}</button></div>
      <div class="week">${week}</div>
      <div class="legend"><span><i class="key-dot done"></i>Trained</span><span><i class="key-dot logged"></i>Food logged</span></div></section>
    ${waterCard(k)}
    <section class="card slim"><div class="row-main"><div class="card-label">${icon('scale', 14)} Body weight</div>
        <div class="card-title lg tnum">${lw ? `${showW(lw, 1)} <small>${unit()}</small>` : 'Not logged yet'}</div>${lastW ? `<div class="muted xs">${esc(ago(parseKey(lastW.d).getTime()))}</div>` : ''}</div>
      <button class="btn soft sm" data-a="wt.log">${icon('plus', 16)} Log</button></section>`;
}
