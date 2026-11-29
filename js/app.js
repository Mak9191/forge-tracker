// App shell: routing, tab bar, event delegation, theme, onboarding.
import { S, save, today, toKg } from './store.js';
import { A, bus, esc, icon, resetCharts, closeAllSheets, toast } from './ui.js';
import { targetsFromProfile, macroFromTargets } from './calc.js';
import './views/targets.js';
import './views/calendar.js';
import * as todayV from './views/today.js';
import * as trainV from './views/train.js';
import * as workoutV from './views/workout.js';
import * as foodV from './views/food.js';
import * as friendsV from './views/friends.js';
import * as meV from './views/me.js';
import * as feedV from './views/feed.js';
import * as rankV from './views/rank.js';
import * as chalV from './views/challenges.js';
import { refreshProfile } from './views/profile.js';
import { init as cloudInit } from './cloud.js';

// Two worlds: "My space" for your own training and food, and "Friend Verse" for everything about friends.
const TABS_ME = [['today', 'Home', 'home'], ['train', 'Train', 'dumbbell'], ['food', 'Food', 'food'], ['me', 'Me', 'user']];
const TABS_VERSE = [['v-feed', 'Feed', 'feed'], ['v-rank', 'Ranking', 'trophy'], ['v-chal', 'Challenges', 'flag'], ['v-people', 'Friends', 'users']];
const VIEWS = { today: todayV, train: trainV, workout: workoutV, food: foodV, me: meV, welcome: { view: welcomeView }, 'v-feed': feedV, 'v-rank': rankV, 'v-chal': chalV, 'v-people': friendsV };
const inVerse = (r) => r.startsWith('v-');
const last = { me: 'today', verse: 'v-feed' };

let route = S.settings.onboarded ? 'today' : 'welcome';
const $view = document.getElementById('view');
const $tabs = document.getElementById('tabs');

function applyTheme() {
  const t = S.settings.theme;
  const dark = t === 'dark' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name=theme-color]').content = dark ? '#0b0b0c' : '#f4f4f1';
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);

function drawTabs() {
  const hide = route === 'workout' || route === 'welcome';
  $tabs.hidden = hide;
  document.body.classList.toggle('no-tabs', hide);
  // a workout in progress stays one tap away on every screen
  const mini = S.active && !hide;
  document.body.classList.toggle('has-mini', !!mini);
  document.getElementById('mini').innerHTML = mini
    ? `<button class="mini" data-a="go" data-to="workout"><span class="live-dot"></span><span class="row-main"><b>${esc(S.active.name)}</b><span class="muted xs">Workout in progress · <span class="tnum" data-elapsed></span></span></span><span class="btn primary sm">Resume</span></button>`
    : '';
  const verse = inVerse(route);
  document.body.classList.toggle('verse', verse);
  const invites = friendsV.V.challenges.filter((c) => c.members.some((m) => m.id === friendsV.myId() && !m.joined)).length;
  const news = friendsV.pendingCount() + friendsV.unread() + invites;
  const tabs = (verse ? TABS_VERSE : TABS_ME).map(([id, label, ic]) =>
    `<button class="tab${route === id ? ' on' : ''}" data-a="go" data-to="${id}" aria-current="${route === id ? 'page' : 'false'}">${icon(ic, 22)}<span>${label}</span>${(id === 'train' && S.active) || (id === 'v-people' && friendsV.pendingCount()) || (id === 'v-chal' && invites) ? '<i class="tab-dot"></i>' : ''}</button>`).join('');
  const swap = verse
    ? `<button class="tab swap" data-a="verse.exit" aria-label="Back to My space">${icon('user', 20)}<span>My space</span></button>`
    : `<button class="tab swap" data-a="verse.enter" aria-label="Open Friend Verse${news ? `, ${news} new` : ''}">${icon('planet', 20)}<span>Friend Verse</span>${news ? `<i class="tab-count">${news > 9 ? '9+' : news}</i>` : ''}</button>`;
  $tabs.innerHTML = tabs + swap;
}

function render(animate) {
  if (route === 'workout' && !S.active) route = 'train';
  resetCharts();
  applyTheme();
  $view.innerHTML = `<div class="page${animate ? ' enter' : ''}" data-route="${route}">${VIEWS[route].view()}</div>`;
  drawTabs();
  workoutV.tick();
}

