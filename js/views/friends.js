// Friends tab: requests, friend list, and a friend's profile (their training, food and progress).
import { S, save, uid, blank, showW, unit, today, dkey, parseKey } from '../store.js';
import { A, bus, esc, icon, sheet, sheetEl, closeSheet, closeAllSheets, confirmSheet, toast, num, ago, lineChart, emptyState } from '../ui.js';
import { using, weekStats, weeklyScore, streak, dayTotals, workoutDays, weekDays, latestWeight, bests, exById, workoutVolume } from '../calc.js';
import { cloud } from '../cloud.js';
import { workoutDetail } from './train.js';
import { thumb } from '../pics.js';

const F = { loaded: false, loading: false, error: false, at: 0, friends: [], incoming: [], outgoing: [] };
export const pendingCount = () => F.incoming.length;
export const friendCount = () => F.friends.length;
export const friendsList = () => F.friends;
// likes and comments on workouts, keyed by "ownerId:workoutId"; names of everyone who appears in them
export const social = { likes: new Map(), comments: new Map(), names: new Map() };
export function resetFriends() {
  Object.assign(F, { loaded: false, loading: false, error: false, at: 0, friends: [], incoming: [], outgoing: [] });
  social.likes.clear();
  social.comments.clear();
  social.names.clear();
}

async function loadSocial(sb, me) {
  const owners = [me, ...F.friends.map((f) => f.id)];
  const [lk, cm] = await Promise.all([
    sb.from('likes').select('owner,workout_id,user_id').in('owner', owners),
    sb.from('comments').select('id,owner,workout_id,user_id,body,created_at').in('owner', owners).order('created_at'),
  ]);
  if (lk.error || cm.error) return;
  const likes = new Map(), comments = new Map();
  for (const r of lk.data) {
    const k = `${r.owner}:${r.workout_id}`;
    likes.set(k, [...(likes.get(k) || []), r.user_id]);
  }
  for (const r of cm.data) {
    const k = `${r.owner}:${r.workout_id}`;
    comments.set(k, [...(comments.get(k) || []), r]);
  }
  social.likes = likes;
  social.comments = comments;
  for (const f of F.friends) social.names.set(f.id, { name: f.name, username: f.username });
  // friends of friends can react on a shared friend's workout; fetch their names too
  const unknown = [...new Set([...lk.data, ...cm.data].map((r) => r.user_id))].filter((id) => id !== me && !social.names.has(id));
  if (unknown.length) {
    const pr = await sb.from('profiles').select('id,username,display_name').in('id', unknown);
    for (const x of pr.data || []) social.names.set(x.id, { name: x.display_name || x.username, username: x.username });
  }
}

// ---------- loading ----------
export async function loadFriends(force = false) {
  if (!cloud.user || F.loading) return;
  if (!force && Date.now() - F.at < 30000) return;
  F.loading = true;
  try {
    const sb = cloud.sb, me = cloud.user.id;
    const { data: fs, error } = await sb.from('friendships').select('id,requester,addressee,status');
    if (error) throw error;
    const other = (f) => (f.requester === me ? f.addressee : f.requester);
    const ids = [...new Set(fs.map(other))];
    let profs = [], rows = [];
    if (ids.length) {
      const p = await sb.from('profiles').select('id,username,display_name,share_food,share_body').in('id', ids);
      if (p.error) throw p.error;
      profs = p.data;
      const accepted = fs.filter((f) => f.status === 'accepted').map(other);
      if (accepted.length) {
        const d = await sb.from('user_data').select('user_id,section,data').in('user_id', accepted);
        if (d.error) throw d.error;
        rows = d.data;
      }
    }
    const person = (f) => {
      const p = profs.find((x) => x.id === other(f)) || { id: other(f), username: 'unknown', display_name: '' };
      return { fid: f.id, id: p.id, username: p.username, name: p.display_name || p.username, shareFood: !!p.share_food, shareBody: !!p.share_body };
    };
    F.friends = fs.filter((f) => f.status === 'accepted').map((f) => {
      const fr = person(f), st = blank();
      for (const r of rows) if (r.user_id === fr.id && r.data) Object.assign(st, r.data);
      fr.state = st;
      fr.sum = using(st, () => weekStats());
      return fr;
    }).sort((a, b) => b.sum.score - a.sum.score);
    F.incoming = fs.filter((f) => f.status === 'pending' && f.addressee === me).map(person);
    F.outgoing = fs.filter((f) => f.status === 'pending' && f.requester === me).map(person);
    F.loaded = true;
    F.error = false;
    F.at = Date.now();
    try { await loadSocial(sb, me); } catch {}
  } catch {
    F.error = true;
  }
  F.loading = false;
  bus.friendsChanged && bus.friendsChanged();
}
A['fr.reload'] = () => loadFriends(true);

