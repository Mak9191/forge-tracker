// Friend Verse challenges: a goal with a start and an end, between you and friends (one friend makes it a duel).
import { showW, unit, today, addDays, parseKey } from '../store.js';
import { A, bus, esc, icon, sheet, setSheet, closeSheet, closeAllSheets, confirmSheet, toast, num, shortDate, emptyState } from '../ui.js';
import { using, rangeStats } from '../calc.js';
import { cloud } from '../cloud.js';
import { V, myId, person, nameOf, avatarOf, verseTop, gate, act, pickFriends, setPickTarget, loadFriends } from './friends.js';

const METRICS = {
  workouts: ['Most workouts', 'Whoever trains the most times', (v) => `${v}`, (v) => (v === 1 ? 'workout' : 'workouts')],
  active_days: ['Most active days', 'Days with a workout or food logged', (v) => `${v}`, (v) => (v === 1 ? 'day' : 'days')],
  volume: ['Most weight lifted', 'Total weight × reps across all workouts', (v) => num(showW(v, 0)), () => unit()],
  protein_days: ['Most protein days', 'Days you hit your protein target', (v) => `${v}`, (v) => (v === 1 ? 'day' : 'days')],
  score: ['Highest score', 'Workouts, nutrition, records and logging combined', (v) => `${v}`, () => 'pts'],
};
const daysBetween = (a, b) => Math.round((parseKey(b) - parseKey(a)) / 864e5);
const phase = (c) => (today() < c.start_date ? 'upcoming' : today() > c.end_date ? 'finished' : 'active');
const mineIn = (c) => c.members.find((m) => m.id === myId());

/** Everyone who joined, with their number for this challenge, best first. */
function standings(c) {
  const end = today() < c.end_date ? today() : c.end_date;
  const rows = c.members.filter((m) => m.joined).map((m) => {
    const p = person(m.id);
    if (!p) return null;
    const v = p.me ? rangeStats(c.start_date, end)[c.metric] : using(p.state, () => rangeStats(c.start_date, end)[c.metric]);
    return { p, v: v || 0 };
  }).filter(Boolean).sort((a, b) => b.v - a.v || Number(b.p.me || 0) - Number(a.p.me || 0));
  let rank = 0, prev = null;
  rows.forEach((r, i) => {
    if (r.v !== prev) rank = i + 1;
    prev = r.v;
    r.rank = rank;
  });
  return rows;
}
function barsHTML(c, rows, limit = 99) {
  const [, , fmt, u] = METRICS[c.metric], max = Math.max(1, ...rows.map((r) => r.v));
  return rows.slice(0, limit).map((r) => `<div class="cbar${r.p.me ? ' me' : ''}"><span class="rank tnum${r.rank === 1 && r.v > 0 ? ' top' : ''}">${r.rank}</span>${avatarOf(r.p)}
    <div class="cbar-main"><div class="cbar-top"><b>${esc(r.p.me ? 'You' : r.p.name)}</b><span class="tnum">${fmt(r.v)} ${u(r.v)}</span></div><div class="track"><div class="fill${r.p.me ? '' : ' dim'}" style="width:${(r.v / max) * 100}%"></div></div></div></div>`).join('');
}
function whenLine(c) {
  const ph = phase(c), left = daysBetween(today(), c.end_date) + 1;
  if (ph === 'finished') return `Ended ${shortDate(parseKey(c.end_date))}`;
  if (ph === 'upcoming') return `Starts ${shortDate(parseKey(c.start_date))}`;
  return left <= 1 ? 'Last day' : `${left} days left`;
}

