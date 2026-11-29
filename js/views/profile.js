// A person's profile inside Friend Verse: overview, training, food and body, each on its own tab.
import { S, save, uid, showW, unit, today, dkey, parseKey, addDays } from '../store.js';
import { A, bus, esc, icon, sheet, setSheet, closeSheet, closeAllSheets, confirmSheet, toast, num, ago, lineChart, barChart, ring, macroBar, longDate, clock } from '../ui.js';
import { using, weekStats, streak, bestStreak, dayTotals, workoutDays, weekDays, latestWeight, bests, exById, workoutVolume, muscleSplit } from '../calc.js';
import { monthHTML, shiftMonth, newCal } from './calendar.js';
import { cloud } from '../cloud.js';
import { V, person, avatarOf, statusLine, act } from './friends.js';
import { workoutDetail } from './train.js';
import { thumb } from '../pics.js';

const pf = { id: null, tab: 'overview', day: today(), cal: newCal() };
const MEALS = ['Breakfast', 'Lunch', 'Dinner', 'Snacks'];
const stat = (v, label) => `<div class="stat"><div class="stat-val tnum">${v}</div><div class="stat-label">${label}</div></div>`;

// ---------- overview ----------
function versusHTML(fr) {
  const me = weekStats(), them = fr.sum, u = unit();
  const rows = [
    ['Score', me.score, them.score, (v) => v],
    ['Workouts', me.workouts, them.workouts, (v) => v],
    [`Volume, ${u}`, me.volume, them.volume, (v) => num(showW(v, 0))],
    ['Records', me.records, them.records, (v) => v],
    ['Day streak', me.streak, them.streak, (v) => v],
  ];
  const wins = rows.filter((r) => r[1] > r[2]).length, losses = rows.filter((r) => r[2] > r[1]).length;
  const verdict = wins > losses ? 'You are ahead this week' : losses > wins ? `${esc(fr.name)} is ahead this week` : 'You are level this week';
  return `<div class="card flat versus"><div class="card-label">You vs ${esc(fr.name)} · this week</div>
    <div class="vs-head"><b>You</b><span>${verdict}</span><b>${esc(fr.name.split(' ')[0])}</b></div>
    ${rows.map(([label, a, b, f]) => `<div class="vs-row"><b class="tnum${a > b ? ' win' : ''}">${f(a)}</b><span>${label}</span><b class="tnum${b > a ? ' win' : ''}">${f(b)}</b></div>`).join('')}</div>`;
}
/** Lifts both of you do, compared by estimated one-rep max. */
function strengthHTML(fr) {
  const u = unit(), mine = new Set(S.workouts.flatMap((w) => w.exercises.map((e) => e.exId)));
  const shared = [...new Set(fr.state.workouts.flatMap((w) => w.exercises.map((e) => e.exId)))].filter((id) => mine.has(id));
  const rows = shared.map((id) => ({ id, a: bests(id).orm, b: using(fr.state, () => bests(id).orm) })).filter((r) => r.a > 0 && r.b > 0)
    .sort((x, y) => Math.max(y.a, y.b) - Math.max(x.a, x.b)).slice(0, 4);
  if (!rows.length) return '';
  const first = esc(fr.name.split(' ')[0]);
  return `<div class="card flat"><div class="card-label">Strength on lifts you both do · estimated 1RM</div>
    ${rows.map((r) => {
      const max = Math.max(r.a, r.b), pct = Math.round((Math.abs(r.a - r.b) / Math.min(r.a, r.b)) * 100);
      const bar = (label, v, win) => `<div class="sbar"><span>${label}</span><div class="track"><div class="fill${win ? '' : ' dim'}" style="width:${(v / max) * 100}%"></div></div><b class="tnum">${showW(v, 1)} ${u}</b></div>`;
      return `<div class="strength"><div class="strength-top">${thumb(r.id)}<div class="row-main"><div class="row-title">${esc(exById(r.id).name)}</div>
        <div class="row-sub">${r.a === r.b ? 'Level' : `${r.a > r.b ? 'You are' : first + ' is'} ${pct}% stronger`}</div></div></div>
        ${bar('You', r.a, r.a >= r.b)}${bar(first, r.b, r.b >= r.a)}</div>`;
    }).join('')}</div>`;
}
function liveHTML(fr) {
  const a = fr.state.active;
  if (!a) return '';
  const cur = a.exercises.find((e) => e.sets.some((s) => !s.done)) || a.exercises[a.exercises.length - 1];
  const done = a.exercises.reduce((n, e) => n + e.sets.filter((s) => s.done).length, 0);
  const curDone = cur ? cur.sets.filter((s) => s.done).length : 0;
  return using(fr.state, () => `<div class="card flat live-card"><div class="card-label"><span class="live-dot"></span> Training right now</div>
    <div class="live-main">${cur ? thumb(cur.exId) : ''}<div class="row-main"><div class="card-title">${esc(a.name)}</div>
      <div class="muted sm">${cur ? `${esc(exById(cur.exId).name)} · set ${Math.min(curDone + 1, cur.sets.length)} of ${cur.sets.length}` : 'Getting started'}</div></div></div>
    <div class="muted xs tnum" style="margin-top:8px">${done} ${done === 1 ? 'set' : 'sets'} done · started ${clock((Date.now() - a.start) / 1000)} ago</div></div>`);
}
function overviewHTML(fr) {
  const versus = versusHTML(fr), strength = strengthHTML(fr); // use my own data, so build before switching to theirs
  return using(fr.state, () => `${liveHTML(fr)}
    <div class="stats three" style="margin:0 0 12px">${stat(fr.sum.score, 'Points this week')}${stat(streak(), 'Day streak')}${stat(fr.state.workouts.length, 'Workouts')}</div>
    ${versus}${strength}
    ${fr.friend ? `<button class="btn ghost danger-text block" data-a="fr.remove" style="margin-top:14px">Remove friend</button>` : ''}`);
}