// ---------- add a friend ----------
let searchT = null, results = [], query = '';
function resultsHTML() {
  if (query.length < 2) return `<p class="muted sm pad">Type at least 2 characters of their username.</p>`;
  if (!results.length) return `<p class="muted sm pad">No one found with that username.</p>`;
  return results.map((p) => {
    const isFriend = F.friends.some((f) => f.id === p.id), sent = F.outgoing.some((f) => f.id === p.id), got = F.incoming.find((f) => f.id === p.id);
    const right = isFriend ? `<span class="muted sm">Friends</span>` : sent ? `<span class="muted sm">Requested</span>`
      : got ? `<button class="btn primary sm" data-a="fr.accept" data-fid="${got.fid}">Accept</button>`
      : `<button class="btn primary sm" data-a="fr.send" data-id="${p.id}">Add</button>`;
    return `<div class="row"><span class="avatar sm">${esc((p.display_name || p.username).charAt(0).toUpperCase())}</span>
      <div class="row-main"><div class="row-title">${esc(p.display_name || p.username)}</div><div class="row-sub">@${esc(p.username)}</div></div>${right}</div>`;
  }).join('');
}
const drawResults = () => {
  const el = sheetEl(), box = el && el.querySelector('#fr-results');
  if (box) box.innerHTML = resultsHTML();
};
A['fr.add'] = () => {
  if (!cloud.profile) return A['un.open']();
  query = '';
  results = [];
  sheet(`<h2 class="sh-title">Add a friend</h2><p class="muted sm" style="margin-top:4px">Your username is <b class="tx">@${esc(cloud.profile.username)}</b>. Share it so friends can find you.</p>
    <div class="search">${icon('search', 18)}<input class="input" data-in="fr.q" placeholder="Search by username" autocapitalize="off" autocomplete="off" spellcheck="false"></div>
    <div class="list plain" id="fr-results" style="margin-top:8px">${resultsHTML()}</div>`, { tall: true });
};
A['fr.q'] = (_, el) => {
  query = el.value.trim().toLowerCase().replace(/^@/, '').replace(/[^a-z0-9_]/g, '');
  clearTimeout(searchT);
  if (query.length < 2) {
    results = [];
    return drawResults();
  }
  searchT = setTimeout(async () => {
    const q = query;
    try {
      const { data, error } = await cloud.sb.from('profiles').select('id,username,display_name').ilike('username', q.replace(/_/g, '\\_') + '%').neq('id', cloud.user.id).order('username').limit(8);
      if (error || q !== query) return;
      results = data;
      drawResults();
    } catch {}
  }, 280);
};
async function act(run, okMsg) {
  try {
    const { error } = await run();
    if (error) throw error;
    okMsg && toast(okMsg);
  } catch (e) {
    toast(e && e.code === '23505' ? 'You two already have a request' : 'Could not do that. Check your connection.');
  }
  await loadFriends(true);
  drawResults();
}
A['fr.send'] = ({ id }) => act(() => cloud.sb.from('friendships').insert({ requester: cloud.user.id, addressee: id }), 'Request sent');
A['fr.accept'] = ({ fid }) => act(() => cloud.sb.from('friendships').update({ status: 'accepted' }).eq('id', fid), 'You are now friends');
A['fr.decline'] = ({ fid }) => act(() => cloud.sb.from('friendships').delete().eq('id', fid));

