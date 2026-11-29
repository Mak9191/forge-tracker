// The live workout screen: logging sets, rest timer, warm-ups, plate calculator, finishing.
import { S, save, uid, showW, toKg, unit } from '../store.js';
import { A, bus, esc, icon, sheet, sheetEl, closeSheet, confirmSheet, toast, clock, duration, num, beep } from '../ui.js';
import { exById, lastSets, bests, e1rm, suggestion, plates, warmupSets, workoutVolume } from '../calc.js';
import { pickExercise } from './train.js';
import { thumb } from '../pics.js';

const W = () => S.active;
const prevFor = (ex) => {
  const last = lastSets(ex.exId);
  return last ? last.sets.filter((s) => s.t !== 'w') : [];
};
/** What a set would be logged as if the user just ticks it. */
function ghost(ex, si) {
  const set = ex.sets[si];
  if (set.t === 'w') return { w: null, r: null };
  const idx = ex.sets.slice(0, si).filter((s) => s.t !== 'w').length;
  const prev = prevFor(ex);
  const p = prev[idx] || prev[prev.length - 1];
  // carry down what was typed in the set above
  const above = ex.sets.slice(0, si).reverse().find((s) => s.t !== 'w' && s.w != null);
  return { w: above ? above.w : p ? p.w : null, r: p ? p.r : null, prev: prev[idx] || null };
}

// ---------- inputs ----------
A['wo.name'] = (_, el) => {
  W().name = el.value || 'Workout';
  save();
};
A['wo.w'] = ({ e, s }, el) => {
  W().exercises[e].sets[s].w = el.value === '' ? null : toKg(el.value);
  save();
};
A['wo.r'] = ({ e, s }, el) => {
  const n = parseInt(el.value, 10);
  W().exercises[e].sets[s].r = isNaN(n) ? null : n;
  save();
};
A['wo.check'] = ({ e, s }) => {
  const ex = W().exercises[e], set = ex.sets[s];
  if (set.done) {
    set.done = false;
  } else {
    const g = ghost(ex, s);
    if (set.w == null) set.w = g.w ?? 0;
    if (set.r == null) set.r = g.r;
    if (!set.r) return toast('Enter the reps first');
    set.done = true;
    navigator.vibrate && navigator.vibrate(12);
    if (set.t !== 'w' || S.settings.rest) startRest(S.settings.rest);
  }
  save();
  bus.refresh();
};
const SET_TYPES = [['n', 'Normal', 'A regular working set'], ['w', 'Warm-up', 'Light set, not counted in your records'], ['d', 'Drop set', 'Straight after the last set, with less weight'], ['f', 'To failure', 'Taken until you could not do another rep']];
const setLabel = (t, n) => (t === 'n' ? n : t.toUpperCase());
A['wo.type'] = ({ e, s }) => {
  const ex = W().exercises[e], set = ex.sets[s];
  sheet(`<div class="sh-eyebrow">${esc(exById(ex.exId).name)}</div><h2 class="sh-title">Set options</h2>
    <div class="opts" style="margin-top:14px">${SET_TYPES.map(([t, title, text]) => `<button class="opt${set.t === t ? ' on' : ''}" data-a="wo.settype" data-e="${e}" data-s="${s}" data-t="${t}"><span class="set-n type-${t}" style="width:38px">${t === 'n' ? '1' : t.toUpperCase()}</span><span class="opt-main"><b>${title}</b><span>${text}</span></span><i class="opt-mark">${icon('check', 14, 2.6)}</i></button>`).join('')}</div>
    ${ex.sets.length > 1 ? `<button class="btn ghost danger-text block" data-a="wo.delset" data-e="${e}" data-s="${s}" style="margin-top:14px">${icon('trash', 18)} Remove this set</button>` : ''}`);
};
A['wo.settype'] = ({ e, s, t }) => {
  W().exercises[e].sets[s].t = t;
  save();
  closeSheet();
  bus.refresh();
};
A['wo.delset'] = ({ e, s }) => {
  W().exercises[e].sets.splice(Number(s), 1);
  save();
  closeSheet();
  bus.refresh();
};
A['wo.note'] = ({ e }, el) => {
  W().exercises[e].note = el.value;
  save();
};
A['wo.fill'] = ({ e, s }) => {
  const ex = W().exercises[e], g = ghost(ex, s);
  if (!g.prev) return;
  Object.assign(ex.sets[s], { w: g.prev.w, r: g.prev.r });
  save();
  bus.refresh();
};
A['wo.addset'] = ({ e }) => {
  W().exercises[e].sets.push({ t: 'n', w: null, r: null, done: false });
  save();
  bus.refresh();
};
A['wo.addex'] = () =>
  pickExercise((exId) => {
    W().exercises.push({ exId, reps: '8-12', sets: Array.from({ length: 3 }, () => ({ t: 'n', w: null, r: null, done: false })) });
    save();
    bus.refresh();
  });

