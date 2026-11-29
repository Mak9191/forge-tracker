// Daily targets: protein and fat set per kg of body weight (carbs get the rest), or typed in by hand.
import { S, save, showW, unit } from '../store.js';
import { A, bus, esc, icon, sheet, setSheet, sheetEl, closeSheet, toast, num } from '../ui.js';
import { latestWeight, macroPlan, macroCfg } from '../calc.js';

const td = { mode: 'weight', kcal: 0, pk: 2, fk: 0.9, auto: true, p: 0, c: 0, f: 0, kg: null };
const PRESETS = [['Balanced', 1.6, 0.9], ['Build muscle', 2, 0.9], ['Lean out', 2.4, 0.7]];
const LIMITS = { pk: [0.8, 3.5], fk: [0.4, 2] };
const r1 = (n) => Math.round(n * 10) / 10;

const plan = () => (td.mode === 'weight' && td.kg ? macroPlan(td.kcal, td.kg, td.pk, td.fk) : { kcal: td.kcal, p: td.p, c: td.c, f: td.f, short: false });

function splitHTML(t) {
  const kp = t.p * 4, kc = t.c * 4, kf = t.f * 9, sum = kp + kc + kf || 1;
  const pct = (v) => Math.round((v / sum) * 100);
  return `<div class="split"><i class="p" style="flex:${kp || 0.001}"></i><i class="c" style="flex:${kc || 0.001}"></i><i class="f" style="flex:${kf || 0.001}"></i></div>
    <div class="split-key tnum"><span><i class="sw p"></i>Protein ${pct(kp)}%</span><span><i class="sw c"></i>Carbs ${pct(kc)}%</span><span><i class="sw f"></i>Fat ${pct(kf)}%</span></div>`;
}
/** The part that changes as you adjust things. */
function outHTML() {
  const t = plan();
  if (td.mode === 'weight') {
    if (!td.kg) {
      return `<div class="card flat"><div class="card-title">Log your weight first</div><p class="muted sm" style="margin:4px 0 12px">Targets by body weight need to know what you weigh.</p>
        <button class="btn soft sm" data-a="wt.log">${icon('plus', 16)} Log body weight</button></div>`;
    }
    const row = (cls, name, hint, key, grams) => `<div class="mrow"><div class="row-main"><div class="row-title"><i class="sw ${cls}"></i>${name}</div><div class="row-sub">${hint}</div></div>
      ${key ? `<div class="stepper"><button data-a="tg.step" data-k="${key}" data-d="-0.1" aria-label="Less ${name}">${icon('minus', 16)}</button><span class="tnum">${td[key].toFixed(1)}<small> g/kg</small></span><button data-a="tg.step" data-k="${key}" data-d="0.1" aria-label="More ${name}">${icon('plus', 16)}</button></div>` : ''}
      <b class="mrow-g tnum">${num(grams)} g</b></div>`;
    return `<div class="chips">${PRESETS.map(([n, pk, fk]) => `<button class="chip${td.pk === pk && td.fk === fk ? ' on' : ''}" data-a="tg.preset" data-pk="${pk}" data-fk="${fk}">${n}</button>`).join('')}</div>
      ${row('p', 'Protein', 'Builds muscle', 'pk', t.p)}
      ${row('f', 'Fat', 'Steady energy', 'fk', t.f)}
      ${row('c', 'Carbs', `Gets the rest · ${r1(t.c / td.kg).toFixed(1)} g/kg`, null, t.c)}
      ${t.short ? `<p class="warn-line">${icon('bolt', 14)} Protein and fat already use more than ${num(td.kcal)} kcal. Raise calories or lower a rate.</p>` : ''}
      ${splitHTML(t)}`;
  }
  const kcalOf = Math.round(td.p * 4 + td.c * 4 + td.f * 9), diff = kcalOf - td.kcal;
  return `<div class="grid3">${[['p', 'Protein, g'], ['c', 'Carbs, g'], ['f', 'Fat, g']].map(([k, l]) => `<label class="field"><span>${l}</span><input class="input" inputmode="numeric" data-in="tg.g" data-k="${k}" value="${td[k]}"></label>`).join('')}</div>
    <p class="muted sm" id="tg-sum" style="margin:-2px 2px 12px">${sumLine(kcalOf, diff)}</p>${splitHTML(t)}`;
}
const sumLine = (kcalOf, diff) => `These add up to ${num(kcalOf)} kcal${Math.abs(diff) > 50 ? `, ${num(Math.abs(diff))} ${diff > 0 ? 'more' : 'less'} than your calorie target` : ', which matches your calorie target'}.`;