// ---------- create ----------
const cd = { title: '', metric: 'workouts', days: 7, picked: new Set() };
function formHTML() {
  return `<h2 class="sh-title">New challenge</h2><p class="muted sm" style="margin:4px 0 12px">Starts today. Everyone who joins can see each other's activity until it ends.</p>
    <label class="field"><span>Name</span><input class="input" data-in="ch.title" value="${esc(cd.title)}" maxlength="60" placeholder="${esc(METRICS[cd.metric][0])} · ${cd.days} days"></label>
    <div class="field"><span>What wins?</span><div class="opts">${Object.entries(METRICS).map(([m, [title, text]]) => `<button class="opt${cd.metric === m ? ' on' : ''}" data-a="ch.metric" data-m="${m}" aria-pressed="${cd.metric === m}"><span class="opt-main"><b>${title}</b><span>${text}</span></span><i class="opt-mark">${icon('check', 14, 2.6)}</i></button>`).join('')}</div></div>
    <div class="field"><span>How long?</span><div class="seg wide">${[7, 14, 30].map((d) => `<button class="${cd.days === d ? 'on' : ''}" data-a="ch.days" data-d="${d}">${d} days</button>`).join('')}</div></div>
    <div class="field"><span>Who do you challenge?</span>${pickFriends(cd.picked)}</div>
    <button class="btn primary block" data-a="ch.create">Send challenge</button>`;
}
const redraw = () => setSheet(formHTML());
A['ch.new'] = ({ friend, group }) => {
  if (!cloud.user) return A['au.open']({ m: 'up' });
  Object.assign(cd, { title: '', metric: 'workouts', days: 7 });
  cd.picked = new Set();
  if (friend) {
    cd.picked.add(friend);
    cd.title = `You vs ${nameOf(friend)}`;
  }
  if (group) {
    const g = V.groups.find((x) => x.id === group);
    if (g) {
      g.members.filter((id) => id !== myId() && V.friends.some((f) => f.id === id)).forEach((id) => cd.picked.add(id));
      cd.title = `${g.name} challenge`;
    }
  }
  setPickTarget({ picked: cd.picked, redraw });
  closeAllSheets();
  sheet(formHTML(), { tall: true });
};
A['ch.title'] = (_, el) => (cd.title = el.value);
A['ch.metric'] = ({ m }) => {
  cd.metric = m;
  redraw();
};
A['ch.days'] = ({ d }) => {
  cd.days = Number(d);
  redraw();
};
A['ch.create'] = async (_, btn) => {
  if (!cd.picked.size) return toast('Pick at least one friend');
  const title = cd.title.trim() || `${METRICS[cd.metric][0]} · ${cd.days} days`;
  btn.disabled = true;
  try {
    const c = await cloud.sb.from('challenges').insert({ creator: cloud.user.id, title, metric: cd.metric, start_date: today(), end_date: addDays(today(), cd.days - 1) }).select('id').single();
    if (c.error) throw c.error;
    const m = await cloud.sb.from('challenge_members').insert([{ challenge_id: c.data.id, user_id: cloud.user.id, joined: true }, ...[...cd.picked].map((user_id) => ({ challenge_id: c.data.id, user_id, joined: false }))]);
    if (m.error) throw m.error;
    closeSheet();
    toast('Challenge sent');
    bus.go('v-chal');
  } catch {
    btn.disabled = false;
    toast('Could not create the challenge. Check your connection.');
  }
  loadFriends(true);
};

// ---------- join, leave, open ----------
A['ch.join'] = ({ id }) => act(() => cloud.sb.from('challenge_members').update({ joined: true }).match({ challenge_id: id, user_id: cloud.user.id }), 'You are in');
A['ch.leave'] = ({ id }) => {
  closeAllSheets();
  return act(() => cloud.sb.from('challenge_members').delete().match({ challenge_id: id, user_id: cloud.user.id }));
};
A['ch.delete'] = ({ id }) => confirmSheet({ title: 'Delete this challenge?', text: 'It is removed for everyone in it.', yes: 'Delete', danger: true, onYes: async () => {
  closeAllSheets();
  await act(() => cloud.sb.from('challenges').delete().eq('id', id), 'Challenge deleted');
} });
A['ch.open'] = ({ id }) => {
  const c = V.challenges.find((x) => x.id === id);
  if (!c) return;
  const rows = standings(c), waiting = c.members.filter((m) => !m.joined).map((m) => nameOf(m.id));
  const ph = phase(c), win = rows[0];
  sheet(`<div class="sh-eyebrow">${icon('flag', 13)} ${esc(METRICS[c.metric][0])} · ${esc(whenLine(c))}</div><h2 class="sh-title">${esc(c.title)}</h2>
    <p class="muted sm" style="margin-top:4px">${esc(shortDate(parseKey(c.start_date)))} to ${esc(shortDate(parseKey(c.end_date)))} · ${esc(METRICS[c.metric][1])}</p>
    ${ph === 'finished' && win && win.v > 0 ? `<div class="card flat recap" style="margin-top:14px"><div class="recap-main">${avatarOf(win.p, 'md')}<div class="row-main"><div class="card-title lg">${win.p.me ? 'You won' : esc(win.p.name) + ' won'}</div><div class="muted sm">Final result</div></div>${icon('trophy', 26)}</div></div>` : ''}
    <div class="cbars" style="margin-top:14px">${barsHTML(c, rows)}</div>
    ${waiting.length ? `<p class="muted sm" style="margin-top:12px">Waiting for ${esc(waiting.join(', '))} to join.</p>` : ''}
    ${c.creator === myId() ? `<button class="btn ghost danger-text block" data-a="ch.delete" data-id="${c.id}" style="margin-top:16px">Delete challenge</button>`
      : `<button class="btn ghost danger-text block" data-a="ch.leave" data-id="${c.id}" style="margin-top:16px">Leave challenge</button>`}`, { tall: true });
};

