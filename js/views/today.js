// Today tab: the daily overview.
import { S, today, parseKey, showW, unit, dkey } from '../store.js';
import { A, esc, icon, sheet, num, longDate, ago } from '../ui.js';
import { streak, weekDays, weeklyScore, workoutDays, latestWeight, exById } from '../calc.js';
import { summaryCard, waterCard } from './food.js';

A['score.info'] = () => {
  const s = weeklyScore();
  sheet(`<div class="sh-eyebrow">This week</div><h2 class="sh-title">Weekly score · ${s.total}</h2>
    <p class="muted sm" style="margin:4px 0 14px">Points reward showing up and improving on your own numbers, not how heavy you lift. Beginners and advanced lifters compete on equal terms.</p>
    <div class="list plain">${s.parts.map((p) => `<div class="row"><div class="row-main"><div class="row-title">${p.label}</div><div class="row-sub tnum">${p.count} × ${p.each} points${p.count > p.cap ? ` · capped at ${p.cap}` : ''}</div></div><b class="tnum">${p.points}</b></div>`).join('')}</div>`);
};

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
      : `<section class="card up"><div class="row-main"><div class="card-label">Training</div><div class="card-title lg">Start your first workout</div><div class="muted sm">Pick a template or let the app build one.</div></div>
          <button class="btn primary" data-a="go" data-to="train">Begin</button></section>`;
  }

  const lw = latestWeight(), lastW = S.weights[S.weights.length - 1];
  return `<header class="top hero"><div><div class="eyebrow">${esc(longDate(now))}</div><h1>${hello}${S.profile.name ? ', ' + esc(S.profile.name.split(' ')[0]) : ''}</h1></div>
      <div class="streak${st ? ' on' : ''}" data-tip="${st} day streak">${icon('flame', 16)}<b class="tnum">${st}</b></div></header>
    ${summaryCard(k, true)}
    ${train}
    <section class="card"><div class="card-head"><div class="card-label">This week</div>
        <button class="score" data-a="score.info"><b class="tnum">${score.total}</b> pts ${icon('chev', 14)}</button></div>
      <div class="week">${week}</div></section>
    ${waterCard(k)}
    <section class="card slim"><div class="row-main"><div class="card-label">${icon('scale', 14)} Body weight</div>
        <div class="card-title lg tnum">${lw ? `${showW(lw, 1)} <small>${unit()}</small>` : 'Not logged yet'}</div>${lastW ? `<div class="muted xs">${esc(ago(parseKey(lastW.d).getTime()))}</div>` : ''}</div>
      <button class="btn soft sm" data-a="wt.log">${icon('plus', 16)} Log</button></section>`;
}
