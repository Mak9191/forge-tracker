// App shell: routing, tab bar, event delegation, theme, onboarding.
import { S, save, today, toKg } from './store.js';
import { A, bus, esc, icon, resetCharts, closeAllSheets, toast } from './ui.js';
import { targetsFromProfile } from './calc.js';
import * as todayV from './views/today.js';
import * as trainV from './views/train.js';
import * as workoutV from './views/workout.js';
import * as foodV from './views/food.js';
import * as friendsV from './views/friends.js';
import * as meV from './views/me.js';
import { init as cloudInit } from './cloud.js';

const TABS = [
  ['today', 'Today', 'home'],
  ['train', 'Train', 'dumbbell'],
  ['food', 'Food', 'food'],
  ['friends', 'Friends', 'users'],
  ['me', 'Me', 'user'],
];
const VIEWS = { today: todayV, train: trainV, workout: workoutV, food: foodV, friends: friendsV, me: meV, welcome: { view: welcomeView } };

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
  $tabs.innerHTML = TABS.map(([id, label, ic]) =>
    `<button class="tab${route === id ? ' on' : ''}" data-a="go" data-to="${id}" aria-current="${route === id ? 'page' : 'false'}">${icon(ic, 22)}<span>${label}</span>${(id === 'train' && S.active) || (id === 'friends' && friendsV.pendingCount()) ? '<i class="tab-dot"></i>' : ''}</button>`).join('');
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
  if (to === 'food' && route !== 'food') foodV.setDay(today());
  const changed = to !== route;
  route = to;
  render(changed);
  if (changed) $view.scrollTop = 0;
};
A.go = ({ to }) => bus.go(to);
bus.friendsChanged = () => (route === 'friends' ? render(false) : drawTabs());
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

// ---------- onboarding ----------
const wz = { name: '', unit: 'kg', sex: 'm', goal: 'maintain', age: '', height: '', weight: '', activity: 1.4 };
function welcomeView() {
  const seg = (key, opts) => `<div class="seg wide">${opts.map(([v, l]) => `<button class="${String(wz[key]) === String(v) ? 'on' : ''}" data-a="wz.set" data-k="${key}" data-v="${v}">${l}</button>`).join('')}</div>`;
  const f = (key, label, mode, ph) => `<label class="field"><span>${label}</span><input class="input" data-in="wz.in" data-k="${key}" value="${esc(wz[key])}" inputmode="${mode}" placeholder="${ph}"></label>`;
  return `<div class="welcome">
    <div class="brand"><span class="logo">${icon('dumbbell', 26, 2)}</span></div>
    <h1>Welcome to Forge</h1>
    <p class="muted">Training, nutrition and progress in one place. A few details set your starting targets.</p>
    <label class="field"><span>Your name</span><input class="input" data-in="wz.in" data-k="name" value="${esc(wz.name)}" placeholder="Name" maxlength="30" autocomplete="given-name"></label>
    <div class="field"><span>Units</span>${seg('unit', [['kg', 'Kilograms'], ['lb', 'Pounds']])}</div>
    <div class="field"><span>Sex</span>${seg('sex', [['m', 'Male'], ['f', 'Female']])}</div>
    <div class="grid3">${f('age', 'Age', 'numeric', '25')}${f('height', 'Height, cm', 'numeric', '175')}${f('weight', `Weight, ${wz.unit}`, 'decimal', wz.unit === 'kg' ? '70' : '155')}</div>
    <div class="field"><span>Activity</span>${seg('activity', [[1.2, 'Low'], [1.4, 'Light'], [1.55, 'Active'], [1.75, 'High']])}</div>
    <div class="field"><span>Goal</span>${seg('goal', [['lose', 'Lose fat'], ['maintain', 'Maintain'], ['gain', 'Build muscle']])}</div>
    <button class="btn primary block lg" data-a="wz.go">Get started</button>
    <button class="btn ghost block" data-a="wz.skip" style="margin-top:6px">Skip for now</button>
    <button class="btn ghost block accent-text" data-a="au.open" data-m="in">I already have an account</button>
  </div>`;
}
A['wz.in'] = ({ k }, el) => (wz[k] = el.value);
A['wz.set'] = ({ k, v }) => {
  wz[k] = k === 'activity' ? Number(v) : v;
  render(false);
};
function finishWelcome() {
  S.settings.onboarded = true;
  save();
  bus.go('today');
}
A['wz.skip'] = finishWelcome;
A['wz.go'] = () => {
  S.profile.name = wz.name.trim();
  S.settings.unit = wz.unit;
  const age = parseInt(wz.age, 10), height = parseInt(wz.height, 10), kg = toKg(wz.weight);
  if (age && height && kg) {
    Object.assign(S.profile, { sex: wz.sex, age, height, activity: wz.activity, goal: wz.goal });
    S.targets = targetsFromProfile(S.profile, kg);
    S.weights.push({ d: today(), kg });
  } else if (wz.age || wz.height || wz.weight) {
    return toast('Fill in age, height and weight, or skip');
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