// ---------- training ----------
function trainingHTML(fr) {
  const st = fr.state, u = unit(), k = today();
  return using(st, () => {
    const trained = workoutDays();
    const week = weekDays(k).map((d) => {
      const cls = [d === k ? 'today' : '', trained.has(d) ? 'done' : '', d > k ? 'future' : ''].join(' ');
      return `<div class="wk ${cls}"><span>${'SMTWTFS'[parseKey(d).getDay()]}</span><i>${trained.has(d) ? icon('check', 14, 2.6) : parseKey(d).getDate()}</i></div>`;
    }).join('');
    const split = muscleSplit(k), maxSets = Math.max(1, ...Object.values(split));
    const muscles = Object.entries(split).map(([g, n]) => `<div class="sbar"><span>${g}</span><div class="track"><div class="fill${n ? '' : ' dim'}" style="width:${(n / maxSets) * 100}%"></div></div><b class="tnum">${n} ${n === 1 ? 'set' : 'sets'}</b></div>`).join('');
    const recent = st.workouts.slice(-6).reverse().map((w) => `<button class="row tap" data-a="fr.workout" data-id="${esc(w.id)}">${w.exercises[0] ? thumb(w.exercises[0].exId) : ''}<div class="row-main">
        <div class="row-title">${esc(w.name)} ${(w.prs || []).length ? `<span class="badge">${icon('trophy', 12)} ${w.prs.length}</span>` : ''}</div>
        <div class="row-sub tnum">${esc(ago(w.start))} · ${w.exercises.length} exercises · ${num(showW(workoutVolume(w), 0))} ${u}</div></div>${icon('chev', 16)}</button>`).join('');
    const freq = new Map();
    for (const w of st.workouts) for (const e of w.exercises) freq.set(e.exId, (freq.get(e.exId) || 0) + 1);
    const lifts = [...freq.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([id]) => {
      const b = bests(id);
      return `<div class="row">${thumb(id)}<div class="row-main"><div class="row-title">${esc(exById(id).name)}</div><div class="row-sub tnum">Est. 1RM ${showW(b.orm, 1)} ${u}</div></div><b class="tnum">${showW(b.weight)} ${u}</b></div>`;
    }).join('');
    const routines = st.routines.map((r, i) => `<div class="row">${r.items[0] ? thumb(r.items[0].exId) : ''}<div class="row-main"><div class="row-title">${esc(r.name)}</div>
        <div class="row-sub">${esc(r.items.slice(0, 3).map((x) => exById(x.exId).name).join(', '))}${r.items.length > 3 ? ` +${r.items.length - 3}` : ''}</div></div>
        <button class="btn soft sm" data-a="fr.copy" data-i="${i}">Copy</button></div>`).join('');
    return `<div class="card flat"><div class="card-label" style="margin-bottom:12px">This week</div><div class="week">${week}</div></div>
      <div class="card flat"><div class="card-label" style="margin-bottom:6px">Muscles trained this week</div>${muscles}</div>
      <div class="sec-head"><h3>Recent workouts</h3></div>${recent ? `<div class="list plain">${recent}</div>` : `<p class="muted sm">No workouts logged yet.</p>`}
      ${lifts ? `<div class="sec-head"><h3>Top lifts</h3></div><div class="list plain">${lifts}</div>` : ''}
      ${routines ? `<div class="sec-head"><h3>Their routines</h3><span class="muted sm">Copy to use it yourself</span></div><div class="list plain">${routines}</div>` : ''}`;
  });
}

