// Train tab: routines, templates, smart workout, history, exercise picker and detail.
import { S, save, uid, showW, unit } from '../store.js';
import { A, bus, esc, icon, sheet, setSheet, sheetEl, closeSheet, closeAllSheets, confirmSheet, toast, ago, duration, num, emptyState, lineChart, shortDate } from '../ui.js';
import { exById, allExercises, smartWorkout, workoutVolume, workoutSets, bests, exHistory } from '../calc.js';
import { TEMPLATES, MUSCLES } from '../data.js';
import { thumb, demo } from '../pics.js';
import { EXINFO } from '../exinfo.js';

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// ---------- starting a workout ----------
export function startWorkout(name, items = [], routineId = null) {
  if (S.active) {
    toast('Finish your current workout first');
    return bus.go('workout');
  }
  S.active = {
    id: uid(), name, routineId, start: Date.now(), restEnd: null, restTotal: 0,
    exercises: items.map((i) => ({
      exId: i.exId, reps: i.reps || '8-12',
      sets: Array.from({ length: i.sets || 3 }, () => ({ t: 'n', w: null, r: null, done: false })),
    })),
  };
  save();
  closeAllSheets();
  bus.go('workout');
}

A['tr.empty'] = () => startWorkout('Workout');
A['tr.start'] = ({ id }) => {
  const r = S.routines.find((x) => x.id === id);
  if (r) startWorkout(r.name, r.items, r.id);
};

// ---------- smart workout ----------
let smart = null;
A['tr.smart'] = () => {
  smart = smartWorkout();
  const rec = (g) => (smart.recency[g] === Infinity ? 'not trained yet' : `${Math.floor(smart.recency[g])} days rested`);
  sheet(`<div class="sh-eyebrow">${icon('spark', 14)} Built for you</div>
    <h2 class="sh-title">${esc(smart.name)}</h2>
    <p class="muted sm" style="margin-top:4px">Built from the muscle groups you have rested longest.</p>
    <div class="pill-row" style="margin:14px 0 6px">${smart.groups.map((g) => `<span class="pill">${g} · ${rec(g)}</span>`).join('')}</div>
    <div class="list plain">${smart.items.map((i) => {
      const e = exById(i.exId);
      return `<div class="row">${thumb(e.id)}<div class="row-main"><div class="row-title">${esc(e.name)}</div><div class="row-sub">${cap(e.muscle)} · ${esc(e.equip)}</div></div><span class="muted sm tnum">${i.sets} × ${i.reps}</span></div>`;
    }).join('')}</div>
    <button class="btn primary block" data-a="tr.smart.go" style="margin-top:18px">Start workout</button>
    <button class="btn ghost block" data-a="tr.smart.save" style="margin-top:8px">Save as routine</button>`);
};
A['tr.smart.go'] = () => startWorkout(smart.name, smart.items);
A['tr.smart.save'] = () => {
  S.routines.push({ id: uid(), name: smart.name, items: smart.items });
  save();
  closeSheet();
  toast('Routine saved');
  bus.refresh();
};