// ---------- exercise menu ----------
A['wo.menu'] = ({ e }) => {
  const ex = W().exercises[e];
  sheet(`<h2 class="sh-title">${esc(exById(ex.exId).name)}</h2>
    <div class="list plain" style="margin-top:10px">
      <button class="row tap" data-a="wo.warm" data-e="${e}">${icon('flame', 20)}<div class="row-main"><div class="row-title">Add warm-up sets</div><div class="row-sub">40%, 60% and 80% of your working weight</div></div></button>
      <button class="row tap" data-a="wo.plates" data-e="${e}">${icon('disc', 20)}<div class="row-main"><div class="row-title">Plate calculator</div><div class="row-sub">Which plates to load on each side</div></div></button>
      <button class="row tap" data-a="wo.detail" data-id="${esc(ex.exId)}">${icon('trophy', 20)}<div class="row-main"><div class="row-title">Records and history</div></div></button>
      <button class="row tap danger-text" data-a="wo.rmex" data-e="${e}">${icon('trash', 20)}<div class="row-main"><div class="row-title">Remove exercise</div></div></button>
    </div>`);
};
A['wo.detail'] = ({ id }) => {
  closeSheet();
  A['ex.show']({ id });
};
A['wo.rmex'] = ({ e }) => {
  W().exercises.splice(e, 1);
  save();
  closeSheet();
  bus.refresh();
};
A['wo.warm'] = ({ e }) => {
  const ex = W().exercises[e];
  const first = ex.sets.findIndex((s) => s.t !== 'w');
  const kg = first >= 0 ? ex.sets[first].w ?? ghost(ex, first).w : null;
  closeSheet();
  if (!kg) return toast('Enter your working weight first');
  ex.sets = [...warmupSets(kg, unit()), ...ex.sets.filter((s) => s.t !== 'w')];
  save();
  bus.refresh();
  toast('Warm-up sets added');
};