// ---------- food ----------
function foodHTML(fr) {
  if (!fr.shareFood) return `<div class="card flat"><div class="card-title">Food diary is private</div><p class="muted sm" style="margin-top:4px">${esc(fr.name)} has chosen not to share what they eat.</p></div>`;
  const st = fr.state, k = pf.day, isToday = k === today();
  return using(st, () => {
    const t = dayTotals(k), T = st.targets, left = Math.round(T.kcal - t.kcal), log = st.foodLog[k] || [];
    const label = isToday ? 'Today' : k === addDays(today(), -1) ? 'Yesterday' : longDate(parseKey(k));
    const meals = MEALS.map((m) => {
      const items = log.filter((e) => e.meal === m);
      if (!items.length) return '';
      const kcal = items.reduce((n, e) => n + e.kcal * e.qty, 0);
      return `<div class="fmeal"><div class="fmeal-head"><b>${m}</b><span class="tnum">${num(kcal)} kcal</span></div>
        ${items.map((e) => `<div class="row"><div class="row-main"><div class="row-title">${esc(e.name)}</div>
          <div class="row-sub tnum">${num(e.qty, 2)} × ${esc(e.serving)} · P ${num(e.p * e.qty)} · C ${num(e.c * e.qty)} · F ${num(e.f * e.qty)}</div></div>
          <span class="tnum kcal">${num(e.kcal * e.qty)}</span><button class="icon-btn" data-a="pf.copyfood" data-id="${esc(e.id)}" aria-label="Add ${esc(e.name)} to my diary">${icon('plus', 18)}</button></div>`).join('')}</div>`;
    }).join('');
    const bars = Array.from({ length: 7 }, (_, i) => {
      const d = addDays(today(), i - 6), v = Math.round(dayTotals(d).kcal);
      return { label: 'SMTWTFS'[parseKey(d).getDay()], v, tip: `${longDate(parseKey(d))}: ${num(v)} kcal` };
    });
    const water = st.water[k] || 0;
    return `<div class="daynav center-nav"><button class="icon-btn" data-a="pf.day" data-d="-1" aria-label="Previous day">${icon('left', 18)}</button>
        <span class="daynav-label">${esc(label)}</span><button class="icon-btn" data-a="pf.day" data-d="1" aria-label="Next day" ${isToday ? 'disabled' : ''}>${icon('chev', 18)}</button></div>
      <div class="card flat nutri">
        <div class="nutri-ring">${ring(T.kcal ? t.kcal / T.kcal : 0, 118, 10, `<div class="ring-num tnum" style="font-size:26px">${num(t.kcal)}</div><div class="ring-cap">of ${num(T.kcal)} kcal</div>`)}<div class="muted xs tnum">${left >= 0 ? `${num(left)} kcal left` : `${num(-left)} kcal over`}</div></div>
        <div class="nutri-macros">${macroBar('Protein', 'p', t.p, T.p)}${macroBar('Carbs', 'c', t.c, T.c)}${macroBar('Fat', 'f', t.f, T.f)}</div></div>
      ${meals ? `<div class="card flat" style="padding-top:6px;padding-bottom:6px">${meals}</div><p class="muted xs center" style="margin:-4px 0 12px">Tap + to add a food to your own diary for today.</p>` : `<p class="muted sm center" style="margin:6px 0 14px">Nothing logged on this day.</p>`}
      ${water ? `<div class="card flat slim"><div class="row-main"><div class="card-label">${icon('drop', 14)} Water</div><div class="card-title tnum">${num(water / 1000, 2)} L <small>of ${num(st.settings.waterGoal / 1000, 2)} L</small></div></div></div>` : ''}
      <div class="card flat"><div class="card-label">Calories, last 7 days · target ${num(T.kcal)}</div>${barChart(bars)}</div>`;
  });
}

