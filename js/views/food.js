// Food tab: daily diary, food search (saved, built-in, online), barcode lookup, water.
import { S, save, uid, today, addDays, parseKey } from '../store.js';
import { A, bus, esc, icon, sheet, setSheet, sheetEl, closeSheet, closeAllSheets, toast, num, ring, macroBar, longDate } from '../ui.js';
import { dayTotals, macroCfg, latestWeight } from '../calc.js';
import { showW, unit } from '../store.js';
import { FOODS } from '../data.js';

const MEALS = ['Breakfast', 'Lunch', 'Dinner', 'Snacks'];
let day = today();
export const setDay = (k) => (day = k);

// ---------- water ----------
A['water.add'] = ({ ml, d }) => {
  const k = d || today();
  S.water[k] = Math.max(0, (S.water[k] || 0) + Number(ml));
  save();
  bus.refresh();
};
export function waterCard(k) {
  const ml = S.water[k] || 0, goal = S.settings.waterGoal;
  return `<section class="card">
    <div class="card-head"><div class="card-label">${icon('drop', 14)} Water</div><div class="tnum sm"><b>${num(ml / 1000, 2)}</b><span class="muted"> / ${num(goal / 1000, 2)} L</span></div></div>
    <div class="track water"><div class="fill" style="width:${Math.min(100, (ml / goal) * 100)}%"></div></div>
    <div class="btn-row"><button class="btn soft sm grow" data-a="water.add" data-ml="250" data-d="${k}">+ 250 ml</button><button class="btn soft sm grow" data-a="water.add" data-ml="500" data-d="${k}">+ 500 ml</button>
      <button class="btn ghost sm" data-a="water.add" data-ml="-250" data-d="${k}" aria-label="Remove 250 ml" ${ml ? '' : 'disabled'}>Undo</button></div>
  </section>`;
}

// ---------- day navigation ----------
A['fd.day'] = ({ d }) => {
  const next = addDays(day, Number(d));
  if (next > today()) return;
  day = next;
  bus.refresh();
};
A['fd.today'] = () => {
  day = today();
  bus.refresh();
};
A['fd.copy'] = () => {
  const y = S.foodLog[addDays(day, -1)] || [];
  S.foodLog[day] = y.map((e) => ({ ...e, id: uid() }));
  save();
  bus.refresh();
  toast('Copied from the day before');
};

// ---------- add food ----------
const add = { meal: 'Breakfast', q: '', online: null, loading: false, shown: [] };

function recents() {
  const seen = new Map();
  const keys = Object.keys(S.foodLog).sort().reverse().slice(0, 30);
  for (const k of keys) for (const e of S.foodLog[k]) if (!e.quick && !seen.has(e.name)) seen.set(e.name, e);
  return [...seen.values()].slice(0, 8);
}
function foodRow(f) {
  const i = add.shown.push(f) - 1;
  return `<button class="row tap" data-a="fd.pick" data-i="${i}"><div class="row-main"><div class="row-title">${esc(f.name)}</div>
    <div class="row-sub tnum">${esc(f.serving || '1 serving')} · P ${num(f.p)} · C ${num(f.c)} · F ${num(f.f)}</div></div><span class="tnum kcal">${num(f.kcal)}<small> kcal</small></span></button>`;
}
function addList() {
  add.shown = [];
  const q = add.q.trim().toLowerCase();
  const group = (title, list) => (list.length ? `<div class="list-label">${title}</div>${list.map(foodRow).join('')}` : '');
  if (!q) return group('Recent', recents()) + group('My foods', S.foods.slice(-10).reverse()) + group('Common foods', FOODS.slice(0, 14));
  const match = (f) => f.name.toLowerCase().includes(q);
  const mine = S.foods.filter(match), lib = FOODS.filter(match);
  let online = '';
  if (add.loading) online = `<div class="list-label">Online</div><div class="loading"><i></i><i></i><i></i></div>`;
  else if (add.online) online = add.online.length ? group('Online · Open Food Facts', add.online) : `<p class="muted sm pad">Nothing found online. Try another name, or create the food yourself.</p>`;
  else online = `<button class="row tap accent-text" data-a="fd.online">${icon('search', 18)}<div class="row-main"><div class="row-title">Search online for “${esc(add.q.trim())}”</div><div class="row-sub">Packaged foods from Open Food Facts</div></div></button>`;
  return group('My foods', mine) + group('Common foods', lib) + online;
}
const redrawAdd = () => {
  const el = sheetEl();
  const list = el && el.querySelector('#fd-list');
  if (list) list.innerHTML = addList();
};
A['fd.add'] = ({ meal }) => {
  Object.assign(add, { meal, q: '', online: null, loading: false });
  sheet(`<div class="sh-eyebrow">${esc(longDate(parseKey(day)))}</div><h2 class="sh-title">Add to ${esc(meal)}</h2>
    <div class="search">${icon('search', 18)}<input class="input" data-in="fd.q" placeholder="Search foods" autocomplete="off" enterkeyhint="search"></div>
    <div class="chips"><button class="chip" data-a="fd.scan">${icon('scan', 16)} Barcode</button><button class="chip" data-a="fd.quick">${icon('bolt', 16)} Just calories</button><button class="chip" data-a="fd.new">${icon('plus', 16)} New food</button></div>
    <div class="list plain" id="fd-list">${addList()}</div>`, { tall: true });
};
A['fd.q'] = (_, el) => {
  add.q = el.value;
  add.online = null;
  redrawAdd();
};