// ---------- friend profile ----------
let open = null;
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
function profileHTML(fr) {
  const st = fr.state, u = unit(), k = today();
  const versus = versusHTML(fr); // uses my own data, so build it before switching to the friend's
  return using(st, () => {
    const score = weeklyScore(), trained = workoutDays();
    const stat = (v, label) => `<div class="stat"><div class="stat-val tnum">${v}</div><div class="stat-label">${label}</div></div>`;
    const week = weekDays(k).map((d) => {
      const cls = [d === k ? 'today' : '', trained.has(d) ? 'done' : (st.foodLog[d] || []).length ? 'logged' : '', d > k ? 'future' : ''].join(' ');
      return `<div class="wk ${cls}"><span>${'SMTWTFS'[parseKey(d).getDay()]}</span><i>${trained.has(d) ? icon('check', 14, 2.6) : parseKey(d).getDate()}</i></div>`;
    }).join('');

    let food;
    if (!fr.shareFood) food = `<p class="muted sm">${esc(fr.name)} keeps their food diary private.</p>`;
    else {
      const t = dayTotals(k), T = st.targets;
      food = `<div class="card-head" style="margin-bottom:8px"><div class="big-num tnum">${num(t.kcal)}<small> / ${num(T.kcal)} kcal</small></div></div>
        <div class="track"><div class="fill" style="width:${Math.min(100, T.kcal ? (t.kcal / T.kcal) * 100 : 0)}%"></div></div>
        <div class="muted sm tnum" style="margin-top:10px">Protein ${num(t.p)} / ${T.p} g · Carbs ${num(t.c)} / ${T.c} g · Fat ${num(t.f)} / ${T.f} g</div>`;
    }
    let body;
    if (!fr.shareBody) body = `<p class="muted sm">${esc(fr.name)} keeps their body weight private.</p>`;
    else {
      const lw = latestWeight();
      body = `<div class="big-num tnum">${lw ? showW(lw, 1) : '—'}<small> ${u}</small></div>
        ${lineChart(st.weights.slice(-60).map((w) => ({ t: parseKey(w.d).getTime(), y: Number(showW(w.kg, 1)) })), { unit: u, empty: 'Not enough weigh-ins yet' })}`;
    }
    const recent = st.workouts.slice(-5).reverse().map((w) => `<button class="row tap" data-a="fr.workout" data-id="${esc(w.id)}"><div class="row-main">
        <div class="row-title">${esc(w.name)} ${(w.prs || []).length ? `<span class="badge">${icon('trophy', 12)} ${w.prs.length}</span>` : ''}</div>
        <div class="row-sub tnum">${esc(ago(w.start))} · ${num(showW(workoutVolume(w), 0))} ${u}</div></div>${icon('chev', 16)}</button>`).join('');
    const freq = new Map();
    for (const w of st.workouts) for (const e of w.exercises) freq.set(e.exId, (freq.get(e.exId) || 0) + 1);
    const lifts = [...freq.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([id]) => {
      const b = bests(id);
      return `<div class="row">${thumb(id)}<div class="row-main"><div class="row-title">${esc(exById(id).name)}</div><div class="row-sub tnum">Est. 1RM ${showW(b.orm, 1)} ${u}</div></div><b class="tnum">${showW(b.weight)} ${u}</b></div>`;
    }).join('');
    const routines = st.routines.map((r, i) => `<div class="row"><div class="row-main"><div class="row-title">${esc(r.name)}</div>
        <div class="row-sub">${esc(r.items.slice(0, 3).map((x) => exById(x.exId).name).join(', '))}${r.items.length > 3 ? ` +${r.items.length - 3}` : ''}</div></div>
        <button class="btn soft sm" data-a="fr.copy" data-i="${i}">Copy</button></div>`).join('');

    return `<div class="sh-eyebrow" style="text-transform:none;letter-spacing:0;font-size:13px">@${esc(fr.username)}</div><h2 class="sh-title">${esc(fr.name)}</h2>
      ${st.active ? `<div class="pill-row" style="margin-top:10px"><span class="pill live"><span class="live-dot"></span> Training now · ${esc(st.active.name)}</span></div>` : ''}
      <div class="stats three" style="margin:16px 0">${stat(score.total, 'Points this week')}${stat(streak(), 'Day streak')}${stat(st.workouts.length, 'Workouts')}</div>
      ${versus}
      <div class="card flat"><div class="card-label" style="margin-bottom:12px">This week</div><div class="week">${week}</div></div>
      <div class="card flat"><div class="card-label" style="margin-bottom:8px">Food today</div>${food}</div>
      <div class="card flat"><div class="card-label">Body weight</div>${body}</div>
      <div class="sec-head"><h3>Recent workouts</h3></div>${recent ? `<div class="list plain">${recent}</div>` : `<p class="muted sm">No workouts logged yet.</p>`}
      ${lifts ? `<div class="sec-head"><h3>Top lifts</h3></div><div class="list plain">${lifts}</div>` : ''}
      ${routines ? `<div class="sec-head"><h3>Routines</h3></div><div class="list plain">${routines}</div>` : ''}
      <button class="btn ghost danger-text block" data-a="fr.remove" style="margin-top:22px">Remove friend</button>`;
  });
}
A['fr.open'] = ({ id }) => {
  open = F.friends.find((f) => f.id === id);
  if (open) sheet(profileHTML(open), { tall: true });
};
A['fr.workout'] = ({ id }) => {
  const w = open && open.state.workouts.find((x) => x.id === id);
  if (w) sheet(using(open.state, () => workoutDetail(w)), { tall: true });
};
A['fr.copy'] = ({ i }) => {
  const r = open.state.routines[i];
  // bring along any custom exercises the routine uses
  for (const it of r.items) {
    const custom = open.state.customExercises.find((e) => e.id === it.exId);
    if (custom && !S.customExercises.some((e) => e.id === custom.id)) S.customExercises.push({ ...custom });
  }
  S.routines.push({ id: uid(), name: r.name, items: JSON.parse(JSON.stringify(r.items)) });
  save();
  toast(`${r.name} copied to your routines`);
};
A['fr.remove'] = () =>
  confirmSheet({
    title: `Remove ${open.name}?`, text: 'You will stop seeing each other\'s activity. You can add each other again later.', yes: 'Remove friend', danger: true,
    onYes: async () => {
      const fid = open.fid;
      closeAllSheets();
      await act(() => cloud.sb.from('friendships').delete().eq('id', fid), 'Friend removed');
    },
  });