// ---------- body ----------
function bodyHTML(fr) {
  if (!fr.shareBody) return `<div class="card flat"><div class="card-title">Body data is private</div><p class="muted sm" style="margin-top:4px">${esc(fr.name)} has chosen not to share their weight and measurements.</p></div>`;
  const st = fr.state, u = unit();
  return using(st, () => {
    const lw = latestWeight(), first = st.weights[0];
    const delta = lw && first && st.weights.length > 1 ? Number(showW(lw, 1)) - Number(showW(first.kg, 1)) : null;
    const sites = [...new Set(st.measures.map((m) => m.site))];
    return `<div class="card flat"><div class="card-label">Body weight</div>
        <div class="big-num tnum">${lw ? `${showW(lw, 1)}<small> ${u}</small>` : '<small style="font-size:15px">No weigh-ins yet</small>'}${delta ? `<span class="delta">${delta > 0 ? '+' : '−'}${num(Math.abs(delta), 1)} ${u} since start</span>` : ''}</div>
        ${lineChart(st.weights.slice(-90).map((w) => ({ t: parseKey(w.d).getTime(), y: Number(showW(w.kg, 1)) })), { unit: u, empty: 'Not enough weigh-ins yet' })}</div>
      ${sites.length ? `<div class="card flat"><div class="card-label" style="margin-bottom:10px">Measurements</div><div class="stats three wrap">${sites.map((s) => stat(`${num([...st.measures].reverse().find((m) => m.site === s).cm, 1)}<small> cm</small>`, s)).join('')}</div></div>` : ''}`;
  });
}

// ---------- calendar ----------
function calendarHTML(fr) {
  const nums = using(fr.state, () => ({ now: streak(), best: bestStreak() }));
  return `<div class="stats three" style="margin:0 0 14px">${stat(`${nums.now}<small> days</small>`, 'Streak now')}${stat(`${nums.best}<small> days</small>`, 'Longest streak')}${stat(fr.state.workouts.length, 'Workouts')}</div>
    ${fr.shareFood ? '' : `<p class="muted sm" style="margin:-4px 0 12px">${esc(fr.name)} keeps food private, so days are coloured by training only.</p>`}
    ${monthHTML(pf.cal, { ns: 'pcal', state: fr.state, own: false })}`;
}
A['pcal.month'] = ({ d }) => shiftMonth(pf.cal, d) && setSheet(html());
A['pcal.mode'] = ({ m }) => {
  pf.cal.mode = m;
  setSheet(html());
};
A['pcal.day'] = ({ k }) => {
  pf.cal.sel = k;
  setSheet(html());
};
A['pcal.food'] = ({ k }) => {
  pf.tab = 'food';
  pf.day = k;
  setSheet(html());
};

