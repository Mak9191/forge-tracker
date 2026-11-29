// Me tab: progress charts, records, body measurements and settings.
import { S, save, flush, today, parseKey, addDays, showW, toKg, unit, dkey, exportJSON, replaceAll, resetAll } from '../store.js';
import { A, bus, esc, icon, sheet, sheetEl, closeSheet, confirmSheet, toast, num, lineChart, barChart, shortDate } from '../ui.js';
import { cloud, accountCard, syncDisplayName } from '../cloud.js';
import { thumb } from '../pics.js';
import { streak, weekStart, workoutVolume, latestWeight, adaptive, targetsFromProfile, bests, exById } from '../calc.js';

let range = 90;
let tab = 'progress';
A['me.tab'] = ({ t }) => {
  tab = t;
  bus.refresh();
};
const SITES = ['Waist', 'Chest', 'Arms', 'Thighs', 'Hips', 'Neck'];

// ---------- body weight ----------
export function logWeight() {
  const last = latestWeight();
  sheet(`<h2 class="sh-title">Log body weight</h2>
    <div class="grid2" style="margin-top:12px">
      <label class="field"><span>Weight, ${unit()}</span><input class="input" id="wt-v" inputmode="decimal" placeholder="${last ? showW(last, 1) : '0'}"></label>
      <label class="field"><span>Date</span><input class="input" id="wt-d" type="date" value="${today()}" max="${today()}"></label></div>
    <button class="btn primary block" data-a="wt.save" style="margin-top:14px">Save</button>`);
}
A['wt.log'] = logWeight;
A['wt.save'] = () => {
  const el = sheetEl(), kg = toKg(el.querySelector('#wt-v').value), d = el.querySelector('#wt-d').value || today();
  if (!kg || kg < 20 || kg > 400) return toast('Enter a valid weight');
  S.weights = S.weights.filter((w) => w.d !== d);
  S.weights.push({ d, kg });
  S.weights.sort((a, b) => (a.d < b.d ? -1 : 1));
  save();
  closeSheet();
  bus.refresh();
};
A['me.range'] = ({ r }) => {
  range = Number(r);
  bus.refresh();
};

// ---------- measurements ----------
A['ms.add'] = () =>
  sheet(`<h2 class="sh-title">Add measurement</h2>
    <div class="grid2" style="margin-top:12px">
      <label class="field"><span>Body part</span><select class="input" id="ms-site">${SITES.map((s) => `<option>${s}</option>`).join('')}</select></label>
      <label class="field"><span>Size, cm</span><input class="input" id="ms-v" inputmode="decimal" placeholder="0"></label></div>
    <button class="btn primary block" data-a="ms.save" style="margin-top:14px">Save</button>`);
A['ms.save'] = () => {
  const el = sheetEl(), cm = parseFloat(el.querySelector('#ms-v').value);
  if (!(cm > 0)) return toast('Enter a size');
  S.measures.push({ d: today(), site: el.querySelector('#ms-site').value, cm });
  save();
  closeSheet();
  bus.refresh();
};

// ---------- profile and targets ----------
A['me.name'] = () =>
  sheet(`<h2 class="sh-title">Your name</h2><label class="field" style="margin-top:12px"><span>Name</span><input class="input" id="nm" value="${esc(S.profile.name)}" maxlength="30" placeholder="Your name"></label>
    <button class="btn primary block" data-a="me.name.save" style="margin-top:14px">Save</button>`);
A['me.name.save'] = () => {
  S.profile.name = sheetEl().querySelector('#nm').value.trim();
  save();
  syncDisplayName();
  closeSheet();
  bus.refresh();
};

