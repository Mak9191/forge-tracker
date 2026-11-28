// Accounts and sync (Supabase). The app keeps working from local storage;
// when signed in, each change is uploaded and other devices pull it down.
import { S, flush, hooks, resetAll } from './store.js';
import { A, bus, esc, icon, sheet, setSheet, sheetEl, closeSheet, closeAllSheets, confirmSheet, toast } from './ui.js';

// Both values are public by design: access is controlled by the database's row-level rules.
const SUPABASE_URL = 'https://kwsopuyhvtxyfzlkztim.supabase.co';
const SUPABASE_KEY = 'sb_publishable_vK_5aCSZFfh11Eo6W4iEpQ_9zYu7VYu';

// Data is uploaded in four sections so sharing with friends can be controlled per section.
const SECTIONS = {
  profile: ['profile', 'settings', 'targets', 'createdAt'],
  training: ['customExercises', 'routines', 'workouts', 'active'],
  food: ['foods', 'foodLog', 'water'],
  body: ['weights', 'measures'],
};

let sb = null, user = null, profile = null, status = 'off', timer = null, pushing = false, again = false;

export const cloud = {
  get user() { return user; },
  get profile() { return profile; },
  get ready() { return !!sb; },
  get sb() { return sb; },
};

// ---------- status ----------
export function statusText() {
  return { off: 'Not signed in', syncing: 'Syncing…', synced: 'Backed up', offline: 'Offline. Changes upload when you reconnect.', error: 'Sync problem. Will retry.' }[status];
}
function setStatus(s) {
  status = s;
  document.querySelectorAll('[data-sync]').forEach((el) => (el.textContent = statusText()));
}

// ---------- change tracking ----------
function hash(str) {
  let h = 5381;
  for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0;
  return h + ':' + str.length;
}
const pick = (sec) => Object.fromEntries(SECTIONS[sec].map((k) => [k, S[k]]));
const sig = (sec) => hash(JSON.stringify(pick(sec)));
/** Give every section that changed since the last look a new timestamp. */
function stamp() {
  for (const sec in SECTIONS) {
    const h = sig(sec);
    if (S.meta.hash[sec] !== h) {
      S.meta.hash[sec] = h;
      S.meta.ts[sec] = Date.now();
    }
  }
}
const dirty = () => Object.keys(SECTIONS).filter((s) => S.meta.ts[s] && S.meta.ts[s] !== S.meta.synced[s]);
const linked = () => user && S.meta.userId === user.id;

function schedule() {
  clearTimeout(timer);
  timer = setTimeout(push, 1500);
}

// ---------- upload / download ----------
async function push() {
  if (!linked()) return true;
  if (pushing) {
    again = true;
    return false;
  }
  stamp();
  const secs = dirty();
  if (!secs.length) {
    setStatus('synced');
    return true;
  }
  if (!navigator.onLine) {
    flush();
    setStatus('offline');
    return false;
  }
  pushing = true;
  setStatus('syncing');
  const rows = secs.map((sec) => ({ user_id: user.id, section: sec, data: pick(sec), client_ts: S.meta.ts[sec] }));
  let error;
  try {
    ({ error } = await sb.from('user_data').upsert(rows));
  } catch (e) {
    error = e;
  }
  pushing = false;
  if (error) {
    flush();
    setStatus(navigator.onLine ? 'error' : 'offline');
    return false;
  }
  rows.forEach((r) => (S.meta.synced[r.section] = r.client_ts));
  flush();
  setStatus('synced');
  if (again) {
    again = false;
    schedule();
  }
  return true;
}

async function pull() {
  if (!user || !navigator.onLine) return null;
  try {
    const { data, error } = await sb.from('user_data').select('section,data,client_ts').eq('user_id', user.id);
    return error ? null : data;
  } catch {
    return null;
  }
}

/** Take cloud sections that are newer than this device's copy (or all of them when forced). */
function apply(rows, force = false) {
  stamp();
  let changed = false;
  for (const r of rows) {
    const sec = r.section, ts = Number(r.client_ts);
    if (!SECTIONS[sec] || !r.data) continue;
    if (force || ts > (S.meta.ts[sec] || 0)) {
      for (const k of SECTIONS[sec]) if (k in r.data) S[k] = r.data[k];
      S.meta.hash[sec] = sig(sec);
      S.meta.ts[sec] = S.meta.synced[sec] = ts;
      changed = true;
    } else if (ts === S.meta.ts[sec]) {
      S.meta.synced[sec] = ts;
    }
  }
  if (changed) flush();
  return changed;
}

async function sync() {
  if (!linked()) return;
  const rows = await pull();
  if (!rows) return setStatus(navigator.onLine ? 'error' : 'offline');
  if (apply(rows)) bus.afterPull();
  await push();
}

// ---------- sign-in flow ----------
async function loadProfile() {
  try {
    let res = await sb.from('profiles').select('username,display_name,share_food,share_body').eq('id', user.id).maybeSingle();
    if (res.error) res = await sb.from('profiles').select('username,display_name').eq('id', user.id).maybeSingle();
    profile = res.data || null;
  } catch {
    profile = null;
  }
}

