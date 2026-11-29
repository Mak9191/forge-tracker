// Friend Verse ranking: weekly leaderboard by score, workouts, volume or streak, for all friends or one group.
import { showW, unit, today, addDays } from '../store.js';
import { A, bus, esc, icon, num, emptyState } from '../ui.js';
import { using, weekStats } from '../calc.js';
import { V, meRow, person, avatarOf, verseTop, gate, addFriendBtn } from './friends.js';

const rk = { metric: 'score', scope: 'all', period: 'this' };
const METRICS = {
  score: ['Score', (v) => `${v}`, 'pts'],
  workouts: ['Workouts', (v) => `${v}`, ''],
  volume: ['Volume', (v) => num(showW(v, 0)), () => unit()],
  streak: ['Streak', (v) => `${v}`, 'days'],
};
const unitOf = (m) => (typeof METRICS[m][2] === 'function' ? METRICS[m][2]() : METRICS[m][2]);

A['rk.set'] = ({ k, v }) => {
  rk[k] = v;
  if (rk.period === 'last' && rk.metric === 'streak') rk.metric = 'score';
  bus.refresh();
};

function members() {
  if (rk.scope === 'all') return [meRow(), ...V.friends];
  const g = V.groups.find((x) => x.id === rk.scope);
  return g ? g.members.map(person).filter((p) => p && p.visible) : [meRow(), ...V.friends];
}
/** A person's numbers for the chosen week. */
function statsFor(p, weeksAgo = 0) {
  if (!weeksAgo) return p.sum;
  return using(p.state, () => weekStats(addDays(today(), -7 * weeksAgo)));
}
function ranked(list, weeksAgo) {
  const rows = list.map((p) => ({ p, v: statsFor(p, weeksAgo)[rk.metric] || 0 })).sort((a, b) => b.v - a.v || Number(b.p.me || 0) - Number(a.p.me || 0));
  let rank = 0, prev = null;
  rows.forEach((r, i) => {
    if (r.v !== prev) rank = i + 1;
    prev = r.v;
    r.rank = rank;
  });
  return rows;
}

function recap() {
  const all = [meRow(), ...V.friends];
  const last = all.map((p) => ({ p, s: statsFor(p, 1).score, before: statsFor(p, 2).score })).sort((a, b) => b.s - a.s);
  if (!last.length || last[0].s <= 0) return '';
  const winner = last[0], mine = last.findIndex((x) => x.p.me) + 1;
  const improved = [...last].sort((a, b) => (b.s - b.before) - (a.s - a.before))[0];
  const gain = improved.s - improved.before;
  return `<section class="card recap"><div class="card-label">${icon('trophy', 14)} Last week's result</div>
    <div class="recap-main">${avatarOf(winner.p, 'md')}<div class="row-main"><div class="card-title lg">${winner.p.me ? 'You won' : esc(winner.p.name) + ' won'}</div><div class="muted sm tnum">${winner.s} points${winner.p.me ? '' : ` · you finished #${mine}`}</div></div></div>
    ${gain > 0 ? `<div class="recap-line">${icon('up', 14)} Most improved: <b>${improved.p.me ? 'you' : esc(improved.p.name)}</b>, up ${gain} points on the week before</div>` : ''}</section>`;
}

export function view() {
  const g = gate();
  if (g) return verseTop('Ranking') + g;
  if (!V.friends.length && !V.groups.length) {
    return verseTop('Ranking', addFriendBtn()) + emptyState('trophy', 'No one to rank yet', 'Add a friend and you both appear here, ranked by the week\'s score.', `<button class="btn soft" data-a="fr.add">Add a friend</button>`);
  }
  const weeksAgo = rk.period === 'last' ? 1 : 0;
  const rows = ranked(members(), weeksAgo);
  const [, fmt] = METRICS[rk.metric], u = unitOf(rk.metric);
  const top = rows.slice(0, 3);
  // podium order: 2nd, 1st, 3rd
  const order = [top[1], top[0], top[2]].filter(Boolean);
  const podium = top.length >= 2 ? `<div class="podium">${order.map((r) => `<button class="pod pod-${r.rank}${r.p.me ? ' me' : ''}" ${r.p.me ? 'disabled' : `data-a="fr.open" data-id="${r.p.id}"`}>
      ${avatarOf(r.p, 'md')}<b>${esc(r.p.me ? 'You' : r.p.name.split(' ')[0])}</b><span class="tnum">${fmt(r.v)} ${u}</span><i class="pod-bar"><em>${r.rank}</em></i></button>`).join('')}</div>` : '';
  const rest = (top.length >= 2 ? rows.slice(3) : rows).map((r) => {
    const inner = `<span class="rank tnum">${r.rank}</span>${avatarOf(r.p)}<div class="row-main"><div class="row-title">${esc(r.p.me ? 'You' : r.p.name)}</div></div><span class="pts tnum"><b>${fmt(r.v)}</b> ${u}</span>`;
    return r.p.me ? `<div class="row me-row">${inner}</div>` : `<button class="row tap" data-a="fr.open" data-id="${r.p.id}">${inner}</button>`;
  }).join('');
  const mine = rows.find((r) => r.p.me), leader = rows[0];
  const gap = mine && leader && !leader.p.me && rk.metric !== 'streak' ? leader.v - mine.v : 0;
  const scopes = [['all', 'All friends'], ...V.groups.map((x) => [x.id, x.name])];
  return `${verseTop('Ranking')}
    ${rk.period === 'this' && rk.scope === 'all' ? recap() : ''}
    <div class="seg wide">${[['this', 'This week'], ['last', 'Last week']].map(([v, l]) => `<button class="${rk.period === v ? 'on' : ''}" data-a="rk.set" data-k="period" data-v="${v}">${l}</button>`).join('')}</div>
    ${scopes.length > 1 ? `<div class="chips scroll">${scopes.map(([v, l]) => `<button class="chip${rk.scope === v ? ' on' : ''}" data-a="rk.set" data-k="scope" data-v="${v}">${esc(l)}</button>`).join('')}</div>` : ''}
    <div class="chips">${Object.entries(METRICS).filter(([m]) => !(weeksAgo && m === 'streak')).map(([m, [l]]) => `<button class="chip${rk.metric === m ? ' on' : ''}" data-a="rk.set" data-k="metric" data-v="${m}">${l}</button>`).join('')}</div>
    ${podium}
    ${rest ? `<div class="list">${rest}</div>` : ''}
    ${mine && !weeksAgo ? `<p class="muted sm center" style="margin-top:14px">${mine.rank === 1 ? 'You are in the lead. Keep it.' : gap > 0 ? `You are #${mine.rank}. ${fmt(gap)} ${u} behind ${esc(leader.p.name)}.` : `You are #${mine.rank}.`}</p>` : ''}
    <p class="muted xs center" style="margin-top:8px">Weeks run Monday to Sunday. <button class="link" data-a="score.info" style="font-size:12px;padding:0">How scoring works</button></p>`;
}