const targetsHTML = () => {
  const T = S.targets;
  const f = (id, label, v) => `<label class="field"><span>${label}</span><input class="input" id="${id}" inputmode="numeric" value="${v}"></label>`;
  return `<h2 class="sh-title">Daily targets</h2>
    <div class="grid2" style="margin-top:12px">${f('tg-kcal', 'Calories', T.kcal)}${f('tg-p', 'Protein, g', T.p)}${f('tg-c', 'Carbs, g', T.c)}${f('tg-f', 'Fat, g', T.f)}</div>
    <button class="btn primary block" data-a="tg.save" style="margin-top:14px">Save targets</button>
    <button class="btn ghost block" data-a="tg.calc" style="margin-top:8px">Work them out from my body stats</button>`;
};
A['set.targets'] = () => sheet(targetsHTML());
A['tg.save'] = () => {
  const el = sheetEl(), v = (id) => Math.max(0, Math.round(parseFloat(el.querySelector(id).value) || 0));
  const t = { kcal: v('#tg-kcal'), p: v('#tg-p'), c: v('#tg-c'), f: v('#tg-f') };
  if (t.kcal < 800) return toast('Calories look too low');
  S.targets = t;
  save();
  closeSheet();
  bus.refresh();
  toast('Targets updated');
};
A['tg.calc'] = () => {
  const p = S.profile, w = latestWeight();
  const opt = (v, label, cur) => `<option value="${v}"${String(cur) === String(v) ? ' selected' : ''}>${label}</option>`;
  sheet(`<h2 class="sh-title">Body stats</h2><p class="muted sm" style="margin:4px 0 12px">Used once to estimate a starting point. You can edit the result.</p>
    <div class="grid2">
      <label class="field"><span>Sex</span><select class="input" id="pf-sex">${opt('m', 'Male', p.sex)}${opt('f', 'Female', p.sex)}</select></label>
      <label class="field"><span>Age</span><input class="input" id="pf-age" inputmode="numeric" value="${p.age}"></label>
      <label class="field"><span>Height, cm</span><input class="input" id="pf-h" inputmode="numeric" value="${p.height}"></label>
      <label class="field"><span>Weight, ${unit()}</span><input class="input" id="pf-w" inputmode="decimal" value="${w ? showW(w, 1) : ''}"></label></div>
    <label class="field"><span>Activity</span><select class="input" id="pf-act">${opt(1.2, 'Mostly sitting', p.activity)}${opt(1.4, 'Lightly active', p.activity)}${opt(1.55, 'Active, training 3 to 5 days', p.activity)}${opt(1.75, 'Very active', p.activity)}</select></label>
    <label class="field"><span>Goal</span><select class="input" id="pf-goal">${opt('lose', 'Lose fat', p.goal)}${opt('maintain', 'Maintain', p.goal)}${opt('gain', 'Build muscle', p.goal)}</select></label>
    <button class="btn primary block" data-a="tg.apply" style="margin-top:14px">Calculate targets</button>`, { tall: true });
};
A['tg.apply'] = () => {
  const el = sheetEl(), q = (id) => el.querySelector(id).value;
  const kg = toKg(q('#pf-w'));
  if (!kg) return toast('Enter your weight');
  Object.assign(S.profile, { sex: q('#pf-sex'), age: parseInt(q('#pf-age'), 10) || 25, height: parseInt(q('#pf-h'), 10) || 175, activity: Number(q('#pf-act')), goal: q('#pf-goal') });
  S.targets = targetsFromProfile(S.profile, kg);
  if (!S.weights.some((w) => w.d === today())) S.weights.push({ d: today(), kg });
  save();
  closeSheet();
  closeSheet();
  bus.refresh();
  toast(`Target set to ${num(S.targets.kcal)} kcal`);
};
A['tg.adapt'] = ({ kcal }) => {
  S.targets.kcal = Number(kcal);
  save();
  bus.refresh();
  toast('Calorie target updated');
};