// ---------- routine editor ----------
let draft = null;
function editorHTML() {
  const rows = draft.items.map((it, i) => {
    const e = exById(it.exId);
    return `<div class="rt-item">${thumb(e.id)}
      <div class="row-main"><div class="row-title">${esc(e.name)}</div><div class="row-sub">${cap(e.muscle)}</div></div>
      <div class="stepper"><button data-a="rt.sets" data-i="${i}" data-d="-1" aria-label="Fewer sets">${icon('minus', 16)}</button><span class="tnum">${it.sets}<small> sets</small></span><button data-a="rt.sets" data-i="${i}" data-d="1" aria-label="More sets">${icon('plus', 16)}</button></div>
      <input class="input mini" data-in="rt.reps" data-i="${i}" value="${esc(it.reps)}" aria-label="Rep range" inputmode="numeric">
      <button class="icon-btn subtle" data-a="rt.rm" data-i="${i}" aria-label="Remove">${icon('x', 16)}</button>
    </div>`;
  }).join('');
  return `<h2 class="sh-title">${draft.id ? 'Edit routine' : 'New routine'}</h2>
    <label class="field"><span>Name</span><input class="input" data-in="rt.name" value="${esc(draft.name)}" placeholder="e.g. Push day" maxlength="40"></label>
    <div class="sec-head"><h3>Exercises</h3><span class="muted sm">sets · reps</span></div>
    ${rows || '<p class="muted sm" style="padding:6px 2px 10px">No exercises yet.</p>'}
    <button class="btn soft block" data-a="rt.add">${icon('plus', 18)} Add exercise</button>
    <button class="btn primary block" data-a="rt.save" style="margin-top:18px">Save routine</button>
    ${draft.id ? `<button class="btn ghost danger-text block" data-a="rt.del" style="margin-top:8px">Delete routine</button>` : ''}`;
}
A['rt.new'] = () => {
  draft = { id: null, name: '', items: [] };
  sheet(editorHTML(), { tall: true });
};
A['rt.edit'] = ({ id }) => {
  const r = S.routines.find((x) => x.id === id);
  if (!r) return;
  draft = JSON.parse(JSON.stringify(r));
  sheet(editorHTML(), { tall: true });
};
A['rt.name'] = (_, el) => (draft.name = el.value);
A['rt.reps'] = ({ i }, el) => (draft.items[i].reps = el.value.trim() || '8-12');
A['rt.sets'] = ({ i, d }) => {
  draft.items[i].sets = Math.max(1, Math.min(10, draft.items[i].sets + Number(d)));
  setSheet(editorHTML());
};
A['rt.rm'] = ({ i }) => {
  draft.items.splice(i, 1);
  setSheet(editorHTML());
};
A['rt.add'] = () =>
  pickExercise((exId) => {
    draft.items.push({ exId, sets: 3, reps: '8-12' });
    setSheet(editorHTML());
  });
A['rt.save'] = () => {
  if (!draft.name.trim()) return toast('Give the routine a name');
  if (!draft.items.length) return toast('Add at least one exercise');
  draft.name = draft.name.trim();
  if (draft.id) S.routines[S.routines.findIndex((r) => r.id === draft.id)] = draft;
  else S.routines.push({ ...draft, id: uid() });
  save();
  closeSheet();
  bus.refresh();
};
A['rt.del'] = () =>
  confirmSheet({
    title: 'Delete routine?', text: `"${draft.name}" will be removed. Your workout history stays.`, yes: 'Delete', danger: true,
    onYes: () => {
      S.routines = S.routines.filter((r) => r.id !== draft.id);
      save();
      closeSheet();
      bus.refresh();
    },
  });
// A ready-made routine: preview it, then start it or save it.
function addTemplate(i) {
  const t = TEMPLATES[i];
  let r = S.routines.find((x) => x.name === t.name);
  if (!r) {
    r = { id: uid(), name: t.name, items: JSON.parse(JSON.stringify(t.items)) };
    S.routines.push(r);
    save();
  }
  return r;
}
A['tr.tpl'] = ({ i }) => {
  const t = TEMPLATES[i];
  sheet(`<div class="sh-eyebrow">Ready-made routine</div><h2 class="sh-title">${esc(t.name)}</h2>
    <p class="muted sm" style="margin-top:4px">${esc(t.note)}. You can change the exercises later.</p>
    <div class="list plain" style="margin-top:8px">${t.items.map((it) => {
      const e = exById(it.exId);
      return `<div class="row">${thumb(e.id)}<div class="row-main"><div class="row-title">${esc(e.name)}</div><div class="row-sub">${cap(e.muscle)} · ${esc(e.equip)}</div></div><span class="muted sm tnum">${it.sets} sets × ${it.reps}</span></div>`;
    }).join('')}</div>
    <button class="btn primary block" data-a="tr.tpl.go" data-i="${i}" style="margin-top:18px">Start this workout</button>
    <button class="btn soft block" data-a="tr.tpl.save" data-i="${i}" style="margin-top:8px">Save to my routines</button>`, { tall: true });
};
A['tr.tpl.save'] = ({ i }) => {
  const r = addTemplate(i);
  closeSheet();
  toast(`${r.name} saved to your routines`);
  bus.refresh();
};
A['tr.tpl.go'] = ({ i }) => {
  const r = addTemplate(i);
  startWorkout(r.name, r.items, r.id);
};

