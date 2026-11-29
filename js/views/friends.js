// Friend Verse data (friends, groups, challenges, notifications) and the Friends tab.
import { S, blank, today, dkey } from '../store.js';
import { A, bus, esc, icon, sheet, setSheet, sheetEl, closeSheet, closeAllSheets, confirmSheet, toast, emptyState, ago } from '../ui.js';
import { using, weekStats } from '../calc.js';
import { cloud } from '../cloud.js';

// ---------- shared state ----------
export const V = { loaded: false, loading: false, error: false, at: 0, people: new Map(), friends: [], incoming: [], outgoing: [], groups: [], challenges: [], notes: [] };
// likes and comments on workouts, keyed by "ownerId:workoutId"; names of everyone who appears in them
export const social = { likes: new Map(), comments: new Map(), names: new Map() };

export const myId = () => (cloud.user ? cloud.user.id : 'me');
export const pendingCount = () => V.incoming.length;
export const friendCount = () => V.friends.length;
export const friendsList = () => V.friends;
export const unread = () => V.notes.filter((n) => !n.read_at).length;
export function meRow() {
  return { me: true, id: myId(), name: 'You', username: cloud.profile ? cloud.profile.username : '', state: S, shareFood: true, shareBody: true, friend: false, visible: true, sum: weekStats() };
}
export const person = (id) => (id === myId() ? meRow() : V.people.get(id));
export const nameOf = (id) => (id === myId() ? 'You' : (V.people.get(id) || social.names.get(id) || { name: 'Someone' }).name);

let channel = null;
export function resetFriends() {
  Object.assign(V, { loaded: false, loading: false, error: false, at: 0, friends: [], incoming: [], outgoing: [], groups: [], challenges: [], notes: [] });
  V.people.clear();
  social.likes.clear();
  social.comments.clear();
  social.names.clear();
  if (channel && cloud.sb) cloud.sb.removeChannel(channel);
  channel = null;
}

// ---------- loading ----------
async function loadSocial(sb, me) {
  const owners = [me, ...V.friends.map((f) => f.id)];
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
  for (const p of V.people.values()) social.names.set(p.id, { name: p.name, username: p.username });
  const unknown = [...new Set([...lk.data, ...cm.data].map((r) => r.user_id))].filter((id) => id !== me && !social.names.has(id));
  if (unknown.length) {
    const pr = await sb.from('profiles').select('id,username,display_name').in('id', unknown);
    for (const x of pr.data || []) social.names.set(x.id, { name: x.display_name || x.username, username: x.username });
  }
}

export async function loadFriends(force = false) {
  if (!cloud.user || V.loading) return;
  if (!force && Date.now() - V.at < 30000) return;
  V.loading = true;
  try {
    const sb = cloud.sb, me = cloud.user.id;
    const [fs, gs, gm, cs, cm, nt] = await Promise.all([
      sb.from('friendships').select('id,requester,addressee,status'),
      sb.from('groups').select('id,name,owner'),
      sb.from('group_members').select('group_id,user_id'),
      sb.from('challenges').select('id,creator,title,metric,start_date,end_date'),
      sb.from('challenge_members').select('challenge_id,user_id,joined'),
      sb.from('notifications').select('id,actor,kind,ref,body,created_at,read_at').order('created_at', { ascending: false }).limit(40),
    ]);
    if (fs.error) throw fs.error;
    const rows = (r) => (r.error ? [] : r.data);
    const other = (f) => (f.requester === me ? f.addressee : f.requester);
    const accepted = new Set(fs.data.filter((f) => f.status === 'accepted').map(other));
    const groups = rows(gs).map((g) => ({ ...g, members: rows(gm).filter((m) => m.group_id === g.id).map((m) => m.user_id) }));
    const challenges = rows(cs).map((c) => ({ ...c, members: rows(cm).filter((m) => m.challenge_id === c.id).map((m) => ({ id: m.user_id, joined: m.joined })) }));
    // people whose activity I may see: friends, group mates, and rivals in challenges we have both joined
    const circle = new Set(accepted);
    for (const g of groups) for (const id of g.members) circle.add(id);
    for (const c of challenges) if (c.members.some((m) => m.id === me && m.joined)) for (const m of c.members) if (m.joined) circle.add(m.id);
    circle.delete(me);
    const ids = new Set([...fs.data.map(other), ...circle, ...challenges.flatMap((c) => c.members.map((m) => m.id)), ...rows(nt).map((n) => n.actor).filter(Boolean)]);
    ids.delete(me);
    let profs = [], data = [];
    if (ids.size) {
      const [p, d] = await Promise.all([
        sb.from('profiles').select('id,username,display_name,share_food,share_body').in('id', [...ids]),
        circle.size ? sb.from('user_data').select('user_id,section,data').in('user_id', [...circle]) : { data: [] },
      ]);
      if (p.error) throw p.error;
      profs = p.data;
      data = d.error ? [] : d.data;
    }
    const people = new Map();
    for (const id of ids) {
      const p = profs.find((x) => x.id === id) || { username: 'unknown', display_name: '' };
      const f = fs.data.find((x) => other(x) === id);
      const st = blank();
      for (const r of data) if (r.user_id === id && r.data) Object.assign(st, r.data);
      people.set(id, {
        id, username: p.username, name: p.display_name || p.username, shareFood: !!p.share_food, shareBody: !!p.share_body,
        friend: accepted.has(id), fid: f ? f.id : null, visible: circle.has(id), state: st, sum: using(st, () => weekStats()),
      });
    }
    V.people = people;
    V.friends = [...accepted].map((id) => people.get(id)).filter(Boolean).sort((a, b) => b.sum.score - a.sum.score);
    V.incoming = fs.data.filter((f) => f.status === 'pending' && f.addressee === me).map((f) => people.get(other(f))).filter(Boolean);
    V.outgoing = fs.data.filter((f) => f.status === 'pending' && f.requester === me).map((f) => people.get(other(f))).filter(Boolean);
    V.groups = groups;
    V.challenges = challenges;
    V.notes = rows(nt);
    V.loaded = true;
    V.error = false;
    V.at = Date.now();
    try { await loadSocial(sb, me); } catch {}
    listen();
  } catch {
    V.error = true;
  }
  V.loading = false;
  bus.friendsChanged && bus.friendsChanged();
}
A['fr.reload'] = () => loadFriends(true);