// ---------- view ----------
function cardHTML(c) {
  const rows = standings(c), mine = rows.find((r) => r.p.me), ph = phase(c);
  const head = ph === 'finished' && rows[0] && rows[0].v > 0 ? `${rows[0].p.me ? 'You won' : esc(rows[0].p.name) + ' won'}` : mine ? `You are #${mine.rank} of ${rows.length}` : '';
  return `<button class="card chal" data-a="ch.open" data-id="${c.id}"><div class="card-head" style="margin-bottom:10px"><div><div class="card-label">${esc(METRICS[c.metric][0])} · ${esc(whenLine(c))}</div><div class="card-title lg">${esc(c.title)}</div></div>${icon('chev', 16)}</div>
    <div class="cbars">${barsHTML(c, rows, 3)}</div>${head ? `<div class="muted sm" style="margin-top:10px">${head}${rows.length > 3 ? ` · ${rows.length - 3} more` : ''}</div>` : ''}</button>`;
}
export function view() {
  const g = gate();
  if (g) return verseTop('Challenges') + g;
  const mineJoined = V.challenges.filter((c) => (mineIn(c) || {}).joined);
  const invites = V.challenges.filter((c) => mineIn(c) && !mineIn(c).joined && phase(c) !== 'finished');
  const active = mineJoined.filter((c) => phase(c) !== 'finished').sort((a, b) => (a.end_date < b.end_date ? -1 : 1));
  const done = mineJoined.filter((c) => phase(c) === 'finished').sort((a, b) => (a.end_date > b.end_date ? -1 : 1)).slice(0, 6);
  const newBtn = `<button class="btn soft sm" data-a="ch.new">${icon('plus', 16)} New</button>`;
  const inv = invites.map((c) => `<section class="card"><div class="card-label">${icon('flag', 13)} Invitation from ${esc(nameOf(c.creator))}</div><div class="card-title lg">${esc(c.title)}</div>
      <div class="muted sm">${esc(METRICS[c.metric][0])} · ${esc(whenLine(c))} · ${c.members.length} people</div>
      <div class="btn-row"><button class="btn primary sm grow" data-a="ch.join" data-id="${c.id}">Join</button><button class="btn ghost sm" data-a="ch.leave" data-id="${c.id}">Decline</button></div></section>`).join('');
  if (!inv && !active.length && !done.length) {
    return verseTop('Challenges', newBtn) + emptyState('flag', 'No challenges yet', V.friends.length ? 'Pick a goal and a length, then challenge one friend to a duel or several at once.' : 'Add a friend first, then challenge them here.',
      V.friends.length ? `<button class="btn primary" data-a="ch.new">Start a challenge</button>` : `<button class="btn soft" data-a="fr.add">Add a friend</button>`);
  }
  return `${verseTop('Challenges', newBtn)}
    ${inv ? `<div class="sec-head"><h2>Invitations</h2></div>${inv}` : ''}
    ${active.length ? `<div class="sec-head"><h2>Running now</h2></div>${active.map(cardHTML).join('')}` : ''}
    ${done.length ? `<div class="sec-head"><h2>Finished</h2></div>${done.map(cardHTML).join('')}` : ''}`;
}