// ---------- exercise picker ----------
const pk = { q: '', m: '', cb: null };
function pickList() {
  const q = pk.q.trim().toLowerCase();
  const list = allExercises().filter((e) => (!pk.m || e.muscle === pk.m) && (!q || e.name.toLowerCase().includes(q)));
  const rows = list.map((e) => `<button class="row tap" data-a="pk.pick" data-id="${esc(e.id)}">${thumb(e.id)}
      <div class="row-main"><div class="row-title">${esc(e.name)}</div><div class="row-sub">${cap(e.muscle)}${e.equip ? ' · ' + esc(e.equip) : ''}${e.custom ? ' · Custom' : ''}</div></div>${icon('plus', 18)}</button>`).join('');
  const create = `<button class="row tap accent-text" data-a="pk.new">${icon('plus', 18)}<div class="row-main"><div class="row-title">Create ${q ? `“${esc(pk.q.trim())}”` : 'a custom exercise'}</div></div></button>`;
  return (rows || '<p class="muted sm" style="padding:14px 4px">No matching exercises.</p>') + create;
}
export function pickExercise(cb) {
  Object.assign(pk, { q: '', m: '', cb });
  sheet(`<h2 class="sh-title">Add exercise</h2>
    <div class="search">${icon('search', 18)}<input class="input" data-in="pk.q" placeholder="Search exercises" autocomplete="off"></div>
    <div class="chips scroll" id="pk-chips">${chipsHTML()}</div>
    <div class="list plain" id="pk-list">${pickList()}</div>`, { tall: true });
}
const chipsHTML = () =>
  ['', ...MUSCLES].map((m) => `<button class="chip${pk.m === m ? ' on' : ''}" data-a="pk.m" data-m="${m}">${m ? cap(m) : 'All'}</button>`).join('');
const redrawPick = () => {
  const el = sheetEl();
  if (!el) return;
  el.querySelector('#pk-list').innerHTML = pickList();
  el.querySelector('#pk-chips').innerHTML = chipsHTML();
};
A['pk.q'] = (_, el) => {
  pk.q = el.value;
  redrawPick();
};
A['pk.m'] = ({ m }) => {
  pk.m = m;
  redrawPick();
};
A['pk.pick'] = ({ id }) => {
  const cb = pk.cb;
  closeSheet();
  cb && cb(id);
};
A['pk.new'] = () => {
  sheet(`<h2 class="sh-title">Custom exercise</h2>
    <label class="field"><span>Name</span><input class="input" id="cx-name" value="${esc(pk.q.trim())}" maxlength="50" placeholder="Exercise name"></label>
    <label class="field"><span>Muscle</span><select class="input" id="cx-muscle">${MUSCLES.map((m) => `<option value="${m}"${pk.m === m ? ' selected' : ''}>${cap(m)}</option>`).join('')}</select></label>
    <button class="btn primary block" data-a="pk.create" style="margin-top:14px">Create and add</button>`);
};
A['pk.create'] = () => {
  const el = sheetEl();
  const name = el.querySelector('#cx-name').value.trim();
  if (!name) return toast('Enter a name');
  const e = { id: 'c:' + uid(), name, muscle: el.querySelector('#cx-muscle').value, equip: '', custom: true };
  S.customExercises.push(e);
  save();
  closeSheet(); // the form
  const cb = pk.cb;
  closeSheet(); // the picker
  cb && cb(e.id);
};

