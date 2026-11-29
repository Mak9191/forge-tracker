// Today tab: the daily overview.
import { S, save, today, parseKey, showW, unit, dkey } from '../store.js';
import { A, bus, esc, icon, sheet, num, longDate, ago } from '../ui.js';
import { streak, weekDays, weeklyScore, workoutDays, latestWeight, exById } from '../calc.js';
import { summaryCard, waterCard } from './food.js';
import { cloud } from '../cloud.js';
import { dayTotals } from '../calc.js';
import { V, friendCount, loadFriends, avatarOf } from './friends.js';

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
    [friendCount() > 0, 'Add a friend', 'See each other\'s progress and compete', 'data-a="go" data-to="v-people"'],
  ];
  const done = steps.filter((s) => s[0]).length;
  if (done === steps.length) return '';
  return `<section class="card start"><div class="card-head"><div><div class="card-title">Getting started</div><div class="muted sm">${done} of ${steps.length} done</div></div>
      <button class="icon-btn subtle" data-a="start.hide" aria-label="Hide getting started">${icon('x', 18)}</button></div>
    <div class="track" style="margin-bottom:6px"><div class="fill" style="width:${(done / steps.length) * 100}%"></div></div>
    ${steps.filter((x) => !x[0]).map(([, title, text, attrs]) => `<button class="row tap" ${attrs}><i class="tick"></i>
      <div class="row-main"><div class="row-title">${title}</div><div class="row-sub">${text}</div></div>${icon('chev', 16)}</button>`).join('')}</section>`;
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
  const st = streak();
  if (cloud.user) loadFriends();

  const t = dayTotals(k), T = S.targets, left = Math.round(T.kcal - t.kcal);
  const food = `<button class="tile" data-a="go" data-to="food"><div class="card-label">${icon('food', 14)} Food today</div>
      <div class="tile-num tnum">${num(Math.abs(left))}</div><div class="muted xs">${left >= 0 ? 'kcal left' : 'kcal over'} of ${num(T.kcal)}</div>
      <div class="track"><div class="fill" style="width:${Math.min(100, T.kcal ? (t.kcal / T.kcal) * 100 : 0)}%"></div></div><span class="tile-cta">${icon('plus', 15)} Log food</span></button>`;
  let train;
  if (S.active) {
    train = `<button class="tile" data-a="go" data-to="workout"><div class="card-label"><span class="live-dot"></span> In progress</div><div class="tile-title">${esc(S.active.name)}</div>
      <div class="muted xs tnum" data-elapsed></div><span class="tile-cta on">Resume ${icon('chev', 14)}</span></button>`;
  } else {
    const r = nextRoutine();
    train = r
      ? `<button class="tile" data-a="tr.start" data-id="${r.id}"><div class="card-label">${icon('dumbbell', 14)} Up next</div><div class="tile-title">${esc(r.name)}</div>
          <div class="muted xs">${r.items.length} ${r.items.length === 1 ? 'exercise' : 'exercises'}</div><span class="tile-cta on">Start workout ${icon('chev', 14)}</span></button>`
      : `<button class="tile" data-a="go" data-to="train"><div class="card-label">${icon('dumbbell', 14)} Training</div><div class="tile-title">No routine yet</div>
          <div class="muted xs">Pick a ready-made one</div><span class="tile-cta on">Choose ${icon('chev', 14)}</span></button>`;
  }

  // a window into Friend Verse
  const friends = V.friends, live = friends.filter((f) => f.sum.live), trained = friends.filter((f) => f.sum.last && dkey(new Date(f.sum.last)) === k);
  const peekText = !cloud.user || !friends.length ? ['Friend Verse', 'See what your friends eat and train, and compete with them']
    : live.length ? [`${esc(live[0].name)} is training right now`, live.length > 1 ? `and ${live.length - 1} more of your friends` : 'Tap to watch their workout']
    : trained.length ? [`${trained.length} of your friends trained today`, 'See their workouts and meals'] : ['No friend has trained yet today', 'Be the first, then nudge them'];
  const peek = `<button class="card peek" data-a="verse.enter"><span class="peek-ic">${icon('planet', 22)}</span>
      <div class="row-main"><div class="card-title">${peekText[0]}</div><div class="muted sm">${peekText[1]}</div></div>
      ${friends.length ? `<span class="peek-avs">${friends.slice(0, 3).map((f) => avatarOf(f)).join('')}</span>` : ''}${icon('chev', 16)}</button>`;

  const score = weeklyScore(), trainedDays = workoutDays();
  const week = weekDays(k).map((d) => {
    const cls = [d === k ? 'today' : '', trainedDays.has(d) ? 'done' : (S.foodLog[d] || []).length ? 'logged' : '', d > k ? 'future' : ''].join(' ');
    return `<div class="wk ${cls}"><span>${'SMTWTFS'[parseKey(d).getDay()]}</span><i>${trainedDays.has(d) ? icon('check', 14, 2.6) : parseKey(d).getDate()}</i></div>`;
  }).join('');
  const lw = latestWeight(), lastW = S.weights[S.weights.length - 1];

  return `<header class="top hero"><div class="hero-row"><div class="eyebrow">${esc(longDate(now))}</div>
      <div class="streak${st ? ' on' : ''}" data-tip="Days in a row with a workout or food logged">${icon('flame', 15)}<b class="tnum">${st}</b><span>day streak</span></div></div>
      <h1>${hello}${S.profile.name ? ', ' + esc(S.profile.name.split(' ')[0]) : ''}</h1></header>
    ${gettingStarted()}
    <div class="tiles">${food}${train}</div>
    ${peek}
    <section class="card"><div class="card-head"><div class="card-label">This week</div>
        <button class="score" data-a="score.info">Weekly score <b class="tnum">${score.total}</b> ${icon('chev', 14)}</button></div>
      <button class="week-btn" data-a="cal.open" aria-label="Open calendar"><div class="week">${week}</div>
      <div class="legend"><span><i class="key-dot done"></i>Trained</span><span><i class="key-dot logged"></i>Food logged</span><span class="accent-text">Open calendar ${icon('chev', 12)}</span></div></button></section>
    ${waterCard(k)}
    <section class="card slim"><div class="row-main"><div class="card-label">${icon('scale', 14)} Body weight</div>
        <div class="card-title lg tnum">${lw ? `${showW(lw, 1)} <small>${unit()}</small>` : 'Not logged yet'}</div>${lastW ? `<div class="muted xs">${esc(ago(parseKey(lastW.d).getTime()))}</div>` : ''}</div>
      <button class="btn soft sm" data-a="wt.log">${icon('plus', 16)} Log</button></section>`;
}
