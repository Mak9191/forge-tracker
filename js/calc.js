// Everything computed from the saved state: records, streaks, scores, targets.
import { S, dkey, parseKey, addDays, today } from './store.js';
import { EXERCISES, GROUPS } from './data.js';

// The data the functions below read. Normally the user's own; `using` points them at a friend's.
let D = S;
export function using(state, fn) {
  const prev = D;
  D = state;
  try {
    return fn();
  } finally {
    D = prev;
  }
}

// ---------- exercises ----------
export function allExercises() {
  return [...D.customExercises, ...EXERCISES];
}
export function exById(id) {
  return allExercises().find((e) => e.id === id) || { id, name: 'Deleted exercise', muscle: 'other', equip: '' };
}

export const e1rm = (kg, reps) => (reps > 0 && kg > 0 ? kg * (1 + reps / 30) : 0);
const working = (sets) => sets.filter((s) => s.t !== 'w');

/** Sets from the most recent finished workout that included this exercise. */
export function lastSets(exId) {
  for (let i = D.workouts.length - 1; i >= 0; i--) {
    const e = D.workouts[i].exercises.find((x) => x.exId === exId);
    if (e && e.sets.length) return { sets: e.sets, when: D.workouts[i].start };
  }
  return null;
}

/** Best lifts for an exercise across all finished workouts. */
export function bests(exId) {
  let weight = 0, orm = 0, reps = 0, volume = 0;
  for (const w of D.workouts) {
    for (const e of w.exercises) {
      if (e.exId !== exId) continue;
      for (const s of working(e.sets)) {
        weight = Math.max(weight, s.w || 0);
        orm = Math.max(orm, e1rm(s.w, s.r));
        reps = Math.max(reps, s.r || 0);
        volume = Math.max(volume, (s.w || 0) * (s.r || 0));
      }
    }
  }
  return { weight, orm, reps, volume };
}

/** One point per workout: best estimated 1-rep max that day. */
export function exHistory(exId) {
  const out = [];
  for (const w of D.workouts) {
    const e = w.exercises.find((x) => x.exId === exId);
    if (!e) continue;
    const sets = working(e.sets);
    if (!sets.length) continue;
    out.push({ t: w.start, orm: Math.max(...sets.map((s) => e1rm(s.w, s.r))), top: Math.max(...sets.map((s) => s.w || 0)), sets });
  }
  return out;
}

export function workoutVolume(w) {
  let v = 0;
  for (const e of w.exercises) for (const s of working(e.sets)) v += (s.w || 0) * (s.r || 0);
  return v;
}
export const workoutSets = (w) => w.exercises.reduce((n, e) => n + e.sets.length, 0);

/** Suggest the next target from the last session: add weight once reps are met, else add a rep. */
export function suggestion(exId, repRange) {
  const last = lastSets(exId);
  if (!last) return null;
  const sets = working(last.sets);
  if (!sets.length) return null;
  const top = Math.max(...sets.map((s) => s.w || 0));
  const atTop = sets.filter((s) => (s.w || 0) === top);
  const minReps = Math.min(...atTop.map((s) => s.r || 0));
  const hi = parseInt(String(repRange || '').split('-').pop(), 10) || 12;
  if (top <= 0) return { kg: 0, reps: minReps + 1, up: false };
  if (minReps >= hi) {
    const step = S.settings.unit === 'kg' ? 2.5 : 5 / 2.2046226;
    const lo = parseInt(String(repRange || '').split('-')[0], 10) || Math.max(1, hi - 4);
    return { kg: top + step, reps: lo, up: true };
  }
  return { kg: top, reps: minReps + 1, up: false };
}