// ---------- exercise detail ----------
export function showExercise(id) {
  const e = exById(id), b = bests(id), hist = exHistory(id);
  const u = unit();
  const stat = (label, val) => `<div class="stat"><div class="stat-val tnum">${val}</div><div class="stat-label">${label}</div></div>`;
  const recent = hist.slice(-5).reverse().map((h) => `<div class="row"><div class="row-main"><div class="row-title">${esc(ago(h.t))}</div>
      <div class="row-sub tnum">${h.sets.map((s) => `${showW(s.w)} × ${s.r}`).join('  ·  ')}</div></div></div>`).join('');
  const info = EXINFO[id];
  const how = info ? `<div class="sec-head"><h3>How to do it</h3></div><ol class="steps">${info.steps.map((t) => `<li>${esc(t)}</li>`).join('')}</ol>
      <div class="pill-row" style="margin-top:12px">${info.p.map((m) => `<span class="pill on">${esc(cap(m))}</span>`).join('')}${info.s.map((m) => `<span class="pill">${esc(cap(m))}</span>`).join('')}</div>` : '';
  sheet(`${demo(id)}<div class="sh-eyebrow">${cap(e.muscle)}${e.equip ? ' · ' + esc(e.equip) : ''}</div>
    <h2 class="sh-title">${esc(e.name)}</h2>
    ${hist.length ? `<div class="stats three" style="margin:16px 0">${stat('Heaviest', `${showW(b.weight)}<small> ${u}</small>`)}${stat('Est. 1RM', `${showW(b.orm, 1)}<small> ${u}</small>`)}${stat('Most reps', b.reps)}</div>
      <div class="card flat"><div class="card-label">Estimated one-rep max, ${u}</div>${lineChart(hist.map((h) => ({ t: h.t, y: Number(showW(h.orm, 1)) })), { unit: u, empty: 'Log this exercise in two workouts to see your trend' })}</div>
      <div class="sec-head"><h3>Recent sessions</h3></div><div class="list plain">${recent}</div>`
      : `<p class="muted sm" style="margin:10px 0 0">Your records and progress chart appear here after you log it.</p>`}
    ${how}`, { tall: true });
}
A['ex.show'] = ({ id }) => showExercise(id);

// ---------- history ----------
export function workoutDetail(w) {
  const u = unit();
  const prIds = new Set((w.prs || []).map((p) => p.exId));
  return `<div class="sh-eyebrow">${esc(shortDate(new Date(w.start)))} · ${duration(w.end - w.start)}</div>
    <h2 class="sh-title">${esc(w.name)}</h2>
    <div class="stats three" style="margin:16px 0"><div class="stat"><div class="stat-val tnum">${num(showW(workoutVolume(w), 0))}<small> ${u}</small></div><div class="stat-label">Volume</div></div>
      <div class="stat"><div class="stat-val tnum">${workoutSets(w)}</div><div class="stat-label">Sets</div></div>
      <div class="stat"><div class="stat-val tnum">${(w.prs || []).length}</div><div class="stat-label">Records</div></div></div>
    ${w.exercises.map((e) => `<div class="hist-ex">${thumb(e.exId)}<div class="row-main"><div class="row-title">${esc(exById(e.exId).name)} ${prIds.has(e.exId) ? `<span class="badge">${icon('trophy', 12)} PR</span>` : ''}</div>
      ${e.note ? `<div class="muted sm" style="margin-top:3px">${esc(e.note)}</div>` : ''}<div class="set-lines tnum">${e.sets.map((s, i) => `<span><em>${!s.t || s.t === 'n' ? e.sets.slice(0, i + 1).filter((x) => !x.t || x.t === 'n').length : s.t.toUpperCase()}</em>${showW(s.w)} ${u} × ${s.r}</span>`).join('')}</div></div></div>`).join('')}`;
}
A['tr.hist'] = ({ id }) => {
  const w = S.workouts.find((x) => x.id === id);
  if (!w) return;
  sheet(`${workoutDetail(w)}
    <button class="btn soft block" data-a="tr.again" data-id="${w.id}" style="margin-top:18px">Do this workout again</button>
    <button class="btn ghost danger-text block" data-a="tr.hist.del" data-id="${w.id}" style="margin-top:8px">Delete workout</button>`, { tall: true });
};
A['tr.again'] = ({ id }) => {
  const w = S.workouts.find((x) => x.id === id);
  startWorkout(w.name, w.exercises.map((e) => ({ exId: e.exId, sets: e.sets.filter((s) => s.t !== 'w').length || 1, reps: e.reps })));
};
A['tr.hist.del'] = ({ id }) =>
  confirmSheet({
    title: 'Delete workout?', text: 'This removes it from your history and records.', yes: 'Delete', danger: true,
    onYes: () => {
      S.workouts = S.workouts.filter((w) => w.id !== id);
      save();
      closeSheet();
      bus.refresh();
    },
  });

