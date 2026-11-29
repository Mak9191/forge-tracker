// Friend Verse feed: who is training now, friends' workouts (with likes and comments) and what they ate.
import { S, showW, unit, today, addDays, parseKey } from '../store.js';
import { A, bus, esc, icon, sheet, setSheet, sheetEl, toast, num, duration, shortDate, emptyState } from '../ui.js';
import { using, exById, workoutVolume, workoutSets, dayTotals } from '../calc.js';
import { cloud } from '../cloud.js';
import { V, friendsList, social, myId, avatarOf, verseTop, gate, addFriendBtn } from './friends.js';
import { workoutDetail } from './train.js';
import { thumb } from '../pics.js';

const keyOf = (owner, wid) => `${owner}:${wid}`;

let filter = 'all';
/** When a food entry was logged, read from its id (ids start with the time they were made). */
function entryTime(e, day) {
  const t = parseInt(String(e.id).slice(0, -5), 36);
  return t > 1e12 && t < Date.now() + 864e5 ? t : parseKey(day).getTime() + 12 * 3600e3;
}
function posts() {
  const mine = S.workouts.map((w) => ({ type: 'workout', w, ts: w.end, owner: myId(), me: true, name: S.profile.name || 'You', username: cloud.profile ? cloud.profile.username : '', state: S }));
  const theirs = friendsList().flatMap((f) => f.state.workouts.map((w) => ({ type: 'workout', w, ts: w.end, owner: f.id, name: f.name, username: f.username, state: f.state, p: f })));
  const days = [today(), addDays(today(), -1), addDays(today(), -2)];
  const food = friendsList().filter((f) => f.shareFood).flatMap((f) => days.filter((d) => (f.state.foodLog[d] || []).length)
    .map((d) => ({ type: 'food', day: d, ts: Math.max(...f.state.foodLog[d].map((e) => entryTime(e, d))), owner: f.id, name: f.name, username: f.username, state: f.state, p: f })));
  return [...mine, ...theirs, ...food].filter((x) => filter === 'all' || x.type === filter).sort((a, b) => b.ts - a.ts).slice(0, 40);
}
const find = (owner, wid) => posts().find((p) => p.type === 'workout' && p.owner === owner && p.w.id === wid);

function since(ts) {
  const min = Math.floor((Date.now() - ts) / 60000);
  if (min < 1) return 'Just now';
  if (min < 60) return `${min} min ago`;
  if (min < 60 * 24) return `${Math.floor(min / 60)} h ago`;
  if (min < 60 * 48) return 'Yesterday';
  if (min < 60 * 24 * 7) return `${Math.floor(min / 1440)} days ago`;
  return shortDate(new Date(ts));
}
const avatar = (name) => `<span class="avatar sm">${esc((name || 'Y').charAt(0).toUpperCase())}</span>`;
const headOf = (p, line) => `<div class="post-head">${p.p ? `<button class="plain-btn" data-a="fr.open" data-id="${p.owner}">${avatarOf(p.p)}</button>` : avatar(p.name)}<div class="row-main"><div class="row-title">${esc(p.me ? S.profile.name || 'You' : p.name)}</div><div class="row-sub">${line}</div></div></div>`;
const who = (id) => (id === myId() ? { name: 'You' } : social.names.get(id) || { name: 'Someone' });