function html() {
  const u = unit();
  return `<h2 class="sh-title">Daily targets</h2>
    <p class="muted sm" style="margin:4px 0 12px">${td.mode === 'weight' ? (td.kg ? `Worked out from your body weight of <b class="tx tnum">${showW(td.kg, 1)} ${u}</b>.` : 'Worked out from your body weight.') : 'Type the grams you want each day.'}</p>
    <div class="seg wide" style="margin-bottom:14px"><button class="${td.mode === 'weight' ? 'on' : ''}" data-a="tg.mode" data-m="weight">By body weight</button><button class="${td.mode === 'custom' ? 'on' : ''}" data-a="tg.mode" data-m="custom">My own grams</button></div>
    <label class="field"><span>Calories per day</span><input class="input" inputmode="numeric" data-in="tg.kcal" value="${td.kcal}"></label>
    <div id="tg-out">${outHTML()}</div>
    ${td.mode === 'weight' && td.kg ? `<div class="mrow last"><div class="row-main"><div class="row-title">Follow my weight</div><div class="row-sub">Re-work protein and fat each time you log a new weight</div></div>
      <button class="switch${td.auto ? ' on' : ''}" data-a="tg.auto" role="switch" aria-checked="${td.auto}"><i></i></button></div>` : ''}
    <button class="btn primary block" data-a="tg.save" style="margin-top:16px">Save targets</button>
    <button class="btn ghost block" data-a="tg.calc" style="margin-top:8px">Work out calories from my body stats</button>`;
}
const drawOut = () => {
  const el = sheetEl(), out = el && el.querySelector('#tg-out');
  if (out) out.innerHTML = outHTML();
};

A['set.targets'] = () => {
  const m = macroCfg(), T = S.targets;
  Object.assign(td, { mode: m.mode, pk: m.pk, fk: m.fk, auto: m.auto !== false, kcal: T.kcal, p: T.p, c: T.c, f: T.f, kg: latestWeight() });
  sheet(html(), { tall: true });
};
A['tg.mode'] = ({ m }) => {
  if (m === 'custom' && td.mode === 'weight' && td.kg) Object.assign(td, plan()); // start from the worked-out grams
  td.mode = m;
  setSheet(html());
};
A['tg.kcal'] = (_, el) => {
  td.kcal = Math.max(0, Math.round(parseFloat(el.value) || 0));
  drawOut();
};
A['tg.step'] = ({ k, d }) => {
  const [lo, hi] = LIMITS[k];
  td[k] = Math.min(hi, Math.max(lo, r1(td[k] + Number(d))));
  drawOut();
};
A['tg.preset'] = ({ pk, fk }) => {
  td.pk = Number(pk);
  td.fk = Number(fk);
  drawOut();
};
A['tg.g'] = ({ k }, el) => {
  td[k] = Math.max(0, Math.round(parseFloat(el.value) || 0));
  const kcalOf = Math.round(td.p * 4 + td.c * 4 + td.f * 9);
  const line = sheetEl().querySelector('#tg-sum');
  if (line) line.textContent = sumLine(kcalOf, kcalOf - td.kcal);
};
A['tg.auto'] = () => {
  td.auto = !td.auto;
  setSheet(html());
};
A['tg.save'] = () => {
  if (td.kcal < 800) return toast('Calories look too low');
  if (td.mode === 'weight' && !td.kg) return toast('Log your weight, or switch to your own grams');
  const t = plan();
  if (t.short) return toast('Protein and fat use more than your calories. Adjust and try again.');
  S.targets = { kcal: td.kcal, p: t.p, c: t.c, f: t.f };
  S.settings.macro = { mode: td.mode, pk: td.pk, fk: td.fk, auto: td.auto };
  save();
  closeSheet();
  bus.refresh();
  toast(`Targets saved: protein ${t.p} g, carbs ${t.c} g, fat ${t.f} g`);
};