// ---------- view ----------
export function view() {
  const names = (items) => items.slice(0, 4).map((i) => exById(i.exId).name).join(', ') + (items.length > 4 ? ` +${items.length - 4}` : '');
  const routines = S.routines.map((r) => `<div class="card routine">
      <div class="routine-top"><div class="row-main"><div class="card-title">${esc(r.name)}</div><div class="muted sm clamp2">${esc(names(r.items))}</div></div>
        <button class="btn ghost sm" data-a="rt.edit" data-id="${r.id}">Edit</button></div>
      <button class="btn primary block" data-a="tr.start" data-id="${r.id}">Start routine</button></div>`).join('');
  const templates = TEMPLATES.map((t, i) => `<button class="tpl" data-a="tr.tpl" data-i="${i}"><div class="tpl-name">${esc(t.name)}</div><div class="muted xs">${esc(t.note)}</div><div class="tpl-add">View ${icon('chev', 13)}</div></button>`).join('');
  const u = unit();
  const history = S.workouts.slice(-12).reverse().map((w) => `<button class="row tap" data-a="tr.hist" data-id="${w.id}">
      <div class="row-main"><div class="row-title">${esc(w.name)} ${(w.prs || []).length ? `<span class="badge">${icon('trophy', 12)} ${w.prs.length}</span>` : ''}</div>
      <div class="row-sub tnum">${esc(ago(w.start))} · ${duration(w.end - w.start)} · ${num(showW(workoutVolume(w), 0))} ${u}</div></div>${icon('chev', 16)}</button>`).join('');

  return `<header class="top"><h1>Train</h1></header>
    <div class="duo">
      <button class="action" data-a="tr.empty">${icon('plus', 20)}<b>Quick start</b><span>Blank workout, add exercises as you go</span></button>
      <button class="action" data-a="tr.smart">${icon('spark', 20)}<b>Build one for me</b><span>Picks the muscles you have rested longest</span></button>
    </div>
    <div class="sec-head"><h2>My routines</h2><button class="link" data-a="rt.new">${icon('plus', 16)} New</button></div>
    ${routines || emptyState('dumbbell', 'No routines yet', 'A routine is a saved list of exercises you repeat. Pick a ready-made one below, or make your own.', `<button class="btn soft" data-a="rt.new">Make my own</button>`)}
    <div class="sec-head"><h2>Ready-made routines</h2><span class="muted sm">Tap to preview</span></div>
    <div class="tpl-row">${templates}</div>
    <div class="sec-head"><h2>History</h2></div>
    ${history ? `<div class="list">${history}</div>` : `<p class="muted sm pad">Workouts you finish are saved here.</p>`}`;
}