// ---------- notifications ----------
const NOTE = {
  request: (n, who) => [`${who} wants to be friends`, 'users', 'v-people'],
  accepted: (n, who) => [`${who} accepted your friend request`, 'users', 'v-people'],
  like: (n, who) => [`${who} liked your workout`, 'heart', 'v-feed'],
  comment: (n, who) => [`${who} commented: “${n.body || ''}”`, 'chat', 'v-feed'],
  nudge: (n, who) => [`${who} nudged you. Time to train!`, 'bolt', 'train'],
  group: (n, who) => [`${who} added you to the group “${n.body || ''}”`, 'users', 'v-people'],
  challenge: (n, who) => [`${who} invited you to “${n.body || ''}”`, 'flag', 'v-chal'],
  joined: (n, who) => [`${who} joined “${n.body || ''}”`, 'flag', 'v-chal'],
};
const noteParts = (n) => (NOTE[n.kind] || ((x, who) => [`${who} did something`, 'bell', 'v-feed']))(n, nameOf(n.actor));

function listen() {
  if (channel || !cloud.user) return;
  const id = cloud.user.id;
  try {
    channel = cloud.sb.channel('notes-' + id)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${id}` }, async (payload) => {
        await loadFriends(true);
        toast(noteParts(payload.new)[0]);
        navigator.vibrate && navigator.vibrate([30, 40, 30]);
      })
      .subscribe();
  } catch {}
}

export function sinceShort(ts) {
  const min = Math.floor((Date.now() - ts) / 60000);
  if (min < 1) return 'Just now';
  if (min < 60) return `${min} min ago`;
  if (min < 60 * 24) return `${Math.floor(min / 60)} h ago`;
  return ago(ts);
}
A['nt.open'] = async () => {
  const list = V.notes.map((n) => {
    const [text, ic] = noteParts(n);
    return `<button class="row tap${n.read_at ? '' : ' unread'}" data-a="nt.go" data-id="${n.id}"><span class="note-ic">${icon(ic, 18)}</span>
      <div class="row-main"><div class="row-title wrap">${esc(text)}</div><div class="row-sub">${esc(sinceShort(new Date(n.created_at).getTime()))}</div></div></button>`;
  }).join('');
  sheet(`<h2 class="sh-title">Notifications</h2>
    ${list ? `<div class="list plain" style="margin-top:8px">${list}</div><button class="btn ghost block" data-a="nt.clear" style="margin-top:10px">Clear all</button>`
      : `<p class="muted" style="margin:10px 0 6px">Nothing yet. Friend requests, likes, comments, nudges and challenge invites show up here.</p>`}`, { tall: V.notes.length > 4 });
  const unreadIds = V.notes.filter((n) => !n.read_at).map((n) => n.id);
  if (!unreadIds.length) return;
  const now = new Date().toISOString();
  V.notes.forEach((n) => (n.read_at = n.read_at || now));
  bus.friendsChanged && bus.friendsChanged();
  try { await cloud.sb.from('notifications').update({ read_at: now }).in('id', unreadIds); } catch {}
};
A['nt.go'] = ({ id }) => {
  const n = V.notes.find((x) => x.id === id);
  closeAllSheets();
  if (n) bus.go(noteParts(n)[2]);
};
A['nt.clear'] = async () => {
  V.notes = [];
  closeSheet();
  bus.friendsChanged && bus.friendsChanged();
  try { await cloud.sb.from('notifications').delete().eq('user_id', cloud.user.id); } catch {}
};

// ---------- shared pieces for every Friend Verse screen ----------
export function avatarOf(p, cls = 'sm') {
  const s = p.sum || {}, k = today();
  const state = s.live ? 'live' : s.last && dkey(new Date(s.last)) === k ? 'trained' : '';
  const letter = p.me ? S.profile.name || 'Y' : p.name;
  return `<span class="avatar ${cls} ${state}">${esc((letter || '?').charAt(0).toUpperCase())}</span>`;
}
export function statusLine(p) {
  const s = p.sum || {}, k = today();
  if (!p.visible && !p.me) return 'Activity not shared with you';
  if (s.live) return `<span class="accent-text">Training now</span>${p.state.active ? ' · ' + esc(p.state.active.name) : ''}`;
  if (!s.last) return 'No workouts yet';
  return dkey(new Date(s.last)) === k ? 'Trained today' : 'Last trained ' + esc(ago(s.last)).toLowerCase();
}
export function verseTop(title, extra = '') {
  const n = unread();
  return `<header class="top vtop"><div><div class="eyebrow v-eyebrow">${icon('planet', 13)} Friend Verse</div><h1>${title}</h1></div>
    <div class="vtop-actions">${extra}${cloud.user ? `<button class="icon-btn bell" data-a="nt.open" aria-label="Notifications${n ? `, ${n} new` : ''}">${icon('bell', 20)}${n ? `<i>${n > 9 ? '9+' : n}</i>` : ''}</button>` : ''}</div></header>`;
}
/** What Friend Verse shows when it cannot show friends yet. Returns null when everything is ready. */
export function gate() {
  if (!cloud.user) {
    return `<section class="card notice"><div class="notice-ic">${icon('planet', 22)}</div><div class="card-title">Step into the Friend Verse</div>
      <p class="muted sm">See what your friends eat and train, like and comment on their workouts, climb the weekly ranking and run challenges together. It needs a free account.</p>
      <div class="btn-row"><button class="btn primary sm grow" data-a="au.open" data-m="up">Create account</button><button class="btn soft sm grow" data-a="au.open" data-m="in">Sign in</button></div></section>`;
  }
  loadFriends();
  if (!V.loaded) return V.error ? `<p class="muted sm pad">Could not load. <button class="link" data-a="fr.reload">Try again</button></p>` : `<div class="loading"><i></i><i></i><i></i></div>`;
  return null;
}
export const addFriendBtn = () => `<button class="btn soft sm" data-a="fr.add">${icon('plus', 16)} Add</button>`;

// ---------- add a friend ----------
let searchT = null, results = [], query = '';
function resultsHTML() {
  if (query.length < 2) return `<p class="muted sm pad">Type at least 2 characters of their username.</p>`;
  if (!results.length) return `<p class="muted sm pad">No one found with that username.</p>`;
  return results.map((p) => {
    const known = V.people.get(p.id);
    const sent = V.outgoing.some((f) => f.id === p.id), got = V.incoming.find((f) => f.id === p.id);
    const right = known && known.friend ? `<span class="muted sm">Friends</span>` : sent ? `<span class="muted sm">Requested</span>`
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
  if (!cloud.user) return A['au.open']({ m: 'up' });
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
/** Run a change, tell the user, and reload. */
export async function act(run, okMsg) {
  let ok = true;
  try {
    const { error } = await run();
    if (error) throw error;
    okMsg && toast(okMsg);
  } catch (e) {
    ok = false;
    toast(e && e.code === '23505' ? 'That already exists' : 'Could not do that. Check your connection.');
  }
  await loadFriends(true);
  drawResults();
  return ok;
}
A['fr.send'] = ({ id }) => act(() => cloud.sb.from('friendships').insert({ requester: cloud.user.id, addressee: id }), 'Request sent');
A['fr.accept'] = ({ fid }) => act(() => cloud.sb.from('friendships').update({ status: 'accepted' }).eq('id', fid), 'You are now friends');
A['fr.decline'] = ({ fid }) => act(() => cloud.sb.from('friendships').delete().eq('id', fid));

A['fr.nudge'] = async ({ id }) => {
  const p = V.people.get(id);
  try {
    const { data, error } = await cloud.sb.rpc('nudge', { target: id });
    if (error) throw error;
    navigator.vibrate && navigator.vibrate(15);
    toast(data === 'sent' ? `Nudge sent to ${p ? p.name : 'your friend'}` : data === 'too_soon' ? `You already nudged ${p ? p.name : 'them'}. Try again later.` : 'You can only nudge friends');
  } catch {
    toast('Could not send. Check your connection.');
  }
};

// ---------- picking friends (shared by groups and challenges) ----------
export function pickFriends(picked) {
  if (!V.friends.length) return `<p class="muted sm" style="padding:6px 2px">Add friends first, then you can pick them here.</p>`;
  return `<div class="opts">${V.friends.map((f) => `<button class="opt${picked.has(f.id) ? ' on' : ''}" data-a="pick.toggle" data-id="${f.id}" aria-pressed="${picked.has(f.id)}">${avatarOf(f)}<span class="opt-main"><b>${esc(f.name)}</b><span>@${esc(f.username)}</span></span><i class="opt-mark">${icon('check', 14, 2.6)}</i></button>`).join('')}</div>`;
}
let pickTarget = null; // { picked: Set, redraw: fn }
export const setPickTarget = (t) => (pickTarget = t);
A['pick.toggle'] = ({ id }) => {
  if (!pickTarget) return;
  pickTarget.picked.has(id) ? pickTarget.picked.delete(id) : pickTarget.picked.add(id);
  pickTarget.redraw();
};

// ---------- groups ----------
const gd = { name: '', picked: new Set() };
function groupFormHTML() {
  return `<h2 class="sh-title">New group</h2><p class="muted sm" style="margin:4px 0 12px">A group has its own ranking and challenges. Everyone in it can see each other's activity.</p>
    <label class="field"><span>Group name</span><input class="input" data-in="gr.name" value="${esc(gd.name)}" maxlength="40" placeholder="e.g. Morning gym crew"></label>
    <div class="field"><span>Who is in it?</span>${pickFriends(gd.picked)}</div>
    <button class="btn primary block" data-a="gr.create">Create group</button>`;
}
A['gr.new'] = () => {
  gd.name = '';
  gd.picked = new Set();
  setPickTarget({ picked: gd.picked, redraw: () => setSheet(groupFormHTML()) });
  sheet(groupFormHTML(), { tall: true });
};
A['gr.name'] = (_, el) => (gd.name = el.value);
A['gr.create'] = async (_, btn) => {
  const name = gd.name.trim();
  if (!name) return toast('Give the group a name');
  if (!gd.picked.size) return toast('Pick at least one friend');
  btn.disabled = true;
  try {
    const g = await cloud.sb.from('groups').insert({ name, owner: cloud.user.id }).select('id').single();
    if (g.error) throw g.error;
    const m = await cloud.sb.from('group_members').insert([cloud.user.id, ...gd.picked].map((user_id) => ({ group_id: g.data.id, user_id })));
    if (m.error) throw m.error;
    closeSheet();
    toast(`${name} created`);
  } catch {
    btn.disabled = false;
    toast('Could not create the group. Check your connection.');
  }
  loadFriends(true);
};
function groupHTML(g) {
  const members = g.members.map(person).filter(Boolean).sort((a, b) => b.sum.score - a.sum.score);
  let rank = 0, prev = null;
  return `<div class="sh-eyebrow">${members.length} members · this week</div><h2 class="sh-title">${esc(g.name)}</h2>
    <div class="list plain" style="margin-top:10px">${members.map((p, i) => {
      if (p.sum.score !== prev) rank = i + 1;
      prev = p.sum.score;
      const inner = `<span class="rank tnum${rank === 1 && p.sum.score > 0 ? ' top' : ''}">${rank}</span>${avatarOf(p)}<div class="row-main"><div class="row-title">${esc(p.name)}</div><div class="row-sub">${statusLine(p)}</div></div><span class="pts tnum"><b>${p.sum.score}</b> pts</span>`;
      return p.me ? `<div class="row me-row">${inner}</div>` : `<button class="row tap" data-a="fr.open" data-id="${p.id}">${inner}</button>`;
    }).join('')}</div>
    <button class="btn primary block" data-a="ch.new" data-group="${g.id}" style="margin-top:16px">${icon('flag', 18)} Start a group challenge</button>
    ${g.owner === myId() ? `<button class="btn ghost danger-text block" data-a="gr.delete" data-id="${g.id}" style="margin-top:8px">Delete group</button>`
      : `<button class="btn ghost danger-text block" data-a="gr.leave" data-id="${g.id}" style="margin-top:8px">Leave group</button>`}`;
}
A['gr.open'] = ({ id }) => {
  const g = V.groups.find((x) => x.id === id);
  if (g) sheet(groupHTML(g), { tall: true });
};
A['gr.leave'] = ({ id }) => confirmSheet({ title: 'Leave this group?', text: 'You will no longer see its ranking.', yes: 'Leave', danger: true, onYes: async () => {
  closeAllSheets();
  await act(() => cloud.sb.from('group_members').delete().match({ group_id: id, user_id: cloud.user.id }), 'You left the group');
} });
A['gr.delete'] = ({ id }) => confirmSheet({ title: 'Delete this group?', text: 'It is removed for everyone in it.', yes: 'Delete', danger: true, onYes: async () => {
  closeAllSheets();
  await act(() => cloud.sb.from('groups').delete().eq('id', id), 'Group deleted');
} });

// ---------- Friends tab ----------
export function view() {
  const g = gate();
  if (g) return verseTop('Friends') + g;
  const reqs = V.incoming.map((p) => `<div class="row">${avatarOf(p)}<div class="row-main"><div class="row-title">${esc(p.name)}</div><div class="row-sub">@${esc(p.username)} wants to be friends</div></div>
      <button class="btn primary sm" data-a="fr.accept" data-fid="${p.fid}">Accept</button><button class="icon-btn subtle" data-a="fr.decline" data-fid="${p.fid}" aria-label="Decline">${icon('x', 18)}</button></div>`).join('');
  const friends = V.friends.map((f) => `<div class="row split"><button class="row-btn" data-a="fr.open" data-id="${f.id}">${avatarOf(f)}<div class="row-main"><div class="row-title">${esc(f.name)}</div><div class="row-sub">${statusLine(f)}${f.sum.streak ? ` · ${f.sum.streak} day streak` : ''}</div></div></button>
      <button class="icon-btn" data-a="fr.nudge" data-id="${f.id}" aria-label="Nudge ${esc(f.name)} to train">${icon('bolt', 18)}</button></div>`).join('');
  const groups = V.groups.map((x) => `<button class="row tap" data-a="gr.open" data-id="${x.id}"><span class="note-ic">${icon('users', 18)}</span><div class="row-main"><div class="row-title">${esc(x.name)}</div><div class="row-sub">${x.members.length} members</div></div>${icon('chev', 16)}</button>`).join('');
  const sent = V.outgoing.map((p) => `<div class="row">${avatarOf(p)}<div class="row-main"><div class="row-title">${esc(p.name)}</div><div class="row-sub">@${esc(p.username)} · request sent</div></div>
      <button class="btn ghost sm" data-a="fr.decline" data-fid="${p.fid}">Cancel</button></div>`).join('');
  return `${verseTop('Friends', addFriendBtn())}
    ${reqs ? `<div class="sec-head"><h2>Requests</h2></div><div class="list">${reqs}</div>` : ''}
    <div class="sec-head"><h2>Your friends</h2>${V.friends.length ? `<span class="muted sm">${V.friends.length}</span>` : ''}</div>
    ${friends ? `<div class="list">${friends}</div><p class="muted xs center" style="margin-top:10px">Tap a friend to see their training, food and progress. The bolt sends a nudge to train.</p>`
      : emptyState('users', 'No friends yet', cloud.profile ? `Share your username @${cloud.profile.username}, or search for a friend's.` : 'Pick a username so friends can find you.', `<button class="btn soft" data-a="fr.add">Add a friend</button>`)}
    <div class="sec-head"><h2>Groups</h2><button class="link" data-a="gr.new">${icon('plus', 16)} New</button></div>
    ${groups ? `<div class="list">${groups}</div>` : `<p class="muted sm pad">Make a group for your gym crew. It gets its own ranking and challenges.</p>`}
    ${sent ? `<div class="sec-head"><h2>Sent</h2></div><div class="list">${sent}</div>` : ''}`;
}