// ---------- Open Food Facts ----------
const OFF_FIELDS = 'code,product_name,brands,serving_size,nutriments';
function fromOFF(p) {
  const n = p.nutriments || {};
  const name = [p.product_name, p.brands && p.brands.split(',')[0]].filter(Boolean).join(' · ');
  if (!p.product_name) return null;
  const pick = (sfx) => ({ kcal: n['energy-kcal' + sfx], p: n['proteins' + sfx], c: n['carbohydrates' + sfx], f: n['fat' + sfx] });
  let v = pick('_serving'), serving = p.serving_size && String(p.serving_size).replace(/\s*\(.*\)\s*$/, '').replace(/(\d)\.0\b/, '$1');
  if (v.kcal == null || !serving) {
    v = pick('_100g');
    serving = '100 g';
  }
  if (v.kcal == null) return null;
  const r = (x) => Math.round((Number(x) || 0) * 10) / 10;
  return { id: 'off:' + p.code, name, serving, kcal: Math.round(Number(v.kcal) || 0), p: r(v.p), c: r(v.c), f: r(v.f) };
}
/**
 * Search Open Food Facts. Its main search is often overloaded, so when it fails we use its
 * separate name-search service to find products, then fetch nutrition for each one.
 */
async function searchOnline(q) {
  try {
    const r = await fetch(`https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(q)}&search_simple=1&action=process&json=1&page_size=20&fields=${OFF_FIELDS}`);
    if (r.ok) return (await r.json()).products || [];
  } catch {}
  const r = await fetch(`https://search.openfoodfacts.org/search?q=${encodeURIComponent(q)}&page_size=8&fields=code`);
  if (!r.ok) throw new Error('busy');
  const codes = ((await r.json()).hits || []).map((h) => h.code).filter(Boolean);
  const found = await Promise.all(codes.map((code) =>
    fetch(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=${OFF_FIELDS}`)
      .then((x) => (x.ok ? x.json() : null)).then((d) => (d && d.product ? { ...d.product, code } : null)).catch(() => null)));
  return found.filter(Boolean);
}
A['fd.online'] = async () => {
  const q = add.q.trim();
  add.loading = true;
  redrawAdd();
  try {
    const data = await searchOnline(q);
    if (add.q.trim() !== q) return;
    add.online = data.map(fromOFF).filter(Boolean);
  } catch {
    add.online = null;
    toast('The food database is busy or unreachable. Try again in a moment.');
  }
  add.loading = false;
  redrawAdd();
};
async function lookupBarcode(code) {
  const res = await fetch(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=${OFF_FIELDS}`);
  const data = await res.json();
  return data && data.product ? fromOFF({ ...data.product, code }) : null;
}

// ---------- barcode ----------
let stream = null, scanning = false;
function stopCam() {
  scanning = false;
  if (stream) stream.getTracks().forEach((t) => t.stop());
  stream = null;
}
A['fd.scan'] = async () => {
  const canScan = 'BarcodeDetector' in window && navigator.mediaDevices;
  sheet(`<h2 class="sh-title">Barcode</h2>
    ${canScan ? `<div class="cam"><video id="cam" playsinline muted></video><div class="cam-line"></div></div><p class="muted sm center" style="margin:10px 0 16px">Point the camera at the barcode.</p>`
      : `<p class="muted sm" style="margin:6px 0 14px">This browser cannot scan with the camera. Type the number printed under the barcode.</p>`}
    <div class="grid-in"><input class="input" id="bc" inputmode="numeric" placeholder="Barcode number"><button class="btn primary" data-a="fd.code">Look up</button></div>`, { onClose: stopCam });
  if (!canScan) return;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    const video = sheetEl().querySelector('#cam');
    if (!video) return stopCam();
    video.srcObject = stream;
    await video.play();
    const det = new window.BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e'] });
    scanning = true;
    const loop = async () => {
      if (!scanning) return;
      try {
        const codes = await det.detect(video);
        if (codes.length) return useCode(codes[0].rawValue);
      } catch {}
      setTimeout(loop, 250);
    };
    loop();
  } catch {
    toast('Camera not available. Type the number instead.');
  }
};
A['fd.code'] = () => {
  const v = sheetEl().querySelector('#bc').value.replace(/\D/g, '');
  if (v.length < 6) return toast('Enter the full barcode number');
  useCode(v);
};
async function useCode(code) {
  stopCam();
  toast('Looking up the product…');
  try {
    const f = await lookupBarcode(code);
    if (!f) return toast('Product not found. Create it as a new food.');
    closeSheet();
    portion(f);
  } catch {
    toast('Could not reach the food database. Check your connection.');
  }
}

// ---------- portion ----------
let pending = null;
function portionHTML() {
  const f = pending.food, q = pending.qty;
  const cell = (label, v, unit) => `<div class="stat"><div class="stat-val tnum">${num(v * q, unit ? 1 : 0)}<small>${unit}</small></div><div class="stat-label">${label}</div></div>`;
  return `<div class="sh-eyebrow">${esc(pending.meal)}</div><h2 class="sh-title">${esc(f.name)}</h2>
    <div class="stats four" style="margin:16px 0" id="pt-stats">${cell('Calories', f.kcal, '')}${cell('Protein', f.p, ' g')}${cell('Carbs', f.c, ' g')}${cell('Fat', f.f, ' g')}</div>
    <div class="qty"><div><div class="row-title">Servings</div><div class="row-sub">${esc(f.serving || '1 serving')} each</div></div>
      <div class="stepper big"><button data-a="pt.step" data-d="-0.5" aria-label="Less">${icon('minus', 18)}</button><input class="tnum" inputmode="decimal" data-in="pt.qty" value="${q}" aria-label="Servings"><button data-a="pt.step" data-d="0.5" aria-label="More">${icon('plus', 18)}</button></div></div>
    <button class="btn primary block" data-a="pt.save" style="margin-top:18px">${pending.entryId ? 'Save' : 'Add to ' + esc(pending.meal)}</button>
    ${pending.entryId ? `<button class="btn ghost danger-text block" data-a="pt.del" style="margin-top:8px">Remove from diary</button>` : ''}`;
}
function portion(food, meal = add.meal, entry = null) {
  pending = { food, meal, qty: entry ? entry.qty : 1, entryId: entry ? entry.id : null };
  sheet(portionHTML());
}
A['fd.pick'] = ({ i }) => portion(add.shown[i]);
A['pt.step'] = ({ d }) => {
  pending.qty = Math.max(0.5, Math.round((pending.qty + Number(d)) * 2) / 2);
  setSheet(portionHTML());
};
A['pt.qty'] = (_, el) => {
  const v = parseFloat(el.value);
  if (!(v > 0)) return;
  pending.qty = v;
  const tmp = document.createElement('div');
  tmp.innerHTML = portionHTML();
  sheetEl().querySelector('#pt-stats').innerHTML = tmp.querySelector('#pt-stats').innerHTML;
};
A['pt.save'] = () => {
  const { food: f, meal, qty, entryId } = pending;
  const log = (S.foodLog[day] ||= []);
  if (entryId) {
    const e = log.find((x) => x.id === entryId);
    if (e) e.qty = qty;
  } else {
    log.push({ id: uid(), meal, name: f.name, serving: f.serving || '1 serving', qty, kcal: f.kcal, p: f.p, c: f.c, f: f.f });
    // keep online finds so they are quick to reuse
    if (String(f.id).startsWith('off:') && !S.foods.some((x) => x.id === f.id)) S.foods.push(f);
  }
  save();
  closeAllSheets();
  bus.refresh();
};
A['pt.del'] = () => {
  S.foodLog[day] = (S.foodLog[day] || []).filter((e) => e.id !== pending.entryId);
  save();
  closeAllSheets();
  bus.refresh();
};
A['fd.entry'] = ({ id }) => {
  const e = (S.foodLog[day] || []).find((x) => x.id === id);
  if (e) portion({ name: e.name, serving: e.serving, kcal: e.kcal, p: e.p, c: e.c, f: e.f }, e.meal, e);
};

// ---------- quick add / new food ----------
const macroInputs = `<div class="grid4">
  <label class="field"><span>Calories</span><input class="input" id="nf-kcal" inputmode="decimal" placeholder="0"></label>
  <label class="field"><span>Protein g</span><input class="input" id="nf-p" inputmode="decimal" placeholder="0"></label>
  <label class="field"><span>Carbs g</span><input class="input" id="nf-c" inputmode="decimal" placeholder="0"></label>
  <label class="field"><span>Fat g</span><input class="input" id="nf-f" inputmode="decimal" placeholder="0"></label></div>`;
function readMacros() {
  const el = sheetEl(), v = (id) => Math.max(0, parseFloat(el.querySelector(id).value) || 0);
  const m = { kcal: v('#nf-kcal'), p: v('#nf-p'), c: v('#nf-c'), f: v('#nf-f') };
  if (!m.kcal && (m.p || m.c || m.f)) m.kcal = Math.round(m.p * 4 + m.c * 4 + m.f * 9);
  return m;
}
A['fd.quick'] = () =>
  sheet(`<h2 class="sh-title">Just calories</h2><p class="muted sm" style="margin:4px 0 12px">Type the numbers directly, without searching for a food. Leave calories empty to work them out from the macros.</p>
    <label class="field"><span>Name (optional)</span><input class="input" id="nf-name" placeholder="e.g. Restaurant meal" maxlength="60"></label>${macroInputs}
    <button class="btn primary block" data-a="fd.quick.save" style="margin-top:14px">Add to ${esc(add.meal)}</button>`);
A['fd.quick.save'] = () => {
  const m = readMacros();
  if (!m.kcal) return toast('Enter calories or macros');
  const name = sheetEl().querySelector('#nf-name').value.trim() || 'Quick add';
  (S.foodLog[day] ||= []).push({ id: uid(), meal: add.meal, name, serving: '1 serving', qty: 1, quick: true, ...m });
  save();
  closeAllSheets();
  bus.refresh();
};
A['fd.new'] = () =>
  sheet(`<h2 class="sh-title">New food</h2>
    <label class="field"><span>Name</span><input class="input" id="nf-name" value="${esc(add.q.trim())}" placeholder="e.g. Mum's chicken curry" maxlength="60"></label>
    <label class="field"><span>Serving size</span><input class="input" id="nf-serving" placeholder="e.g. 1 bowl, 100 g" maxlength="30"></label>
    <p class="muted xs" style="margin:2px 0 8px">Nutrition for one serving</p>${macroInputs}
    <button class="btn primary block" data-a="fd.new.save" style="margin-top:14px">Save food</button>`);
A['fd.new.save'] = () => {
  const el = sheetEl(), name = el.querySelector('#nf-name').value.trim();
  if (!name) return toast('Enter a name');
  const m = readMacros();
  if (!m.kcal) return toast('Enter calories or macros');
  const f = { id: 'my:' + uid(), name, serving: el.querySelector('#nf-serving').value.trim() || '1 serving', ...m };
  S.foods.push(f);
  save();
  closeSheet();
  portion(f);
};

// ---------- view ----------
export function summaryCard(k, tap = false) {
  const t = dayTotals(k), T = S.targets, left = Math.round(T.kcal - t.kcal);
  const inner = `<div class="ring-num tnum">${num(Math.abs(left))}</div><div class="ring-cap">${left >= 0 ? 'kcal left' : 'kcal over'}</div>`;
  return `<section class="card nutri">
    <div class="nutri-ring">${ring(t.kcal / T.kcal, 132, 11, inner)}<div class="muted xs tnum">${num(t.kcal)} of ${num(T.kcal)} kcal eaten</div></div>
    <div class="nutri-macros">${macroBar('Protein', 'p', t.p, T.p)}${macroBar('Carbs', 'c', t.c, T.c)}${macroBar('Fat', 'f', t.f, T.f)}</div>
    ${tap ? `<button class="btn soft block nutri-cta" data-a="go" data-to="food">${icon('plus', 18)} Log food</button>` : ''}
  </section>`;
}

function targetLine() {
  const m = macroCfg(), kg = latestWeight();
  const text = m.mode === 'weight' && kg ? `Targets for ${showW(kg, 1)} ${unit()}: protein ${m.pk} g/kg, fat ${m.fk} g/kg` : 'Your own gram targets';
  return `<button class="target-line" data-a="set.targets">${icon('sliders', 15)}<span>${text}</span><b>Change</b></button>`;
}

export function view() {
  const log = S.foodLog[day] || [], isToday = day === today();
  const label = isToday ? 'Today' : day === addDays(today(), -1) ? 'Yesterday' : longDate(parseKey(day));
  const meals = MEALS.map((m) => {
    const items = log.filter((e) => e.meal === m);
    const kcal = items.reduce((n, e) => n + e.kcal * e.qty, 0);
    return `<section class="card meal"><div class="card-head"><div class="card-title">${m}</div><div class="muted sm tnum">${kcal ? num(kcal) + ' kcal' : ''}</div></div>
      ${items.map((e) => `<button class="row tap" data-a="fd.entry" data-id="${e.id}"><div class="row-main"><div class="row-title">${esc(e.name)}</div>
        <div class="row-sub tnum">${num(e.qty, 2)} × ${esc(e.serving)} · P ${num(e.p * e.qty)} · C ${num(e.c * e.qty)} · F ${num(e.f * e.qty)}</div></div><span class="tnum kcal">${num(e.kcal * e.qty)}</span></button>`).join('')}
      <button class="add-line" data-a="fd.add" data-meal="${m}">${icon('plus', 16)} Add food</button></section>`;
  }).join('');
  const canCopy = !log.length && (S.foodLog[addDays(day, -1)] || []).length;

  return `<header class="top"><h1>Food</h1>
      <div class="daynav"><button class="icon-btn" data-a="fd.day" data-d="-1" aria-label="Previous day">${icon('left', 18)}</button>
      <button class="daynav-label" data-a="fd.today">${esc(label)}</button>
      <button class="icon-btn" data-a="fd.day" data-d="1" aria-label="Next day" ${isToday ? 'disabled' : ''}>${icon('chev', 18)}</button></div></header>
    ${summaryCard(day)}
    ${targetLine()}
    ${canCopy ? `<button class="btn soft block" data-a="fd.copy" style="margin-bottom:12px">Copy meals from the day before</button>` : ''}
    ${meals}
    ${waterCard(day)}`;
}