function chooseSource() {
  return new Promise((resolve) => {
    A['src.pick'] = ({ v }) => {
      closeSheet();
      resolve(v === 'cloud');
    };
    sheet(`<h2 class="sh-title">Which data do you want to keep?</h2>
      <p class="muted sm" style="margin:6px 0 18px">Your account already has saved data, and this device has its own. Only one can be kept.</p>
      <button class="btn primary block" data-a="src.pick" data-v="cloud">Use my account's data</button>
      <button class="btn soft block" data-a="src.pick" data-v="device" style="margin-top:8px">Keep this device's data</button>
      <p class="muted xs center" style="margin-top:12px">The other copy is replaced.</p>`);
  });
}

async function afterSignIn() {
  if (S.meta.userId && S.meta.userId !== user.id) resetAll(false); // another account's data was on this device
  setStatus('syncing');
  await loadProfile();
  const rows = await pull();
  if (!rows) {
    setStatus(navigator.onLine ? 'error' : 'offline');
    return bus.afterPull();
  }
  if (S.meta.userId !== user.id) {
    const localHas = S.workouts.length || S.routines.length || Object.keys(S.foodLog).length || S.weights.length > 1;
    let useCloud = rows.length > 0;
    if (rows.length && localHas) useCloud = await chooseSource();
    S.meta = { userId: user.id, ts: {}, synced: {}, hash: {} };
    if (useCloud) apply(rows, true);
    flush();
  } else {
    apply(rows);
  }
  await push();
  bus.afterPull();
  bus.signedIn && bus.signedIn();
  if (!profile) askUsername();
}

export async function init() {
  if (!window.supabase) return;
  sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
  hooks.onSave = () => user && schedule();
  addEventListener('online', sync);
  document.addEventListener('visibilitychange', () => (document.hidden ? push() : sync()));
  try {
    const { data } = await sb.auth.getSession();
    if (data && data.session) {
      user = data.session.user;
      await afterSignIn();
    }
  } catch {}
}

// ---------- auth sheets ----------
const au = { mode: 'in', busy: false };
function authHTML() {
  const up = au.mode === 'up';
  return `<h2 class="sh-title">${up ? 'Create your account' : 'Welcome back'}</h2>
    <p class="muted sm" style="margin:4px 0 14px">${up ? 'Free. Your data is backed up and follows you to any device.' : 'Sign in to load your data on this device.'}</p>
    <div class="seg wide" style="margin-bottom:14px"><button class="${up ? '' : 'on'}" data-a="au.mode" data-m="in">Sign in</button><button class="${up ? 'on' : ''}" data-a="au.mode" data-m="up">Create account</button></div>
    <label class="field"><span>Email</span><input class="input" id="au-email" type="email" autocomplete="email" inputmode="email" autocapitalize="off" placeholder="you@example.com"></label>
    <label class="field"><span>Password</span><input class="input" id="au-pass" type="password" autocomplete="${up ? 'new-password' : 'current-password'}" placeholder="${up ? 'At least 6 characters' : 'Your password'}"></label>
    <button class="btn primary block" data-a="au.submit" style="margin-top:6px">${up ? 'Create account' : 'Sign in'}</button>`;
}
A['au.open'] = ({ m }) => {
  if (!sb) return toast('Sync is unavailable right now. Check your connection and reload.');
  au.mode = m || 'up';
  sheet(authHTML());
};
A['au.mode'] = ({ m }) => {
  const el = sheetEl(), email = el.querySelector('#au-email').value;
  au.mode = m;
  setSheet(authHTML());
  sheetEl().querySelector('#au-email').value = email;
};
const friendly = (e) => {
  const m = (e && e.message) || '';
  if (/invalid login/i.test(m)) return 'Wrong email or password';
  if (/already registered/i.test(m)) return 'That email already has an account. Sign in instead.';
  if (/not confirmed/i.test(m)) return 'Confirm your email first. Check your inbox.';
  if (/rate limit|too many/i.test(m)) return 'Too many attempts. Wait a minute and try again.';
  if (/fetch|network/i.test(m)) return 'No connection. Try again when you are online.';
  return m || 'Something went wrong. Try again.';
};
A['au.submit'] = async (_, btn) => {
  if (au.busy) return;
  const el = sheetEl();
  const email = el.querySelector('#au-email').value.trim(), password = el.querySelector('#au-pass').value;
  if (!/^\S+@\S+\.\S+$/.test(email)) return toast('Enter a valid email');
  if (password.length < 6) return toast('Password needs at least 6 characters');
  au.busy = true;
  btn.disabled = true;
  let res;
  try {
    res = au.mode === 'up' ? await sb.auth.signUp({ email, password }) : await sb.auth.signInWithPassword({ email, password });
  } catch (e) {
    res = { error: e };
  }
  au.busy = false;
  btn.disabled = false;
  if (res.error) return toast(friendly(res.error));
  if (!res.data.session) {
    return setSheet(`<h2 class="sh-title">Check your email</h2><p class="muted" style="margin:8px 0 18px">We sent a confirmation link to <b class="tx">${esc(email)}</b>. Open it, then come back and sign in.</p>
      <button class="btn primary block" data-a="au.mode" data-m="in">Go to sign in</button>`);
  }
  user = res.data.session.user;
  closeAllSheets();
  toast(au.mode === 'up' ? 'Account created' : 'Signed in');
  await afterSignIn();
};