// ---------- days, streaks, weeks ----------
export function workoutDays() {
  return new Set(D.workouts.map((w) => dkey(new Date(w.start))));
}
function activeDays() {
  const days = workoutDays();
  for (const [k, v] of Object.entries(D.foodLog)) if (v.length) days.add(k);
  return days;
}
/** Days in a row with a workout or food logged. Today not yet logged does not break it. */
export function streak() {
  const days = activeDays();
  let k = today();
  if (!days.has(k)) k = addDays(k, -1);
  let n = 0;
  while (days.has(k)) {
    n++;
    k = addDays(k, -1);
  }
  return n;
}
/** Longest run of active days ever. */
export function bestStreak() {
  const days = [...activeDays()].sort();
  let best = 0, run = 0, prev = null;
  for (const k of days) {
    run = prev && addDays(prev, 1) === k ? run + 1 : 1;
    best = Math.max(best, run);
    prev = k;
  }
  return best;
}
/** The first day there is any record of, so earlier days are not counted as missed. */
export function firstDayKey() {
  const ks = [dkey(new Date(D.createdAt || Date.now()))];
  if (D.workouts.length) ks.push(dkey(new Date(D.workouts[0].start)));
  const food = Object.keys(D.foodLog).filter((k) => D.foodLog[k].length).sort()[0];
  if (food) ks.push(food);
  if (D.weights.length) ks.push(D.weights[0].d);
  return ks.sort()[0];
}
/**
 * How a day went: 'good', 'warn', 'bad', 'none' or 'future'.
 * mode 'all' = overall, 'training' = workouts only, 'food' = nutrition only.
 */
export function dayStatus(k, mode = 'all', trained = workoutDays(), start = firstDayKey()) {
  const now = today();
  if (k > now) return 'future';
  const did = trained.has(k), logged = (D.foodLog[k] || []).length > 0, hit = logged && onTarget(k);
  if (mode === 'training') return did ? 'good' : 'none';
  if (mode === 'food') {
    if (!logged) return 'none';
    if (hit) return 'good';
    const T = D.targets.kcal || 1;
    return Math.abs(dayTotals(k).kcal - T) / T <= 0.2 ? 'warn' : 'bad';
  }
  if (did || hit) return 'good';
  if (logged) return 'warn';
  return k < now && k >= start ? 'bad' : 'none';
}
export function weekStart(k = today()) {
  const d = parseKey(k);
  const shift = (d.getDay() + 6) % 7; // Monday first
  return addDays(k, -shift);
}
export function weekDays(k = today()) {
  const s = weekStart(k);
  return Array.from({ length: 7 }, (_, i) => addDays(s, i));
}

// ---------- nutrition ----------
export function dayTotals(k) {
  const t = { kcal: 0, p: 0, c: 0, f: 0 };
  for (const e of D.foodLog[k] || []) {
    t.kcal += e.kcal * e.qty;
    t.p += e.p * e.qty;
    t.c += e.c * e.qty;
    t.f += e.f * e.qty;
  }
  return t;
}
export function onTarget(k) {
  const t = dayTotals(k);
  if (!t.kcal) return false;
  const T = D.targets;
  return Math.abs(t.kcal - T.kcal) <= T.kcal * 0.1 && t.p >= T.p * 0.9;
}

/** Starting targets from body stats (Mifflin-St Jeor). */
export function targetsFromProfile(p, kg) {
  const bmr = 10 * kg + 6.25 * p.height - 5 * p.age + (p.sex === 'f' ? -161 : 5);
  const adj = { lose: -450, maintain: 0, gain: 300 }[p.goal] ?? 0;
  const kcal = Math.max(1200, Math.round((bmr * p.activity + adj) / 10) * 10);
  const protein = Math.round(kg * 2);
  const fat = Math.round((kcal * 0.27) / 9);
  const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));
  return { kcal, p: protein, c: carbs, f: fat };
}

const r1 = (n) => Math.round(n * 10) / 10;
/** Protein and fat as grams per kg of body weight; carbs take whatever calories are left. */
export function macroPlan(kcal, kg, pk, fk) {
  const p = Math.round(kg * pk), f = Math.round(kg * fk);
  const c = Math.round((kcal - p * 4 - f * 9) / 4);
  return { kcal, p, f, c: Math.max(0, c), short: c < 0 };
}
/** The per-kg rates behind the current targets: the saved ones, or worked out from today's grams and weight. */
export function macroCfg() {
  if (S.settings.macro) return S.settings.macro;
  const kg = latestWeight();
  if (!kg) return { mode: 'custom', pk: 2, fk: 0.9, auto: true };
  return { mode: 'weight', pk: r1(S.targets.p / kg), fk: r1(S.targets.f / kg), auto: true };
}
export const macroFromTargets = (kg) => ({ mode: 'weight', pk: r1(S.targets.p / kg), fk: r1(S.targets.f / kg), auto: true });
/**
 * Re-fit the gram targets to the current weight and calories.
 * Returns the new targets when they changed, otherwise null.
 */