bus.refresh = () => render(false);
bus.go = (to) => {
  if (to === 'friends') to = 'v-people';
  if (to === 'food' && route !== 'food') foodV.setDay(today());
  const changed = to !== route;
  // crossing between the two worlds gets its own transition
  if (VIEWS[to] && to !== 'workout' && to !== 'welcome' && route !== 'welcome' && inVerse(to) !== inVerse(route)) {
    const app = document.getElementById('app');
    app.classList.remove('warp');
    void app.offsetWidth;
    app.classList.add('warp');
  }
  if (to !== 'workout' && to !== 'welcome') last[inVerse(to) ? 'verse' : 'me'] = to;
  route = to;
  render(changed);
  if (changed) $view.scrollTop = 0;
};
A.go = ({ to }) => bus.go(to);
A['verse.enter'] = () => bus.go(last.verse);
A['verse.exit'] = () => bus.go(last.me);
bus.friendsChanged = () => {
  inVerse(route) || route === 'today' ? render(false) : drawTabs();
  refreshProfile();
};
bus.signedIn = () => friendsV.loadFriends(true);
bus.signedOut = () => friendsV.resetFriends();
// after cloud data lands on this device
bus.afterPull = () => {
  if (route === 'welcome' && S.settings.onboarded) return bus.go('today');
  if (route !== 'welcome' && !S.settings.onboarded) return bus.go('welcome');
  // do not redraw under someone typing in the live workout
  if (route === 'workout' && document.activeElement && document.activeElement.matches('input')) return;
  render(false);
};

// ---------- event delegation ----------
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-a]');
  if (!el || el.disabled) return;
  const fn = A[el.dataset.a];
  if (fn) fn(el.dataset, el, e);
});
document.addEventListener('input', (e) => {
  const el = e.target.closest('[data-in]');
  if (el && A[el.dataset.in]) A[el.dataset.in](el.dataset, el, e);
});
document.addEventListener('change', (e) => {
  const el = e.target.closest('[data-ch]');
  if (el && A[el.dataset.ch]) A[el.dataset.ch](el.dataset, el, e);
});
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  const el = e.target.closest('[role=button][data-a]');
  if (el) {
    e.preventDefault();
    el.click();
  }
});
// select the number when a set field is focused, so typing replaces it
document.addEventListener('focusin', (e) => {
  if (e.target.matches && e.target.matches('.set-in, .stepper input')) e.target.select();
});

