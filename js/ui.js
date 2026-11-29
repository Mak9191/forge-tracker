// Shared UI pieces: icons, sheets, toasts, charts, formatting.

export const A = {};                         // action handlers, by name
export const bus = { refresh() {}, go() {} }; // set by app.js

export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const num = (n, dp = 0) => Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: dp });

const P = {
  home: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  dumbbell: 'M6.5 6.5v11M3.5 9v6M17.5 6.5v11M20.5 9v6M6.5 12h11',
  food: 'M6 3v6a2.5 2.5 0 0 0 5 0V3M8.5 3v18M17 21V3c-2.2 1.5-3.5 4.5-3.5 8H17',
  users: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c0-3.3 2.9-6 6.5-6s6.5 2.700 6.500 6M16 4.300a3.500 3.500 0 0 1 0 6.400M18 14.300c2.100.8 3.500 2.900 3.500 5.700',
  user: 'M12 11.500a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.500 20.500c0-3.600 3.400-6.500 7.500-6.500s7.500 2.900 7.500 6.500',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  check: 'M5 12.500l4.500 4.500L19 7.500',
  x: 'M6 6l12 12M18 6L6 18',
  chev: 'M9 5l7 7-7 7',
  left: 'M15 5l-7 7 7 7',
  down: 'M5 9l7 7 7-7',
  heart: 'M12 20.500s-7.500-4.600-7.500-10.200A4.300 4.300 0 0 1 12 7.600a4.300 4.300 0 0 1 7.500 2.700c0 5.600-7.500 10.200-7.500 10.200z',
  heartOn: 'M12 20.500s-7.500-4.600-7.500-10.200A4.300 4.300 0 0 1 12 7.600a4.300 4.300 0 0 1 7.500 2.700c0 5.600-7.500 10.200-7.500 10.200z',
  chat: 'M4 5h16v11H9l-5 4z',
  feed: 'M4 6h16M4 12h16M4 18h10',
  flag: 'M5 21V4M5 4h12l-2.500 4 2.500 4H5',
  planet: 'M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM6.200 14.800C3.800 16 2.500 17.200 3 18c.7 1.300 5.300.2 10.200-2.500S21.700 9.300 21 8c-.4-.8-2.200-.700-4.700 0',
  pen: 'M4 20l1-4L16 5l3 3L8 19zM14 7l3 3',
  gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12a7 7 0 0 0-.1-1.200l2-1.500-2-3.400-2.300.9a7 7 0 0 0-2.100-1.200L14 3h-4l-.5 2.600a7 7 0 0 0-2.100 1.200l-2.300-.9-2 3.400 2 1.500a7 7 0 0 0 0 2.400l-2 1.500 2 3.400 2.300-.9a7 7 0 0 0 2.100 1.200L10 21h4l.5-2.600a7 7 0 0 0 2.100-1.200l2.300.9 2-3.400-2-1.500c.1-.4.1-.8.1-1.200z',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
  flame: 'M12 21c3.900 0 6.500-2.600 6.500-6.200 0-2.600-1.500-4.400-3-6-.4 1.600-1.200 2.400-2.200 2.900.3-3-1-6-3.800-8.200.2 3-1.500 4.800-2.800 6.500-1.100 1.500-1.200 3-1.200 4.800C5.500 18.400 8.100 21 12 21z',
  drop: 'M12 3.500c3 3.700 6 6.800 6 10.500a6 6 0 0 1-12 0c0-3.700 3-6.800 6-10.500z',
  trash: 'M4 7h16M9 7V4.500h6V7M6.500 7l.8 12.500h9.400l.8-12.500',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4',
  scan: 'M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M8 8v8M12 8v8M16 8v8',
  spark: 'M12 3l1.800 5.200L19 10l-5.200 1.800L12 17l-1.800-5.200L5 10l5.200-1.800zM19 16l.7 2.300 2.300.7-2.300.7L19 22l-.7-2.300L16 19l2.300-.7z',
  trophy: 'M8 4h8v5a4 4 0 0 1-8 0zM8 6H4.500c0 3 1.500 4.500 3.500 4.500M16 6h3.500c0 3-1.500 4.500-3.500 4.500M12 13v4M8.500 20h7M10 17h4',
  sliders: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 4.500v5M8 14.500v5',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  scale: 'M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM8.500 9.500a5 5 0 0 1 7 0L13 12h-2z',
  disc: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  bolt: 'M13 3 5 13.500h6L10 21l8.500-11h-6z',
  up: 'M12 19V5M6 11l6-6 6 6',
  download: 'M12 4v11M7 10.500l5 5 5-5M5 20h14',
  upload: 'M12 16V5M7 9.500l5-5 5 5M5 20h14',
  bell: 'M6 16V11a6 6 0 0 1 12 0v5l1.500 2h-15zM10 20.500a2 2 0 0 0 4 0',
  ruler: 'M3.500 15.500 15.500 3.500l5 5-12 12zM7.500 11.500l2 2M10.500 8.500l2 2M13.500 5.500l2 2',
};
export function icon(name, size = 20, sw = 1.75) {
  const w = name === 'more' ? 2.6 : sw;
  return `<svg class="ic" width="${size}" height="${size}" viewBox="0 0 24 24" fill="${name === 'heartOn' ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${P[name] || ''}"/></svg>`;
}