export function applyMacros(onlyIfAuto = false) {
  const m = macroCfg(), kg = S.weights.length ? S.weights[S.weights.length - 1].kg : null;
  if (m.mode !== 'weight' || !kg || (onlyIfAuto && m.auto === false)) return null;
  const t = macroPlan(S.targets.kcal, kg, m.pk, m.fk), T = S.targets;
  if (t.p === T.p && t.c === T.c && t.f === T.f) return null;
  S.targets = { kcal: T.kcal, p: t.p, c: t.c, f: t.f };
  return S.targets;
}

export function latestWeight() {
  return D.weights.length ? D.weights[D.weights.length - 1].kg : null;
}

/**
 * Estimate daily energy burn from what was eaten and how weight moved.
 * Needs about two weeks of food logs and several weigh-ins.
 */
export function adaptive() {
  const end = today();
  const start = addDays(end, -27);
  const logged = [];
  for (let k = start; k <= end; k = addDays(k, 1)) {
    const t = dayTotals(k);
    if (t.kcal > 600) logged.push(t.kcal);
  }
  const ws = D.weights.filter((w) => w.d >= start);
  const need = { days: 10, weighIns: 4 };
  const span = ws.length > 1 ? (parseKey(ws[ws.length - 1].d) - parseKey(ws[0].d)) / 864e5 : 0;
  if (logged.length < need.days || ws.length < need.weighIns || span < 10) {
    return { ready: false, days: logged.length, weighIns: ws.length, need };
  }
  // least-squares slope, kg per day
  const xs = ws.map((w) => (parseKey(w.d) - parseKey(ws[0].d)) / 864e5);
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
  const my = ws.reduce((a, b) => a + b.kg, 0) / ws.length;
  let num = 0, den = 0;
  xs.forEach((x, i) => {
    num += (x - mx) * (ws[i].kg - my);
    den += (x - mx) ** 2;
  });
  const slope = den ? num / den : 0;
  const intake = logged.reduce((a, b) => a + b, 0) / logged.length;
  const burn = Math.round((intake - slope * 7700) / 10) * 10;
  const adj = { lose: -450, maintain: 0, gain: 300 }[D.profile.goal] ?? 0;
  return { ready: true, burn, intake: Math.round(intake), perWeek: slope * 7, suggested: Math.max(1200, burn + adj) };
}

// ---------- weekly score (fair: rewards consistency and improvement, not raw weight) ----------
export function weeklyScore(k = today()) {
  const days = weekDays(k);
  const inWeek = (ts) => days.includes(dkey(new Date(ts)));
  const ws = D.workouts.filter((w) => inWeek(w.start));
  const prs = ws.reduce((n, w) => n + (w.prs ? w.prs.length : 0), 0);
  const nutrition = days.filter(onTarget).length;
  const logDays = days.filter((d) => (D.foodLog[d] || []).length || ws.some((w) => dkey(new Date(w.start)) === d)).length;
  const parts = [
    { label: 'Workouts', count: ws.length, each: 20, cap: 6 },
    { label: 'Days on nutrition target', count: nutrition, each: 10, cap: 7 },
    { label: 'Personal records', count: prs, each: 15, cap: 6 },
    { label: 'Days logged', count: logDays, each: 5, cap: 7 },
  ].map((p) => ({ ...p, points: Math.min(p.count, p.cap) * p.each }));
  return { total: parts.reduce((n, p) => n + p.points, 0), parts, workouts: ws.length };
}

/** A person's week in numbers, for the leaderboard and head-to-head. */
export function weekStats(k = today()) {
  const days = weekDays(k);
  const ws = D.workouts.filter((w) => days.includes(dkey(new Date(w.start))));
  const score = weeklyScore(k);
  return {
    score: score.total,
    workouts: ws.length,
    volume: ws.reduce((n, w) => n + workoutVolume(w), 0),
    records: ws.reduce((n, w) => n + (w.prs ? w.prs.length : 0), 0),
    streak: streak(),
    live: !!D.active,
    last: D.workouts.length ? D.workouts[D.workouts.length - 1].start : 0,
  };
}