function card(p) {
  const { w } = p, u = unit(), key = keyOf(p.owner, w.id);
  const likes = social.likes.get(key) || [], comments = social.comments.get(key) || [];
  const liked = likes.includes(myId());
  const attrs = `data-owner="${esc(p.owner)}" data-wid="${esc(w.id)}"`;
  const body = using(p.state, () => {
    const rows = w.exercises.slice(0, 3).map((e) => `<div class="post-ex">${thumb(e.exId)}<span><b>${e.sets.length} ${e.sets.length === 1 ? 'set' : 'sets'}</b> ${esc(exById(e.exId).name)}</span></div>`).join('');
    return `<div class="post-stats"><div><span>Time</span><b class="tnum">${duration(w.end - w.start)}</b></div><div><span>Volume</span><b class="tnum">${num(showW(workoutVolume(w), 0))} ${u}</b></div><div><span>Sets</span><b class="tnum">${workoutSets(w)}</b></div></div>
      <div class="post-list">${rows}</div>
      ${w.exercises.length > 3 ? `<div class="post-more">See ${w.exercises.length - 3} more ${w.exercises.length - 3 === 1 ? 'exercise' : 'exercises'}</div>` : ''}`;
  });
  const first = likes.length ? who(likes[0]).name : '';
  const likeLine = likes.length ? `${esc(first)}${likes.length > 1 ? ` and ${likes.length - 1} more` : ''} liked this` : '';
  return `<article class="card post">
    ${headOf(p, `${esc(since(w.end))} · finished a workout`)}
    <button class="post-body" data-a="post.open" ${attrs}>
      <div class="post-title">${esc(w.name)}${(w.prs || []).length ? `<span class="medal">${icon('trophy', 13)} ${w.prs.length} ${w.prs.length === 1 ? 'record' : 'records'}</span>` : ''}</div>
      ${body}</button>
    ${likeLine || comments.length ? `<div class="post-meta"><span>${likeLine}</span><span>${comments.length ? `${comments.length} ${comments.length === 1 ? 'comment' : 'comments'}` : ''}</span></div>` : ''}
    <div class="post-actions">
      <button class="${liked ? 'on' : ''}" data-a="post.like" ${attrs} aria-pressed="${liked}">${icon(liked ? 'heartOn' : 'heart', 20)} ${liked ? 'Liked' : 'Like'}</button>
      <button data-a="post.comments" ${attrs}>${icon('chat', 20)} Comment</button>
    </div></article>`;
}

// ---------- actions ----------
A['post.open'] = ({ owner, wid }) => {
  const p = find(owner, wid);
  if (!p) return;
  if (p.me) return A['tr.hist']({ id: wid });
  sheet(`<div class="post-head" style="margin-bottom:12px">${avatar(p.name)}<div class="row-main"><div class="row-title">${esc(p.name)}</div><div class="row-sub">@${esc(p.username)}</div></div></div>${using(p.state, () => workoutDetail(p.w))}`, { tall: true });
};

function needAccount() {
  if (cloud.user) return false;
  toast('Create an account to like and comment');
  return true;
}
A['post.like'] = async ({ owner, wid }) => {
  if (needAccount()) return;
  const key = keyOf(owner, wid), me = myId();
  const list = social.likes.get(key) || [];
  const liked = list.includes(me);
  social.likes.set(key, liked ? list.filter((x) => x !== me) : [...list, me]);
  navigator.vibrate && navigator.vibrate(8);
  bus.refresh();
  let error;
  try {
    const q = cloud.sb.from('likes');
    ({ error } = liked ? await q.delete().match({ owner, workout_id: wid, user_id: me }) : await q.insert({ owner, workout_id: wid, user_id: me }));
  } catch (e) {
    error = e;
  }
  if (error && error.code !== '23505') {
    social.likes.set(key, list);
    bus.refresh();
    toast('Could not save. Check your connection.');
  }
};

let openPost = null;
function commentsHTML() {
  const { owner, wid } = openPost, p = find(owner, wid);
  const list = social.comments.get(keyOf(owner, wid)) || [];
  const rows = list.map((c) => {
    const n = who(c.user_id);
    const mine = c.user_id === myId() || owner === myId();
    return `<div class="cm">${avatar(n.name === 'You' ? S.profile.name || 'You' : n.name)}<div class="row-main"><div class="cm-top"><b>${esc(n.name)}</b><span>${esc(since(new Date(c.created_at).getTime()))}</span></div>
      <div class="cm-body">${esc(c.body)}</div></div>${mine ? `<button class="icon-btn subtle" data-a="post.uncomment" data-id="${esc(c.id)}" aria-label="Delete comment">${icon('x', 16)}</button>` : ''}</div>`;
  }).join('');
  return `<div class="sh-eyebrow">${p ? esc(p.me ? 'Your workout' : p.name) + ' · ' + esc(p.w.name) : ''}</div><h2 class="sh-title">Comments</h2>
    <div class="cm-list">${rows || '<p class="muted sm" style="padding:14px 0">No comments yet. Say something.</p>'}</div>
    <div class="cm-box"><input class="input" id="cm-in" maxlength="300" placeholder="Write a comment" autocomplete="off" enterkeyhint="send"><button class="btn primary" data-a="post.send">Send</button></div>`;
}
A['post.comments'] = ({ owner, wid }) => {
  if (needAccount()) return;
  openPost = { owner, wid };
  sheet(commentsHTML(), { tall: true });
};
A['post.send'] = async (_, btn) => {
  const el = sheetEl(), body = el.querySelector('#cm-in').value.trim();
  if (!body) return;
  const { owner, wid } = openPost;
  btn.disabled = true;
  let res;
  try {
    res = await cloud.sb.from('comments').insert({ owner, workout_id: wid, user_id: myId(), body }).select('id,owner,workout_id,user_id,body,created_at').single();
  } catch (e) {
    res = { error: e };
  }
  btn.disabled = false;
  if (res.error) return toast('Could not send. Check your connection.');
  const key = keyOf(owner, wid);
  social.comments.set(key, [...(social.comments.get(key) || []), res.data]);
  setSheet(commentsHTML());
  bus.refresh();
};
A['post.uncomment'] = async ({ id }) => {
  const key = keyOf(openPost.owner, openPost.wid), list = social.comments.get(key) || [];
  social.comments.set(key, list.filter((c) => c.id !== id));
  setSheet(commentsHTML());
  bus.refresh();
  try {
    const { error } = await cloud.sb.from('comments').delete().eq('id', id);
    if (error) throw error;
  } catch {
    social.comments.set(key, list);
    setSheet(commentsHTML());
    bus.refresh();
    toast('Could not delete. Check your connection.');
  }
};
document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.id === 'cm-in') A['post.send'](null, sheetEl().querySelector('[data-a="post.send"]'));
});