// ---------- dates ----------
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const shortDate = (d) => `${MON[d.getMonth()]} ${d.getDate()}`;
export const longDate = (d) => `${DAY[d.getDay()]}, ${MON[d.getMonth()]} ${d.getDate()}`;
export const dayName = (d) => DAY[d.getDay()];
export function ago(ts) {
  const days = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(ts).setHours(0, 0, 0, 0)) / 864e5);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days} days ago`;
  return shortDate(new Date(ts));
}
export function clock(sec) {
  sec = Math.max(0, Math.round(sec));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  const p = (n) => String(n).padStart(2, '0');
  return h ? `${h}:${p(m)}:${p(s)}` : `${m}:${p(s)}`;
}
export function duration(ms) {
  const m = Math.round(ms / 60000);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
}

// ---------- sheets (bottom modals), stackable ----------
const stack = [];
export function sheet(html, { onClose, tall = false } = {}) {
  const root = document.getElementById('sheets');
  const el = document.createElement('div');
  el.className = 'sheet-wrap';
  el.innerHTML = `<div class="sheet-back" data-a="sheet.close"></div>
    <div class="sheet${tall ? ' tall' : ''}" role="dialog" aria-modal="true"><div class="grab"></div><div class="sheet-body">${html}</div></div>`;
  root.appendChild(el);
  stack.push({ el, onClose });
  requestAnimationFrame(() => el.classList.add('open'));
  return el;
}
export function setSheet(html) {
  const top = stack[stack.length - 1];
  if (top) top.el.querySelector('.sheet-body').innerHTML = html;
}
export function sheetEl() {
  const top = stack[stack.length - 1];
  return top ? top.el : null;
}
export function closeSheet() {
  const top = stack.pop();
  if (!top) return;
  top.el.classList.remove('open');
  top.onClose && top.onClose();
  setTimeout(() => top.el.remove(), 320);
}
export function closeAllSheets() {
  while (stack.length) closeSheet();
}
A['sheet.close'] = closeSheet;
addEventListener('keydown', (e) => e.key === 'Escape' && closeSheet());

export function confirmSheet({ title, text, yes = 'Confirm', danger = false, onYes }) {
  A['confirm.yes'] = () => {
    closeSheet();
    onYes();
  };
  sheet(`<h2 class="sh-title">${esc(title)}</h2><p class="muted" style="margin:6px 0 22px">${esc(text)}</p>
    <button class="btn ${danger ? 'danger' : 'primary'} block" data-a="confirm.yes">${esc(yes)}</button>
    <button class="btn ghost block" data-a="sheet.close" style="margin-top:8px">Cancel</button>`);
}

let toastT;
export function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastT);
  toastT = setTimeout(() => el.classList.remove('show'), 2200);
}

// ---------- progress ring ----------
export function ring(frac, size, stroke, inner = '') {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r;
  const f = Math.max(0, Math.min(1, frac || 0));
  return `<div class="ring" style="width:${size}px;height:${size}px">
    <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
      <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--track)" stroke-width="${stroke}"/>
      <circle class="ring-val" cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--accent)" stroke-width="${stroke}"
        style="--c:${c}" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - f)}" transform="rotate(-90 ${size / 2} ${size / 2})"/>
    </svg><div class="ring-in">${inner}</div></div>`;
}

// ---------- charts ----------
const charts = new Map();
let chartN = 0;
export function resetCharts() {
  charts.clear();
}

/** Single-series line chart. pts: [{ t: ms, y: number }] */
export function lineChart(pts, { fmt = (v) => num(v, 1), unit = '', empty = 'Not enough data yet' } = {}) {
  if (pts.length < 2) return `<div class="chart-empty">${esc(empty)}</div>`;
  const W = 340, H = 170, L = 6, R = 44, T = 14, B = 24;
  const ys = pts.map((p) => p.y);
  let lo = Math.min(...ys), hi = Math.max(...ys);
  const pad = (hi - lo || Math.abs(hi) * 0.1 || 1) * 0.18;
  lo -= pad;
  hi += pad;
  const t0 = pts[0].t, t1 = pts[pts.length - 1].t || t0 + 1;
  const X = (t) => L + ((t - t0) / (t1 - t0 || 1)) * (W - L - R);
  const Y = (v) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
  const xy = pts.map((p) => [X(p.t), Y(p.y)]);
  const line = xy.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('');
  const area = `${line}L${xy[xy.length - 1][0].toFixed(1)} ${H - B}L${xy[0][0].toFixed(1)} ${H - B}Z`;
  const grid = [0, 0.5, 1].map((g) => {
    const v = lo + (hi - lo) * (1 - g), y = T + g * (H - T - B);
    return `<line x1="${L}" x2="${W - R}" y1="${y}" y2="${y}" class="grid"/><text x="${W - R + 8}" y="${y + 3.5}" class="axis">${esc(fmt(v))}</text>`;
  }).join('');
  const first = new Date(pts[0].t), last = new Date(pts[pts.length - 1].t);
  const [ex, ey] = xy[xy.length - 1];
  const id = 'c' + ++chartN;
  charts.set(id, { pts, xy, W, fmt, unit });
  return `<div class="chart" data-chart="${id}">
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Line chart">
      <defs><linearGradient id="${id}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--accent)" stop-opacity=".16"/><stop offset="1" stop-color="var(--accent)" stop-opacity="0"/></linearGradient></defs>
      ${grid}
      <path d="${area}" fill="url(#${id}g)"/>
      <path d="${line}" class="line"/>
      <circle cx="${ex}" cy="${ey}" r="4.500" class="dot"/>
      <line class="cross" y1="${T}" y2="${H - B}" x1="0" x2="0"/><circle class="cross-dot dot" r="4.500" cx="0" cy="0"/>
      <text x="${L}" y="${H - 6}" class="axis">${esc(shortDate(first))}</text>
      <text x="${W - R}" y="${H - 6}" class="axis" text-anchor="end">${esc(shortDate(last))}</text>
    </svg><div class="tip"></div></div>`;
}

function chartMove(e) {
  const el = e.target.closest && e.target.closest('.chart');
  if (!el) return;
  const c = charts.get(el.dataset.chart);
  if (!c) return;
  const box = el.querySelector('svg').getBoundingClientRect();
  const x = ((e.clientX - box.left) / box.width) * c.W;
  let best = 0;
  c.xy.forEach(([px], i) => {
    if (Math.abs(px - x) < Math.abs(c.xy[best][0] - x)) best = i;
  });
  const [px, py] = c.xy[best];
  el.classList.add('hover');
  const cross = el.querySelector('.cross'), dot = el.querySelector('.cross-dot'), tip = el.querySelector('.tip');
  cross.setAttribute('x1', px);
  cross.setAttribute('x2', px);
  dot.setAttribute('cx', px);
  dot.setAttribute('cy', py);
  tip.innerHTML = `<b>${esc(c.fmt(c.pts[best].y))}${c.unit ? ' ' + esc(c.unit) : ''}</b><span>${esc(shortDate(new Date(c.pts[best].t)))}</span>`;
  const left = (px / c.W) * box.width;
  tip.style.left = Math.max(44, Math.min(box.width - 44, left)) + 'px';
}
document.addEventListener('pointermove', chartMove);
document.addEventListener('pointerdown', chartMove);
document.addEventListener('pointerout', (e) => {
  const el = e.target.closest && e.target.closest('.chart');
  if (el && !el.contains(e.relatedTarget)) el.classList.remove('hover');
});

/** Bar chart. bars: [{ label, v, tip }] */
export function barChart(bars) {
  const W = 340, H = 150, L = 6, R = 6, T = 20, B = 24;
  const max = Math.max(1, ...bars.map((b) => b.v));
  const slot = (W - L - R) / bars.length, bw = Math.min(22, slot - 8);
  const body = bars.map((b, i) => {
    const h = b.v ? Math.max(6, (b.v / max) * (H - T - B)) : 2;
    const x = L + i * slot + (slot - bw) / 2, y = H - B - h, r = Math.min(4, h / 2);
    const last = i === bars.length - 1;
    const path = `M${x} ${H - B}V${y + r}a${r} ${r} 0 0 1 ${r}-${r}h${bw - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}V${H - B}Z`;
    return `<g class="bar-g" data-tip="${esc(b.tip)}" tabindex="0"><rect x="${L + i * slot}" y="0" width="${slot}" height="${H - B}" fill="transparent"/>
      <path d="${path}" class="bar${b.v ? '' : ' zero'}${last ? ' now' : ''}"/>
      ${last || b.v === max ? `<text x="${x + bw / 2}" y="${y - 6}" class="axis val" text-anchor="middle">${b.v}</text>` : ''}
      <text x="${x + bw / 2}" y="${H - 7}" class="axis" text-anchor="middle">${esc(b.label)}</text></g>`;
  }).join('');
  return `<div class="chart bars"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Bar chart"><line x1="${L}" x2="${W - R}" y1="${H - B}" y2="${H - B}" class="grid"/>${body}</svg></div>`;
}