// ---------- plate calculator ----------
const pc = { target: '', bar: 20 };
function platesHTML() {
  const u = unit(), t = parseFloat(pc.target);
  if (!t) return `<p class="muted sm">Enter the total weight on the bar.</p>`;
  const res = plates(t, pc.bar, u);
  if (!res.ok) return `<p class="muted sm">That is lighter than the bar.</p>`;
  if (!res.out.length) return `<p class="muted sm">Just the empty bar.</p>`;
  return `<div class="barbell"><i class="sleeve"></i>${res.out.map((p) => `<i class="plate" style="height:${34 + Math.min(p, 25) * 2.2}px"><b>${p}</b></i>`).join('')}<i class="collar"></i></div>
    <p class="muted sm" style="text-align:center">Per side: <b class="tx tnum">${res.out.join(' + ')} ${u}</b>${res.left > 0.01 ? ` · ${num(res.left, 2)} ${u} cannot be loaded` : ''}</p>`;
}
A['wo.plates'] = ({ e }) => {
  const ex = W().exercises[e];
  const set = ex.sets.find((s) => !s.done && s.t !== 'w') || ex.sets[0];
  const kg = set ? set.w ?? ghost(ex, ex.sets.indexOf(set)).w : null;
  const u = unit();
  pc.target = kg ? showW(kg) : '';
  pc.bar = u === 'kg' ? 20 : 45;
  const bars = u === 'kg' ? [20, 15, 10] : [45, 35, 15];
  closeSheet();
  sheet(`<h2 class="sh-title">Plate calculator</h2>
    <div class="grid2" style="margin-top:12px">
      <label class="field"><span>Total weight, ${u}</span><input class="input" inputmode="decimal" data-in="pc.t" value="${esc(pc.target)}"></label>
      <label class="field"><span>Bar</span><select class="input" data-ch="pc.b">${bars.map((b) => `<option value="${b}">${b} ${u}</option>`).join('')}</select></label>
    </div><div id="pc-out" style="margin-top:8px">${platesHTML()}</div>`);
};
const pcDraw = () => (sheetEl().querySelector('#pc-out').innerHTML = platesHTML());
A['pc.t'] = (_, el) => {
  pc.target = el.value;
  pcDraw();
};
A['pc.b'] = (_, el) => {
  pc.bar = Number(el.value);
  pcDraw();
};

// ---------- rest timer ----------
function startRest(sec) {
  if (!sec) return;
  W().restTotal = sec;
  W().restEnd = Date.now() + sec * 1000;
}
A['rest.add'] = ({ d }) => {
  const w = W();
  if (!w.restEnd) return;
  w.restEnd += Number(d) * 1000;
  w.restTotal = Math.max(1, w.restTotal + Number(d));
  save();
  tick();
};
A['rest.skip'] = () => {
  W().restEnd = null;
  save();
  tick();
};

/** Called twice a second by app.js. Updates clocks without re-rendering the screen. */
export function tick() {
  const w = S.active;
  if (!w) return;
  document.querySelectorAll('[data-elapsed]').forEach((el) => (el.textContent = clock((Date.now() - w.start) / 1000)));
  const bar = document.getElementById('rest');
  if (w.restEnd && Date.now() >= w.restEnd) {
    w.restEnd = null;
    save();
    if (S.settings.sound) beep();
    navigator.vibrate && navigator.vibrate([120, 80, 120]);
    if (S.settings.notify && document.hidden && 'Notification' in window && Notification.permission === 'granted') {
      try { new Notification('Rest is over', { body: 'Time for your next set.', tag: 'rest' }); } catch {}
    }
  }
  if (!bar) return;
  if (!w.restEnd) return bar.classList.remove('on');
  const left = (w.restEnd - Date.now()) / 1000;
  bar.classList.add('on');
  bar.querySelector('.rest-time').textContent = clock(left);
  bar.querySelector('.rest-fill').style.transform = `scaleX(${Math.max(0, Math.min(1, left / w.restTotal))})`;
}

// ---------- finish ----------
A['wo.min'] = () => bus.go('train');
A['wo.tip'] = () => {
  S.settings.tipWorkout = true;
  save();
  bus.refresh();
};
A['wo.discard'] = () =>
  confirmSheet({
    title: 'Discard workout?', text: 'Everything logged in this session will be lost.', yes: 'Discard', danger: true,
    onYes: () => {
      S.active = null;
      save();
      bus.go('train');
    },
  });