// ---------- onboarding (three short steps) ----------
const wz = { step: 0, name: '', unit: 'kg', sex: 'm', goal: 'maintain', age: '', height: '', weight: '', activity: 1.4 };
const GOALS = [['lose', 'Lose fat', 'Eat a little less than you burn'], ['maintain', 'Stay the same', 'Keep your current weight'], ['gain', 'Build muscle', 'Eat a little more to grow']];
const ACTIVITY = [[1.2, 'Mostly sitting', 'Desk job, little exercise'], [1.4, 'Lightly active', 'On your feet part of the day'], [1.55, 'Active', 'Training 3 to 5 days a week'], [1.75, 'Very active', 'Physical job or daily training']];
function wzTargets() {
  const age = parseInt(wz.age, 10), height = parseInt(wz.height, 10), kg = toKg(wz.weight);
  if (!(age && height && kg)) return null;
  return { kg, profile: { sex: wz.sex, age, height, activity: wz.activity, goal: wz.goal }, t: targetsFromProfile({ sex: wz.sex, age, height, activity: wz.activity, goal: wz.goal }, kg) };
}
function welcomeView() {
  const seg = (key, opts) => `<div class="seg wide">${opts.map(([v, l]) => `<button class="${String(wz[key]) === String(v) ? 'on' : ''}" data-a="wz.set" data-k="${key}" data-v="${v}">${l}</button>`).join('')}</div>`;
  const f = (key, label, mode, ph) => `<label class="field"><span>${label}</span><input class="input" data-in="wz.in" data-k="${key}" value="${esc(wz[key])}" inputmode="${mode}" placeholder="${ph}"></label>`;
  const opts = (key, list) => `<div class="opts">${list.map(([v, title, text]) => `<button class="opt${String(wz[key]) === String(v) ? ' on' : ''}" data-a="wz.set" data-k="${key}" data-v="${v}" aria-pressed="${String(wz[key]) === String(v)}"><span class="opt-main"><b>${title}</b><span>${text}</span></span><i class="opt-mark">${icon('check', 14, 2.6)}</i></button>`).join('')}</div>`;
  const dots = `<div class="wz-top"><div class="wz-dots">${[0, 1, 2].map((i) => `<i class="${i <= wz.step ? 'on' : ''}"></i>`).join('')}</div><button class="link muted-link" data-a="wz.skip">Skip setup</button></div>`;
  let body;
  if (wz.step === 0) {
    body = `<div class="brand"><span class="logo">${icon('dumbbell', 26, 2)}</span></div>
      <h1>Welcome to Forge</h1>
      <p class="muted">Log your workouts and your food in one app, see your progress, and compete with friends.</p>
      <label class="field"><span>What should we call you?</span><input class="input" data-in="wz.in" data-k="name" value="${esc(wz.name)}" placeholder="Your name" maxlength="30" autocomplete="given-name"></label>
      <div class="field"><span>Which units do you use?</span>${seg('unit', [['kg', 'Kilograms'], ['lb', 'Pounds']])}</div>
      <button class="btn primary block lg" data-a="wz.next">Continue</button>
      <button class="btn ghost block" data-a="au.open" data-m="in" style="margin-top:6px">I already have an account</button>`;
  } else if (wz.step === 1) {
    body = `<h1>About you</h1>
      <p class="muted">These four numbers are used once, to estimate how many calories you need each day.</p>
      <div class="field"><span>Sex</span>${seg('sex', [['m', 'Male'], ['f', 'Female']])}</div>
      <div class="grid3">${f('age', 'Age', 'numeric', '25')}${f('height', 'Height, cm', 'numeric', '175')}${f('weight', `Weight, ${wz.unit}`, 'decimal', wz.unit === 'kg' ? '70' : '155')}</div>
      <button class="btn primary block lg" data-a="wz.next">Continue</button>
      <button class="btn ghost block" data-a="wz.back" style="margin-top:6px">Back</button>`;
  } else {
    const r = wzTargets();
    body = `<h1>Your goal</h1>
      <p class="muted">This sets your daily calories and protein. You can change it any time.</p>
      <div class="field"><span>What do you want to do?</span>${opts('goal', GOALS)}</div>
      <div class="field"><span>How active is your normal day?</span>${opts('activity', ACTIVITY)}</div>
      ${r ? `<div class="card flat plan"><div class="card-label">Your daily target</div><div class="big-num tnum">${r.t.kcal.toLocaleString('en-US')}<small> kcal</small></div>
        <div class="muted sm tnum">Protein ${r.t.p} g · Carbs ${r.t.c} g · Fat ${r.t.f} g</div></div>` : ''}
      <button class="btn primary block lg" data-a="wz.go">Start using Forge</button>
      <button class="btn ghost block" data-a="wz.back" style="margin-top:6px">Back</button>`;
  }
  return `<div class="welcome">${dots}${body}</div>`;
}
A['wz.in'] = ({ k }, el) => (wz[k] = el.value);
A['wz.set'] = ({ k, v }) => {
  wz[k] = k === 'activity' ? Number(v) : v;
  render(false);
};
A['wz.back'] = () => {
  wz.step = Math.max(0, wz.step - 1);
  render(true);
  $view.scrollTop = 0;
};
A['wz.next'] = () => {
  if (wz.step === 1 && !wzTargets()) return toast('Enter your age, height and weight');
  wz.step++;
  render(true);
  $view.scrollTop = 0;
};
function finishWelcome() {
  S.settings.onboarded = true;
  wz.step = 0;
  save();
  bus.go('today');
}
A['wz.skip'] = () => {
  S.profile.name = wz.name.trim();
  S.settings.unit = wz.unit;
  finishWelcome();
};
A['wz.go'] = () => {
  S.profile.name = wz.name.trim();
  S.settings.unit = wz.unit;
  const r = wzTargets();
  if (r) {
    Object.assign(S.profile, r.profile);
    S.targets = r.t;
    S.weights.push({ d: today(), kg: r.kg });
    S.settings.macro = macroFromTargets(r.kg);
  }
  finishWelcome();
};

// ---------- start ----------
setInterval(workoutV.tick, 500);
addEventListener('popstate', closeAllSheets);
render(true);
cloudInit();
// refresh friends when the app comes back to the front
document.addEventListener('visibilitychange', () => !document.hidden && friendsV.loadFriends());

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