// ---------- what a friend ate ----------
function foodCard(p) {
  return using(p.state, () => {
    const t = dayTotals(p.day), T = p.state.targets, log = p.state.foodLog[p.day] || [];
    const label = p.day === today() ? 'today' : p.day === addDays(today(), -1) ? 'yesterday' : since(p.ts).toLowerCase();
    const items = log.slice(-4).reverse().map((e) => `<div class="post-food"><span><b>${esc(e.meal)}</b> ${esc(e.name)}</span><span class="tnum">${num(e.kcal * e.qty)}</span></div>`).join('');
    return `<article class="card post">
      ${headOf(p, `${esc(since(p.ts))} · food ${label}`)}
      <button class="post-body" data-a="fr.open" data-id="${p.owner}" data-tab="food" data-day="${p.day}">
        <div class="post-title tnum">${num(t.kcal)} <small>of ${num(T.kcal)} kcal</small></div>
        <div class="track" style="margin:8px 0 10px"><div class="fill" style="width:${Math.min(100, T.kcal ? (t.kcal / T.kcal) * 100 : 0)}%"></div></div>
        <div class="post-macros tnum"><span><i class="sw p"></i>Protein ${num(t.p)} g</span><span><i class="sw c"></i>Carbs ${num(t.c)} g</span><span><i class="sw f"></i>Fat ${num(t.f)} g</span></div>
        <div class="post-list">${items}</div>
        <div class="post-more">${log.length > 4 ? `See all ${log.length} foods` : 'See the full day'}</div></button></article>`;
  });
}

// ---------- view ----------
A['feed.filter'] = ({ f }) => {
  filter = f;
  bus.refresh();
};
export function view() {
  const g = gate();
  if (g) return verseTop('Feed') + g;
  const friends = friendsList();
  const strip = friends.length ? `<div class="people-row">${friends.map((f) => `<button class="pp" data-a="fr.open" data-id="${f.id}">${avatarOf(f, 'md')}<span>${esc(f.name.split(' ')[0])}</span>
      <em>${f.sum.live ? 'Live' : f.sum.last && new Date(f.sum.last).toDateString() === new Date().toDateString() ? 'Trained' : ''}</em></button>`).join('')}</div>` : '';
  const list = posts();
  const chips = `<div class="chips">${[['all', 'Everything'], ['workout', 'Workouts'], ['food', 'Food']].map(([f, l]) => `<button class="chip${filter === f ? ' on' : ''}" data-a="feed.filter" data-f="${f}">${l}</button>`).join('')}</div>`;
  let body;
  if (!friends.length) body = emptyState('users', 'Your feed is quiet', 'Add a friend and their workouts and meals show up here.', `<button class="btn soft" data-a="fr.add">Add a friend</button>`) + list.map(card).join('');
  else if (!list.length) body = `<p class="muted sm pad center">Nothing here yet. When you or your friends log something, it appears here.</p>`;
  else body = list.map((p) => (p.type === 'food' ? foodCard(p) : card(p))).join('');
  return `${verseTop('Feed', addFriendBtn())}${strip}${friends.length ? chips : ''}${body}`;
}