A['wo.finish'] = () => {
  const w = W();
  const exercises = w.exercises
    .map((e) => ({ exId: e.exId, reps: e.reps, ...(e.note && e.note.trim() ? { note: e.note.trim() } : {}), sets: e.sets.filter((s) => s.done).map(({ t, w, r }) => ({ t, w, r })) }))
    .filter((e) => e.sets.length);
  if (!exercises.length) return toast('Tick off at least one set, or discard the workout');
  const undone = w.exercises.reduce((n, e) => n + e.sets.filter((s) => !s.done).length, 0);
  const done = () => finish(exercises);
  if (undone) confirmSheet({ title: 'Finish workout?', text: `${undone} unticked ${undone === 1 ? 'set' : 'sets'} will not be saved.`, yes: 'Finish', onYes: done });
  else done();
};
function finish(exercises) {
  const w = W(), u = unit();
  const prs = [];
  for (const e of exercises) {
    const before = bests(e.exId);
    const sets = e.sets.filter((s) => s.t !== 'w');
    if (!sets.length || !before.orm) continue; // first time is a baseline, not a record
    const top = Math.max(...sets.map((s) => s.w || 0));
    const orm = Math.max(...sets.map((s) => e1rm(s.w, s.r)));
    if (top > before.weight + 1e-6) prs.push({ exId: e.exId, kind: 'Heaviest weight', text: `${showW(top)} ${u}` });
    else if (orm > before.orm + 1e-6) prs.push({ exId: e.exId, kind: 'Best estimated 1RM', text: `${showW(orm, 1)} ${u}` });
  }
  const rec = { id: w.id || uid(), name: w.name, routineId: w.routineId, start: w.start, end: Date.now(), exercises, prs };
  S.workouts.push(rec);
  S.active = null;
  save();
  bus.go('train');
  sheet(`<div class="done-mark">${icon('check', 30, 2.4)}</div>
    <h2 class="sh-title center">Workout complete</h2>
    <p class="muted center sm">${esc(rec.name)} · ${duration(rec.end - rec.start)}</p>
    <div class="stats three" style="margin:18px 0"><div class="stat"><div class="stat-val tnum">${num(showW(workoutVolume(rec), 0))}<small> ${u}</small></div><div class="stat-label">Volume</div></div>
      <div class="stat"><div class="stat-val tnum">${exercises.reduce((n, e) => n + e.sets.length, 0)}</div><div class="stat-label">Sets</div></div>
      <div class="stat"><div class="stat-val tnum">${prs.length}</div><div class="stat-label">Records</div></div></div>
    ${prs.length ? `<div class="list plain">${prs.map((p) => `<div class="row"><span class="pr-ic">${icon('trophy', 18)}</span><div class="row-main"><div class="row-title">${esc(exById(p.exId).name)}</div><div class="row-sub">${p.kind}</div></div><b class="tnum">${p.text}</b></div>`).join('')}</div>` : ''}
    <button class="btn primary block" data-a="sheet.close" style="margin-top:18px">Done</button>`);
}

