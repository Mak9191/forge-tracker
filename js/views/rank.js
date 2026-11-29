// Friend Verse ranking: weekly leaderboard by score, workouts, volume or streak, for all friends or one group.
import { showW, unit, today, addDays, parseKey } from '../store.js';
import { A, bus, esc, icon, num, emptyState } from '../ui.js';
import { using, weekStats, dayStatus, firstDayKey, workoutDays, streak, bestStreak } from '../calc.js';
import { legendHTML } from './calendar.js';
import { V, meRow, person, avatarOf, verseTop, gate, addFriendBtn } from './friends.js';

const rk = { metric: 'score', scope: 'all', period: 'this', view: 'board', days: 14 };
const METRICS = {
  score: ['Score', (v) => `${v}`, 'pts'],
  workouts: ['Workouts', (v) => `${v}`, ''],
  volume: ['Volume', (v) => num(showW(v, 0)), () => unit()],
  streak: ['Streak', (v) => `${v}`, 'days'],
};
const unitOf = (m) => (typeof METRICS[m][2] === 'function' ? METRICS[m][2]() : METRICS[m][2]);

A['rk.set'] = ({ k, v }) => {
  rk[k] = k === 'days' ? Number(v) : v;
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

/** Everyone side by side: one coloured box per day, and the streak they are on. */
function streaksHTML() {
  const days = Array.from({ length: rk.days }, (_, i) => addDays(today(), i - rk.days + 1));
  const rows = members().map((p) => using(p.state, () => {
    const trained = workoutDays(), start = firstDayKey();
    return { p, now: streak(), best: bestStreak(), cells: days.map((k) => [k, dayStatus(k, 'all', trained, start), trained.has(k)]) };
  })).sort((a, b) => b.now - a.now || b.best - a.best || Number(b.p.me || 0) - Number(a.p.me || 0));
  const head = `<div class="sk-days${rk.days > 14 ? ' thin' : ''}">${days.map((k) => `<span>${rk.days > 14 ? '' : 'SMTWTFS'[parseKey(k).getDay()]}</span>`).join('')}</div>`;
  return `<div class="seg wide">${[[14, 'Last 14 days'], [30, 'Last 30 days']].map(([v, l]) => `<button class="${rk.days === v ? 'on' : ''}" data-a="rk.set" data-k="days" data-v="${v}">${l}</button>`).join('')}</div>
    <div class="card sk-card">${head}${rows.map((r) => `<button class="sk-row${r.p.me ? ' me' : ''}" data-a="${r.p.me ? 'cal.open' : 'fr.open'}" ${r.p.me ? '' : `data-id="${r.p.id}" data-tab="calendar"`}>
        <div class="sk-who">${avatarOf(r.p)}<div class="row-main"><div class="row-title">${esc(r.p.me ? 'You' : r.p.name)}</div><div class="row-sub">${r.p.me || r.p.shareFood ? `Longest ${r.best} ${r.best === 1 ? 'day' : 'days'}` : 'Training only, food is private'}</div></div>
          <span class="sk-num${r.now ? ' on' : ''}">${icon('flame', 16)}<b class="tnum">${r.now}</b></span></div>
        <div class="sk-days${rk.days > 14 ? ' thin' : ''}">${r.cells.map(([k, st, tr]) => `<i class="sk ${st}${k === today() ? ' now' : ''}" title="${k}">${tr && rk.days <= 14 ? '<em></em>' : ''}</i>`).join('')}</div></button>`).join('')}</div>
    ${legendHTML('all')}
    <p class="muted xs center" style="margin-top:12px">A streak is days in a row with a workout or food logged. Today is the box on the right. Tap someone for their full month.</p>`;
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
  const scopeChips = () => {
    const sc = [['all', 'All friends'], ...V.groups.map((x) => [x.id, x.name])];
    return sc.length > 1 ? `<div class="chips scroll">${sc.map(([v, l]) => `<button class="chip${rk.scope === v ? ' on' : ''}" data-a="rk.set" data-k="scope" data-v="${v}">${esc(l)}</button>`).join('')}</div>` : '';
  };
  const viewSeg = `<div class="seg wide view-seg">${[['board', 'Leaderboard'], ['streaks', 'Streak calendar']].map(([v, l]) => `<button class="${rk.view === v ? 'on' : ''}" data-a="rk.set" data-k="view" data-v="${v}">${l}</button>`).join('')}</div>`;
  if (rk.view === 'streaks') return `${verseTop('Ranking')}${viewSeg}${scopeChips()}${streaksHTML()}`;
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
  return `${verseTop('Ranking')}${viewSeg}
    ${rk.period === 'this' && rk.scope === 'all' ? recap() : ''}
    <div class="seg wide">${[['this', 'This week'], ['last', 'Last week']].map(([v, l]) => `<button class="${rk.period === v ? 'on' : ''}" data-a="rk.set" data-k="period" data-v="${v}">${l}</button>`).join('')}</div>
    ${scopes.length > 1 ? `<div class="chips scroll">${scopes.map(([v, l]) => `<button class="chip${rk.scope === v ? ' on' : ''}" data-a="rk.set" data-k="scope" data-v="${v}">${esc(l)}</button>`).join('')}</div>` : ''}
    <div class="chips">${Object.entries(METRICS).filter(([m]) => !(weeksAgo && m === 'streak')).map(([m, [l]]) => `<button class="chip${rk.metric === m ? ' on' : ''}" data-a="rk.set" data-k="metric" data-v="${m}">${l}</button>`).join('')}</div>
    ${podium}
    ${rest ? `<div class="list">${rest}</div>` : ''}
    ${mine && !weeksAgo ? `<p class="muted sm center" style="margin-top:14px">${mine.rank === 1 ? 'You are in the lead. Keep it.' : gap > 0 ? `You are #${mine.rank}. ${fmt(gap)} ${u} behind ${esc(leader.p.name)}.` : `You are #${mine.rank}.`}</p>` : ''}
    <p class="muted xs center" style="margin-top:8px">Weeks run Monday to Sunday. <button class="link" data-a="score.info" style="font-size:12px;padding:0">How scoring works</button></p>`;
}