// ---------- settings ----------
A['set.sel'] = ({ k }, el) => {
  const v = el.value;
  S.settings[k] = ['rest', 'waterGoal'].includes(k) ? Number(v) : v;
  save();
  bus.refresh();
};
A['set.toggle'] = async ({ k }) => {
  if (k === 'notify' && !S.settings.notify) {
    if (!('Notification' in window)) return toast('Notifications are not supported in this browser');
    const p = await Notification.requestPermission();
    if (p !== 'granted') return toast('Notifications are blocked in your browser settings');
  }
  S.settings[k] = !S.settings[k];
  save();
  bus.refresh();
};
A['set.export'] = () => {
  flush();
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([exportJSON()], { type: 'application/json' }));
  a.download = `forge-backup-${today()}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  toast('Backup downloaded');
};
A['set.import'] = () => document.getElementById('import-file').click();
A['set.import.file'] = (_, el) => {
  const file = el.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    let data;
    try { data = JSON.parse(reader.result); } catch { data = null; }
    el.value = '';
    if (!data || data.v !== 1 || !Array.isArray(data.workouts)) return toast('That file is not a Forge backup');
    confirmSheet({
      title: 'Replace all data?', text: 'Everything on this device will be replaced by the backup.', yes: 'Replace', danger: true,
      onYes: () => {
        replaceAll(data);
        bus.go('today');
        toast('Backup restored');
      },
    });
  };
  reader.readAsText(file);
};
A['set.reset'] = () =>
  confirmSheet({
    title: 'Erase everything?', text: cloud.user ? 'All workouts, food logs and settings will be deleted from this device and from your account. This cannot be undone.' : 'All workouts, food logs and settings on this device will be deleted. This cannot be undone.', yes: 'Erase all data', danger: true,
    onYes: () => {
      resetAll();
      bus.go('welcome');
    },
  });

// ---------- view ----------
export function view() {
  const u = unit(), now = today();
  const totalVol = S.workouts.reduce((n, w) => n + workoutVolume(w), 0);
  const ws = weekStart(now);
  const thisWeek = S.workouts.filter((w) => dkey(new Date(w.start)) >= ws).length;
  const stat = (v, label) => `<div class="stat"><div class="stat-val tnum">${v}</div><div class="stat-label">${label}</div></div>`;

  // weight
  const from = range ? addDays(now, -range) : '0';
  const wpts = S.weights.filter((w) => w.d >= from).map((w) => ({ t: parseKey(w.d).getTime(), y: Number(showW(w.kg, 1)) }));
  const lw = latestWeight();
  const first = S.weights.find((w) => w.d >= from);
  const delta = lw && first && S.weights.length > 1 ? Number(showW(lw, 1)) - Number(showW(first.kg, 1)) : null;

  // workouts per week, last 8 weeks
  const bars = Array.from({ length: 8 }, (_, i) => {
    const start = addDays(ws, -7 * (7 - i)), end = addDays(start, 7);
    const v = S.workouts.filter((w) => { const k = dkey(new Date(w.start)); return k >= start && k < end; }).length;
    const d = parseKey(start);
    return { label: shortDate(d), v, tip: `Week of ${shortDate(d)}: ${v} ${v === 1 ? 'workout' : 'workouts'}` };
  });

  // top lifts
  const freq = new Map();
  for (const w of S.workouts) for (const e of w.exercises) freq.set(e.exId, (freq.get(e.exId) || 0) + 1);
  const lifts = [...freq.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([id]) => {
    const b = bests(id);
    return `<button class="row tap" data-a="ex.show" data-id="${esc(id)}">${thumb(id)}<div class="row-main"><div class="row-title">${esc(exById(id).name)}</div>
      <div class="row-sub tnum">Est. 1RM ${showW(b.orm, 1)} ${u}</div></div><b class="tnum">${showW(b.weight)} ${u}</b>${icon('chev', 16)}</button>`;
  }).join('');

  // adaptive calories
  const ad = adaptive();
  const adapt = ad.ready
    ? `<div class="stats three" style="margin:12px 0">${stat(num(ad.burn), 'Daily burn')}${stat(num(ad.intake), 'Avg eaten')}${stat((ad.perWeek > 0 ? '+' : '') + num(ad.perWeek * (u === 'kg' ? 1 : 2.2046), 2), `${u} / week`)}</div>
       ${Math.abs(ad.suggested - S.targets.kcal) >= 50 ? `<button class="btn soft block" data-a="tg.adapt" data-kcal="${ad.suggested}">Update target to ${num(ad.suggested)} kcal</button>` : `<p class="muted sm">Your calorie target already matches your goal.</p>`}`
    : `<p class="muted sm" style="margin-top:6px">Log food on ${ad.need.days} days and weigh in ${ad.need.weighIns} times over two weeks. The app then measures how much you really burn and tunes your target.</p>
       <div class="mini-prog"><div><div class="track"><div class="fill" style="width:${Math.min(100, (ad.days / ad.need.days) * 100)}%"></div></div><span class="xs muted tnum">${ad.days} / ${ad.need.days} food days</span></div>
       <div><div class="track"><div class="fill" style="width:${Math.min(100, (ad.weighIns / ad.need.weighIns) * 100)}%"></div></div><span class="xs muted tnum">${ad.weighIns} / ${ad.need.weighIns} weigh-ins</span></div></div>`;

  // measurements
  const latest = SITES.map((s) => [s, [...S.measures].reverse().find((m) => m.site === s)]).filter(([, m]) => m);
  const measures = latest.length
    ? `<div class="stats three wrap">${latest.map(([s, m]) => stat(`${num(m.cm, 1)}<small> cm</small>`, s)).join('')}</div>`
    : `<p class="muted sm">Track waist, chest, arms and more.</p>`;

  const st = S.settings;
  const sel = (k, opts) => `<select class="select" data-ch="set.sel" data-k="${k}" aria-label="${k}">${opts.map(([v, l]) => `<option value="${v}"${String(st[k]) === String(v) ? ' selected' : ''}>${l}</option>`).join('')}</select>`;
  const toggle = (k) => `<button class="switch${st[k] ? ' on' : ''}" data-a="set.toggle" data-k="${k}" role="switch" aria-checked="${!!st[k]}"><i></i></button>`;
  const row = (ic, title, right, attrs = '') => `<div class="row"${attrs}>${icon(ic, 20)}<div class="row-main"><div class="row-title">${title}</div></div>${right}</div>`;
  const tapRow = (ic, title, action, cls = '') => `<button class="row tap ${cls}" data-a="${action}">${icon(ic, 20)}<div class="row-main"><div class="row-title">${title}</div></div>${icon('chev', 16)}</button>`;
  const T = S.targets;

  return `<header class="top"><h1>Me</h1></header>
    <button class="profile" data-a="me.name"><span class="avatar">${esc((S.profile.name || 'Y').charAt(0).toUpperCase())}</span>
      <span class="row-main"><span class="card-title">${esc(S.profile.name || 'Add your name')}</span><span class="muted sm">Training since ${esc(shortDate(new Date(S.createdAt)))}</span></span>${icon('chev', 16)}</button>
    <div class="seg wide me-tabs"><button class="${tab === 'progress' ? 'on' : ''}" data-a="me.tab" data-t="progress">Progress</button><button class="${tab === 'settings' ? 'on' : ''}" data-a="me.tab" data-t="settings">Account and settings</button></div>
    ${tab === 'progress' ? `<div class="stats four card">${stat(S.workouts.length, 'Workouts')}${stat(thisWeek, 'This week')}${stat(streak(), 'Day streak')}${stat(num(Number(showW(totalVol, 0)) / 1000, 1) + '<small>k</small>', `${u} lifted`)}</div>

    <section class="card"><div class="card-head"><div><div class="card-label">Body weight</div>
        <div class="big-num tnum">${lw ? `${showW(lw, 1)}<small> ${u}</small>` : '<small style="font-size:15px">No weigh-ins yet</small>'}${delta != null && delta !== 0 ? `<span class="delta">${delta > 0 ? '+' : '−'}${num(Math.abs(delta), 1)} ${u}</span>` : ''}</div></div>
        <button class="btn soft sm" data-a="wt.log">${icon('plus', 16)} Log</button></div>
      ${lineChart(wpts, { unit: u, empty: 'Log your weight on two days to see the trend' })}
      <div class="seg">${[[30, '1M'], [90, '3M'], [365, '1Y'], [0, 'All']].map(([r, l]) => `<button class="${range === r ? 'on' : ''}" data-a="me.range" data-r="${r}">${l}</button>`).join('')}</div></section>

    <section class="card"><div class="card-label">Workouts per week</div>${barChart(bars)}</section>

    <section class="card"><div class="card-label">${icon('spark', 14)} Adaptive calories</div>${adapt}</section>

    <div class="sec-head"><h2>Top lifts</h2></div>
    ${lifts ? `<div class="list">${lifts}</div>` : `<p class="muted sm pad">Your most-trained exercises and their records appear here.</p>`}

    <div class="sec-head"><h2>Measurements</h2><button class="link" data-a="ms.add">${icon('plus', 16)} Add</button></div>
    <section class="card">${measures}</section>` : `${accountCard()}
    <div class="sec-head"><h2>Preferences</h2></div>
    <div class="list">
      <button class="row tap" data-a="set.targets">${icon('flame', 20)}<div class="row-main"><div class="row-title">Daily targets</div><div class="row-sub tnum">${num(T.kcal)} kcal · P ${T.p} · C ${T.c} · F ${T.f}</div></div>${icon('chev', 16)}</button>
      ${row('scale', 'Weight unit', sel('unit', [['kg', 'Kilograms'], ['lb', 'Pounds']]))}
      ${row('clock', 'Rest timer', sel('rest', [[0, 'Off'], [45, '45 s'], [60, '1 min'], [90, '1 min 30'], [120, '2 min'], [180, '3 min'], [240, '4 min']]))}
      ${row('drop', 'Water goal', sel('waterGoal', [[1500, '1.5 L'], [2000, '2 L'], [2500, '2.5 L'], [3000, '3 L'], [3500, '3.5 L'], [4000, '4 L']]))}
      ${row('disc', 'Appearance', sel('theme', [['dark', 'Dark'], ['light', 'Light'], ['auto', 'Match device']]))}
      ${row('bolt', 'Sound when rest ends', toggle('sound'))}
      ${row('bell', 'Notify when rest ends', toggle('notify'))}
    </div>
    <div class="sec-head"><h2>Your data</h2></div>
    <div class="list">
      ${tapRow('download', 'Download a backup', 'set.export')}
      ${tapRow('upload', 'Restore from a backup', 'set.import')}
      ${tapRow('trash', 'Erase all data', 'set.reset', 'danger-text')}
    </div>
    <input type="file" id="import-file" accept="application/json,.json" data-ch="set.import.file" hidden>
    <p class="muted xs center" style="margin:18px 0 6px">Forge · ${cloud.user ? 'your data is stored on this device and in your account' : 'your data is stored on this device'}</p>`}`;
}
