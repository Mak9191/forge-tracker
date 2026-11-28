// Friends tab. Friends, groups and leaderboards need accounts and cloud sync,
// which are not connected yet. This screen shows the user's own score meanwhile.
import { icon, esc } from '../ui.js';
import { weeklyScore } from '../calc.js';
import { cloud } from '../cloud.js';

export function view() {
  const s = weeklyScore();
  const item = (ic, title, text) => `<div class="row">${icon(ic, 20)}<div class="row-main"><div class="row-title">${title}</div><div class="row-sub">${text}</div></div></div>`;
  return `<header class="top"><h1>Friends</h1></header>
    <section class="card"><div class="card-head"><div><div class="card-label">Your score this week</div><div class="big-num tnum">${s.total}<small> pts</small></div></div>
      <button class="btn soft sm" data-a="score.info">How it works</button></div>
      <p class="muted sm" style="margin-top:8px">This is the score friends will compete on. It rewards consistency and personal improvement, not raw weight.</p></section>
    <section class="card notice"><div class="notice-ic">${icon('users', 22)}</div>
      <div class="card-title">Friends are not switched on yet</div>
      ${cloud.user
        ? `<p class="muted sm">You are signed in${cloud.profile ? ' as @' + esc(cloud.profile.username) : ''}, so you are ready. Adding friends is the next build step.</p>`
        : `<p class="muted sm">Friends need an account. Create one now so you are ready when friends are switched on.</p>
           <div class="btn-row"><button class="btn primary sm grow" data-a="au.open" data-m="up">Create account</button><button class="btn soft sm grow" data-a="au.open" data-m="in">Sign in</button></div>`}</section>
    <div class="sec-head"><h2>Coming with friends</h2></div>
    <div class="list">
      ${item('users', 'Add friends and groups', 'See each other\'s workouts, food and progress')}
      ${item('trophy', 'Weekly leaderboard', 'Ranked by the fair score above')}
      ${item('bolt', 'Challenges and head-to-head', 'Set a goal with a start and end date')}
      ${item('bell', 'Notifications', 'Friend activity, nudges and results')}
    </div>`;
}