// ---------- view ----------
export function view() {
  const mine = weeklyScore();
  const scoreCard = `<section class="card"><div class="card-head" style="margin-bottom:0"><div><div class="card-label">Your score this week</div><div class="big-num tnum">${mine.total}<small> pts</small></div></div>
      <button class="btn soft sm" data-a="score.info">How it works</button></div></section>`;

  if (!cloud.user) {
    return `<header class="top"><h1>Friends</h1></header>${scoreCard}
      <section class="card notice"><div class="notice-ic">${icon('users', 22)}</div><div class="card-title">Train with friends</div>
        <p class="muted sm">Create a free account to add friends, see each other's workouts, food and progress, and compete on the weekly score.</p>
        <div class="btn-row"><button class="btn primary sm grow" data-a="au.open" data-m="up">Create account</button><button class="btn soft sm grow" data-a="au.open" data-m="in">Sign in</button></div></section>`;
  }
  loadFriends();

  const avatar = (p) => `<span class="avatar sm">${esc(p.name.charAt(0).toUpperCase())}</span>`;
  const incoming = F.incoming.map((p) => `<div class="row">${avatar(p)}<div class="row-main"><div class="row-title">${esc(p.name)}</div><div class="row-sub">@${esc(p.username)} wants to be friends</div></div>
      <button class="btn primary sm" data-a="fr.accept" data-fid="${p.fid}">Accept</button><button class="icon-btn subtle" data-a="fr.decline" data-fid="${p.fid}" aria-label="Decline">${icon('x', 18)}</button></div>`).join('');
  const outgoing = F.outgoing.map((p) => `<div class="row">${avatar(p)}<div class="row-main"><div class="row-title">${esc(p.name)}</div><div class="row-sub">@${esc(p.username)} · request sent</div></div>
      <button class="btn ghost sm" data-a="fr.decline" data-fid="${p.fid}">Cancel</button></div>`).join('');
  const k = today(), mine2 = weekStats();
  const meRow = { me: true, id: 'me', name: 'You', sum: mine2 };
  const board = [...F.friends, meRow].sort((a, b) => b.sum.score - a.sum.score || Number(b.me || 0) - Number(a.me || 0));
  let rank = 0, prev = null;
  const friends = F.friends.length ? board.map((f, i) => {
    const s = f.sum;
    if (s.score !== prev) rank = i + 1;
    prev = s.score;
    const line = s.live ? `<span class="accent-text">Training now</span>` : s.last ? `${dkey(new Date(s.last)) === k ? 'Trained today' : 'Last trained ' + esc(ago(s.last)).toLowerCase()}` : 'No workouts yet';
    const inner = `<span class="rank tnum${rank === 1 && s.score > 0 ? ' top' : ''}">${rank}</span>${f.me ? `<span class="avatar sm">${esc((S.profile.name || 'Y').charAt(0).toUpperCase())}</span>` : avatar(f)}
      <div class="row-main"><div class="row-title">${esc(f.name)}</div><div class="row-sub">${line}${s.streak ? ` · ${s.streak} day streak` : ''}</div></div><span class="pts tnum"><b>${s.score}</b> pts</span>`;
    return f.me ? `<div class="row me-row">${inner}<span style="width:16px"></span></div>` : `<button class="row tap" data-a="fr.open" data-id="${f.id}">${inner}${icon('chev', 16)}</button>`;
  }).join('') : '';

  let body;
  if (!F.loaded) body = F.error ? `<p class="muted sm pad">Could not load friends. <button class="link" data-a="fr.reload">Try again</button></p>` : `<div class="loading"><i></i><i></i><i></i></div>`;
  else {
    body = `${incoming ? `<div class="sec-head"><h2>Requests</h2></div><div class="list">${incoming}</div>` : ''}
      <div class="sec-head"><h2>${F.friends.length ? 'This week\'s leaderboard' : 'Friends'}</h2>${F.friends.length ? `<button class="link" data-a="score.info">How scoring works</button>` : ''}</div>
      ${friends ? `<div class="list">${friends}</div>` : emptyState('users', 'No friends yet', cloud.profile ? `Share your username @${cloud.profile.username}, or search for a friend's.` : 'Pick a username so friends can find you.', `<button class="btn soft" data-a="fr.add">Add a friend</button>`)}
      ${outgoing ? `<div class="sec-head"><h2>Sent</h2></div><div class="list">${outgoing}</div>` : ''}`;
  }
  return `<header class="top"><h1>Friends</h1><button class="btn soft sm" data-a="fr.add">${icon('plus', 16)} Add friend</button></header>${F.loaded && F.friends.length ? '' : scoreCard}${body}
    ${F.loaded && F.friends.length ? `<p class="muted xs center" style="margin-top:14px">Resets every Monday. Tap a friend to compare.</p>` : ''}`;
}
