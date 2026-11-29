// Activity feed: finished workouts from you and your friends, with likes and comments.
import { S, showW, unit } from '../store.js';
import { A, bus, esc, icon, sheet, setSheet, sheetEl, toast, num, duration, shortDate, emptyState } from '../ui.js';
import { using, exById, workoutVolume, workoutSets } from '../calc.js';
import { cloud } from '../cloud.js';
import { friendsList, social } from './friends.js';
import { workoutDetail } from './train.js';
import { thumb } from '../pics.js';

const myId = () => (cloud.user ? cloud.user.id : 'me');
const keyOf = (owner, wid) => `${owner}:${wid}`;

function posts() {
  const mine = S.workouts.map((w) => ({ w, owner: myId(), me: true, name: S.profile.name || 'You', username: cloud.profile ? cloud.profile.username : '', state: S }));
  const theirs = friendsList().flatMap((f) => f.state.workouts.map((w) => ({ w, owner: f.id, name: f.name, username: f.username, state: f.state })));
  return [...mine, ...theirs].sort((a, b) => b.w.end - a.w.end).slice(0, 30);
}
const find = (owner, wid) => posts().find((p) => p.owner === owner && p.w.id === wid);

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
    <div class="post-head">${avatar(p.name)}<div class="row-main"><div class="row-title">${esc(p.me ? (S.profile.name || 'You') : p.name)}</div><div class="row-sub">${esc(since(w.end))}${p.username ? ' · @' + esc(p.username) : ''}</div></div></div>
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

// ---------- view ----------
export function feedHTML() {
  const list = posts();
  const hasFriends = friendsList().length > 0;
  const head = `<div class="sec-head"><h2>Activity</h2>${hasFriends ? '' : `<button class="link" data-a="go" data-to="friends">${icon('plus', 16)} Add friends</button>`}</div>`;
  if (!list.length) {
    return head + emptyState('users', 'Nothing here yet', 'Finish a workout and it appears here. Add friends to see theirs and cheer each other on.', `<button class="btn soft" data-a="go" data-to="train">Start a workout</button>`);
  }
  return head + list.map(card).join('') + (hasFriends ? '' : `<p class="muted sm center" style="margin:6px 0 4px">Add friends to see their workouts here.</p>`);
}