// floating tooltip for anything with data-tip
let tipT;
function showTip(e) {
  const el = e.target.closest && e.target.closest('[data-tip]');
  const tip = document.getElementById('tip');
  if (!el) return;
  const b = el.getBoundingClientRect();
  tip.textContent = el.dataset.tip;
  tip.style.left = Math.max(70, Math.min(innerWidth - 70, b.left + b.width / 2)) + 'px';
  tip.style.top = b.top - 8 + 'px';
  tip.classList.add('show');
  clearTimeout(tipT);
  tipT = setTimeout(() => tip.classList.remove('show'), 1800);
}
document.addEventListener('pointerover', showTip);
document.addEventListener('click', showTip);
document.addEventListener('focusin', showTip);

// ---------- small building blocks ----------
export const macroBar = (label, cls, val, target) => `
  <div class="macro">
    <div class="macro-top"><span class="macro-name"><i class="sw ${cls}"></i>${label}</span><span class="macro-val"><b>${num(val)}</b> / ${num(target)} g</span></div>
    <div class="track"><div class="fill ${cls}" style="width:${Math.min(100, target ? (val / target) * 100 : 0)}%"></div></div>
  </div>`;

export const emptyState = (ic, title, text, action = '') => `
  <div class="empty"><div class="empty-ic">${icon(ic, 24)}</div><h3>${esc(title)}</h3><p>${esc(text)}</p>${action}</div>`;

export function beep() {
  try {
    const C = window.AudioContext || window.webkitAudioContext;
    const ctx = new C();
    [0, 0.22].forEach((at) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = 880;
      o.connect(g);
      g.connect(ctx.destination);
      g.gain.setValueAtTime(0.0001, ctx.currentTime + at);
      g.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + at + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + at + 0.16);
      o.start(ctx.currentTime + at);
      o.stop(ctx.currentTime + at + 0.18);
    });
    setTimeout(() => ctx.close(), 800);
  } catch {}
}