// ---------- view ----------
export function view() {
  const w = W();
  if (!w) return '';
  const u = unit();
  const cards = w.exercises.map((ex, ei) => {
    const e = exById(ex.exId);
    const sug = suggestion(ex.exId, ex.reps);
    let n = 0;
    const rows = ex.sets.map((s, si) => {
      const g = ghost(ex, si);
      const label = setLabel(s.t, s.t === 'n' ? ++n : 0);
      return `<div class="set${s.done ? ' done' : ''}">
        <button class="set-n type-${s.t}" data-a="wo.type" data-e="${ei}" data-s="${si}" aria-label="Set options">${label}</button>
        <button class="set-prev tnum" data-a="wo.fill" data-e="${ei}" data-s="${si}" ${g.prev ? '' : 'disabled'}>${g.prev ? `${showW(g.prev.w)} × ${g.prev.r}` : '—'}</button>
        <input class="set-in tnum" inputmode="decimal" data-in="wo.w" data-e="${ei}" data-s="${si}" value="${s.w != null ? showW(s.w) : ''}" placeholder="${g.w != null ? showW(g.w) : '0'}" aria-label="Weight">
        <input class="set-in tnum" inputmode="numeric" data-in="wo.r" data-e="${ei}" data-s="${si}" value="${s.r ?? ''}" placeholder="${g.r ?? '0'}" aria-label="Reps">
        <button class="set-ok" data-a="wo.check" data-e="${ei}" data-s="${si}" aria-label="${s.done ? 'Undo set' : 'Complete set'}" aria-pressed="${s.done}">${icon('check', 18, 2.4)}</button>
      </div>`;
    }).join('');
    return `<section class="card ex">
      <div class="ex-head"><button class="ex-title" data-a="ex.show" data-id="${esc(ex.exId)}">${thumb(ex.exId)}<span>${esc(e.name)}</span></button>
        <button class="icon-btn subtle" data-a="wo.menu" data-e="${ei}" aria-label="Exercise options">${icon('more', 20)}</button></div>
      <input class="ex-note" data-in="wo.note" data-e="${ei}" value="${esc(ex.note || '')}" placeholder="Add a note for this exercise" maxlength="120" aria-label="Exercise note">
      ${sug ? `<div class="hint">${icon(sug.up ? 'up' : 'bolt', 14)} ${sug.up ? 'Go up' : 'Aim for'}: <b class="tnum">${sug.kg ? showW(sug.kg) + ' ' + u + ' × ' : ''}${sug.reps} reps</b></div>` : ''}
      <div class="set head"><span>Set</span><span>Last time</span><span>${u}</span><span>Reps</span><span>Done</span></div>
      ${rows}
      <div class="ex-foot"><button class="btn soft sm grow" data-a="wo.addset" data-e="${ei}">${icon('plus', 16)} Add set</button></div>
    </section>`;
  }).join('');
  const doneSets = w.exercises.reduce((k, e) => k + e.sets.filter((s) => s.done).length, 0);
  const vol = w.exercises.reduce((v, e) => v + e.sets.filter((s) => s.done && s.t !== 'w').reduce((a, s) => a + (s.w || 0) * (s.r || 0), 0), 0);

  return `<header class="wo-top">
      <button class="btn soft sm" data-a="wo.min" aria-label="Hide workout, it keeps running">${icon('down', 18)} Hide</button>
      <button class="btn primary sm" data-a="wo.finish">Finish</button>
    </header>
    <input class="wo-name" data-in="wo.name" value="${esc(w.name)}" maxlength="40" aria-label="Workout name">
    <div class="wo-stats"><div><span>Duration</span><b class="tnum accent-text" data-elapsed>0:00</b></div><div><span>Volume</span><b class="tnum">${num(showW(vol, 0))} ${u}</b></div><div><span>Sets</span><b class="tnum">${doneSets}</b></div></div>
    ${S.settings.tipWorkout ? '' : `<section class="card flat tipcard"><div class="card-title">How logging works</div>
      <ol><li>Type the weight and reps for a set.</li><li>Tap <span class="kbd">${icon('check', 12, 2.6)}</span> to save it. The rest timer starts by itself.</li><li>Tap <b>Finish</b> when you are done.</li></ol>
      <p class="muted sm">Tap a set number to mark a warm-up or remove the set. Grey numbers show what you did last time. Tapping <span class="kbd">${icon('check', 12, 2.6)}</span> on an empty set reuses them.</p>
      <button class="btn soft sm" data-a="wo.tip">Got it</button></section>`}
    ${cards || `<p class="muted pad center">Add your first exercise to begin.</p>`}
    <button class="btn soft block" data-a="wo.addex">${icon('plus', 18)} Add exercise</button>
    <button class="btn ghost danger-text block" data-a="wo.discard" style="margin-top:8px">Discard workout</button>
    <div class="rest-space"></div>
    <div id="rest" class="rest"><div class="rest-track"><div class="rest-fill"></div></div>
      <div class="rest-row"><div><div class="xs muted">Rest</div><div class="rest-time tnum">0:00</div></div>
      <div class="rest-btns"><button class="btn soft sm" data-a="rest.add" data-d="-15">−15</button><button class="btn soft sm" data-a="rest.add" data-d="15">+15</button><button class="btn primary sm" data-a="rest.skip">Skip</button></div></div></div>`;
}
