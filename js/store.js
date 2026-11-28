// App state, saved to this device's local storage.
// Kept in one object so a cloud sync layer can replace load/save later.

const KEY = 'forge.v1';

const freshMeta = () => ({ userId: null, ts: {}, synced: {}, hash: {} });

const defaults = () => ({
  v: 1,
  createdAt: Date.now(),
  profile: { name: '', sex: 'm', age: 25, height: 175, activity: 1.4, goal: 'maintain' },
  settings: { unit: 'kg', rest: 90, theme: 'dark', waterGoal: 2500, sound: true, notify: false, onboarded: false },
  targets: { kcal: 2200, p: 140, c: 250, f: 70 },
  customExercises: [],
  routines: [],
  workouts: [],   // finished workouts, oldest first
  active: null,   // workout in progress
  foods: [],      // foods the user created or saved
  foodLog: {},    // 'YYYY-MM-DD' -> entries
  weights: [],    // { d: 'YYYY-MM-DD', kg }
  measures: [],   // { d, site, cm }
  water: {},      // 'YYYY-MM-DD' -> ml
  meta: freshMeta(), // sync bookkeeping for this device; never uploaded
});

export const blank = () => defaults();

function hydrate(raw) {
  const d = defaults();
  if (!raw || raw.v !== 1) return d;
  const out = { ...d, ...raw };
  for (const k of ['profile', 'settings', 'targets', 'meta']) out[k] = { ...d[k], ...(raw[k] || {}) };
  return out;
}

function load() {
  try {
    return hydrate(JSON.parse(localStorage.getItem(KEY)));
  } catch {
    return defaults();
  }
}

export const S = load();

let timer = null;
export function flush() {
  clearTimeout(timer);
  timer = null;
  try {
    localStorage.setItem(KEY, JSON.stringify(S));
  } catch (e) {
    console.error('Could not save', e);
  }
}
/** Set by cloud.js so every change is also queued for upload. */
export const hooks = { onSave: null };
export function save() {
  hooks.onSave && hooks.onSave();
  if (timer) return;
  timer = setTimeout(flush, 200);
}
addEventListener('pagehide', flush);
document.addEventListener('visibilitychange', () => document.hidden && flush());

/** Replace all data. A signed-in device stays linked to its account, and the new data is uploaded. */
export function replaceAll(raw, keepAccount = true) {
  const userId = keepAccount ? S.meta.userId : null;
  const next = hydrate(raw);
  next.meta = { ...freshMeta(), userId };
  for (const k of Object.keys(S)) delete S[k];
  Object.assign(S, next);
  flush();
  hooks.onSave && hooks.onSave();
}
export function resetAll(keepAccount = true) {
  replaceAll(null, keepAccount);
}
export function exportJSON() {
  return JSON.stringify(S, null, 2);
}

// ---------- small helpers ----------
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

export function dkey(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
export function parseKey(k) {
  const [y, m, d] = k.split('-').map(Number);
  return new Date(y, m - 1, d);
}
export function addDays(k, n) {
  const d = parseKey(k);
  d.setDate(d.getDate() + n);
  return dkey(d);
}
export const today = () => dkey();

const LB = 2.2046226;
export const unit = () => S.settings.unit;
const trim = (n, dp) => String(Number(n.toFixed(dp)));
/** kg -> number string in the user's unit */
export function showW(kg, dp = 2) {
  if (kg == null || isNaN(kg)) return '';
  return S.settings.unit === 'kg' ? trim(kg, dp) : trim(kg * LB, Math.min(dp, 1));
}
/** user's unit -> kg */
export function toKg(v) {
  const n = parseFloat(v);
  if (isNaN(n)) return null;
  return S.settings.unit === 'kg' ? n : n / LB;
}