/** Totals between two dates (inclusive), used for challenges and recaps. */
export function rangeStats(start, end) {
  const inR = (k) => k >= start && k <= end;
  const ws = D.workouts.filter((w) => inR(dkey(new Date(w.start))));
  const days = new Set(ws.map((w) => dkey(new Date(w.start))));
  let protein = 0, target = 0;
  for (const [k, v] of Object.entries(D.foodLog)) {
    if (!inR(k) || !v.length) continue;
    days.add(k);
    if (dayTotals(k).p >= D.targets.p * 0.9) protein++;
    if (onTarget(k)) target++;
  }
  const prs = ws.reduce((n, w) => n + (w.prs ? w.prs.length : 0), 0);
  return {
    workouts: ws.length,
    volume: ws.reduce((n, w) => n + workoutVolume(w), 0),
    active_days: days.size,
    protein_days: protein,
    score: ws.length * 20 + target * 10 + prs * 15 + days.size * 5,
  };
}

/** Working sets per muscle group this week. */
export function muscleSplit(k = today()) {
  const days = weekDays(k), out = {};
  for (const g of Object.keys(GROUPS)) out[g] = 0;
  for (const w of D.workouts) {
    if (!days.includes(dkey(new Date(w.start)))) continue;
    for (const e of w.exercises) {
      const m = exById(e.exId).muscle;
      const g = Object.keys(GROUPS).find((x) => GROUPS[x].includes(m));
      if (g) out[g] += e.sets.filter((s) => s.t !== 'w').length;
    }
  }
  return out;
}

// ---------- smart workout ----------
/** Days since each muscle group was last trained (Infinity if never). */
export function groupRecency() {
  const now = Date.now();
  const out = {};
  for (const [g, muscles] of Object.entries(GROUPS)) {
    let last = 0;
    for (const w of D.workouts) {
      if (w.exercises.some((e) => muscles.includes(exById(e.exId).muscle))) last = Math.max(last, w.start);
    }
    out[g] = last ? (now - last) / 864e5 : Infinity;
  }
  return out;
}

/** Build a session from the muscle groups rested longest, preferring exercises the user already does. */
export function smartWorkout(count = 3) {
  const rec = groupRecency();
  const order = Object.keys(GROUPS).filter((g) => g !== 'Core').sort((a, b) => rec[b] - rec[a]);
  const picks = order.slice(0, count);
  const used = new Map();
  for (const w of D.workouts) for (const e of w.exercises) used.set(e.exId, (used.get(e.exId) || 0) + 1);
  const items = [];
  for (const g of picks) {
    const pool = allExercises().filter((e) => GROUPS[g].includes(e.muscle));
    pool.sort((a, b) => (used.get(b.id) || 0) - (used.get(a.id) || 0) || Number(b.staple) - Number(a.staple));
    const chosen = [];
    for (const e of pool) {
      // spread across the muscles inside a group (e.g. biceps and triceps)
      if (chosen.length < 2 && !chosen.some((c) => c.muscle === e.muscle && GROUPS[g].length > 1)) chosen.push(e);
    }
    for (const e of pool) if (chosen.length < 2 && !chosen.includes(e)) chosen.push(e);
    chosen.forEach((e) => items.push({ exId: e.id, sets: 3, reps: '8-12' }));
  }
  return { name: picks.join(' + '), groups: picks, items, recency: rec };
}

// ---------- tools ----------
export function plates(targetKg, barKg, unit) {
  const sizes = unit === 'kg' ? [25, 20, 15, 10, 5, 2.5, 1.25] : [45, 35, 25, 10, 5, 2.5];
  let side = (targetKg - barKg) / 2;
  const out = [];
  if (side < 0) return { out, left: 0, ok: false };
  for (const p of sizes) {
    while (side >= p - 1e-9) {
      out.push(p);
      side -= p;
    }
  }
  return { out, left: side * 2, ok: true };
}

export function warmupSets(workKg, unit) {
  const step = unit === 'kg' ? 2.5 : 5;
  const inUnit = unit === 'kg' ? workKg : workKg * 2.2046226;
  const round = (v) => Math.max(step, Math.round(v / step) * step);
  return [[0.4, 8], [0.6, 5], [0.8, 3]].map(([pct, r]) => {
    const v = round(inUnit * pct);
    return { t: 'w', w: unit === 'kg' ? v : v / 2.2046226, r, done: false };
  });
}