// ---------- sheet ----------
function html() {
  const fr = person(pf.id);
  if (!fr) return `<h2 class="sh-title">Not found</h2>`;
  const head = `<div class="pf-head">${avatarOf(fr, 'lg')}<div class="row-main"><h2 class="sh-title">${esc(fr.name)}</h2><div class="muted sm">@${esc(fr.username)} · ${statusLine(fr)}</div></div></div>`;
  if (!fr.visible) {
    return `${head}<div class="card flat" style="margin-top:14px"><div class="card-title">Not friends yet</div><p class="muted sm" style="margin-top:4px">You can see ${esc(fr.name)}'s activity once you are friends.</p></div>
      ${fr.fid ? '' : `<button class="btn primary block" data-a="fr.send" data-id="${fr.id}">Send friend request</button>`}`;
  }
  const actions = `<div class="btn-row pf-actions">${fr.friend ? `<button class="btn soft sm grow" data-a="fr.nudge" data-id="${fr.id}">${icon('bolt', 16)} Nudge</button>` : `<button class="btn soft sm grow" data-a="fr.send" data-id="${fr.id}" ${fr.fid ? 'disabled' : ''}>${icon('plus', 16)} ${fr.fid ? 'Requested' : 'Add friend'}</button>`}
      ${fr.friend ? `<button class="btn primary sm grow" data-a="ch.new" data-friend="${fr.id}">${icon('flag', 16)} Challenge</button>` : ''}</div>`;
  const tabs = [['overview', 'Overview'], ['training', 'Training'], ['food', 'Food'], ['body', 'Body'], ['calendar', 'Calendar']];
  const body = { overview: overviewHTML, training: trainingHTML, food: foodHTML, body: bodyHTML, calendar: calendarHTML }[pf.tab](fr);
  return `${head}${actions}<div class="seg wide pf-tabs">${tabs.map(([t, l]) => `<button class="${pf.tab === t ? 'on' : ''}" data-a="pf.tab" data-t="${t}">${l}</button>`).join('')}</div>${body}`;
}
export function openProfile(id, tab = 'overview', day = today()) {
  Object.assign(pf, { id, tab, day, cal: newCal() });
  sheet(html(), { tall: true });
}
A['fr.open'] = ({ id, tab, day }) => openProfile(id, tab || 'overview', day || today());
A['pf.tab'] = ({ t }) => {
  pf.tab = t;
  setSheet(html());
};
A['pf.day'] = ({ d }) => {
  const next = addDays(pf.day, Number(d));
  if (next > today()) return;
  pf.day = next;
  setSheet(html());
};
A['pf.copyfood'] = ({ id }) => {
  const fr = person(pf.id), e = fr && (fr.state.foodLog[pf.day] || []).find((x) => x.id === id);
  if (!e) return;
  (S.foodLog[today()] ||= []).push({ ...e, id: uid() });
  save();
  toast(`${e.name} added to your ${e.meal.toLowerCase()} today`);
};
A['fr.workout'] = ({ id }) => {
  const fr = person(pf.id), w = fr && fr.state.workouts.find((x) => x.id === id);
  if (w) sheet(using(fr.state, () => workoutDetail(w)), { tall: true });
};
A['fr.copy'] = ({ i }) => {
  const fr = person(pf.id), r = fr.state.routines[i];
  // bring along any custom exercises the routine uses
  for (const it of r.items) {
    const custom = fr.state.customExercises.find((e) => e.id === it.exId);
    if (custom && !S.customExercises.some((e) => e.id === custom.id)) S.customExercises.push({ ...custom });
  }
  S.routines.push({ id: uid(), name: r.name, items: JSON.parse(JSON.stringify(r.items)) });
  save();
  toast(`${r.name} copied to your routines`);
};
A['fr.remove'] = () => {
  const fr = person(pf.id);
  confirmSheet({
    title: `Remove ${fr.name}?`, text: 'You will stop seeing each other\'s activity. You can add each other again later.', yes: 'Remove friend', danger: true,
    onYes: async () => {
      closeAllSheets();
      await act(() => cloud.sb.from('friendships').delete().eq('id', fr.fid), 'Friend removed');
    },
  });
};
// keep an open profile fresh when new data arrives
export function refreshProfile() {
  const top = document.querySelector('#sheets .sheet-wrap:last-child .pf-head');
  if (top && pf.id && person(pf.id)) setSheet(html());
}