function askUsername() {
  sheet(`<h2 class="sh-title">Pick a username</h2><p class="muted sm" style="margin:4px 0 14px">Friends will find you by this name.</p>
    <label class="field"><span>Username</span><input class="input" id="un" autocapitalize="off" autocomplete="off" spellcheck="false" maxlength="20" placeholder="e.g. amaan_lifts"></label>
    <p class="muted xs" style="margin:-4px 2px 12px">3 to 20 characters: lowercase letters, numbers and underscores.</p>
    <button class="btn primary block" data-a="un.save">Save username</button>`);
}
A['un.open'] = askUsername;
A['un.save'] = async (_, btn) => {
  const username = sheetEl().querySelector('#un').value.trim().toLowerCase();
  if (!/^[a-z0-9_]{3,20}$/.test(username)) return toast('Use 3 to 20 lowercase letters, numbers or underscores');
  btn.disabled = true;
  let error;
  try {
    ({ error } = await sb.from('profiles').insert({ id: user.id, username, display_name: S.profile.name || username }));
  } catch (e) {
    error = e;
  }
  btn.disabled = false;
  if (error) return toast(error.code === '23505' ? 'That username is taken' : friendly(error));
  profile = { username, display_name: S.profile.name || username, share_food: true, share_body: true };
  closeSheet();
  toast(`You are @${username}`);
  bus.refresh();
};

A['au.out'] = () =>
  confirmSheet({
    title: 'Sign out?', text: 'Your data stays saved in your account. It is removed from this device until you sign in again.', yes: 'Sign out',
    onYes: async () => {
      clearTimeout(timer);
      const ok = await push();
      if (!ok && dirty().length) return toast('Some changes are not uploaded yet. Go online and try again.');
      try { await sb.auth.signOut(); } catch {}
      user = profile = null;
      bus.signedOut && bus.signedOut();
      resetAll(false);
      setStatus('off');
      bus.go('welcome');
    },
  });

// ---------- privacy ----------
A['pv.toggle'] = async ({ k }) => {
  if (!profile) return;
  const next = !profile[k];
  profile[k] = next;
  bus.refresh();
  let error;
  try {
    ({ error } = await sb.from('profiles').update({ [k]: next }).eq('id', user.id));
  } catch (e) {
    error = e;
  }
  if (error) {
    profile[k] = !next;
    bus.refresh();
    toast('Could not save. Check your connection.');
  }
};
/** Keep the public display name in step with the name set in the app. */
export async function syncDisplayName() {
  if (!profile || !S.profile.name || profile.display_name === S.profile.name) return;
  profile.display_name = S.profile.name;
  try { await sb.from('profiles').update({ display_name: S.profile.name }).eq('id', user.id); } catch {}
}

// ---------- account card (Me tab) ----------
export function accountCard() {
  if (!user) {
    return `<section class="card notice"><div class="notice-ic">${icon('upload', 22)}</div>
      <div class="card-title">Back up and sync</div>
      <p class="muted sm">Create a free account to keep your data safe and use it on any device. It is also needed to add friends.</p>
      <div class="btn-row"><button class="btn primary sm grow" data-a="au.open" data-m="up">Create account</button><button class="btn soft sm grow" data-a="au.open" data-m="in">Sign in</button></div></section>`;
  }
  return `<div class="list" style="margin-bottom:12px">
    <div class="row">${icon('user', 20)}<div class="row-main"><div class="row-title">${profile ? '@' + esc(profile.username) : 'Signed in'}</div><div class="row-sub">${esc(user.email || '')}</div></div></div>
    ${profile ? '' : `<button class="row tap accent-text" data-a="un.open">${icon('plus', 20)}<div class="row-main"><div class="row-title">Pick a username</div></div></button>`}
    <div class="row">${icon('upload', 20)}<div class="row-main"><div class="row-title">Cloud backup</div><div class="row-sub" data-sync>${statusText()}</div></div></div>
    <button class="row tap" data-a="au.out">${icon('left', 20)}<div class="row-main"><div class="row-title">Sign out</div></div></button>
  </div>
  ${profile ? `<div class="list" style="margin-bottom:12px">
    <div class="row">${icon('food', 20)}<div class="row-main"><div class="row-title">Share food diary with friends</div><div class="row-sub">Calories and macros</div></div><button class="switch${profile.share_food ? ' on' : ''}" data-a="pv.toggle" data-k="share_food" role="switch" aria-checked="${!!profile.share_food}"><i></i></button></div>
    <div class="row">${icon('scale', 20)}<div class="row-main"><div class="row-title">Share body weight with friends</div><div class="row-sub">Weight and measurements</div></div><button class="switch${profile.share_body ? ' on' : ''}" data-a="pv.toggle" data-k="share_body" role="switch" aria-checked="${!!profile.share_body}"><i></i></button></div>
  </div>` : ''}`;
}
