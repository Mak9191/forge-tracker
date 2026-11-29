// Exercise photos: a round thumbnail for lists and a two-photo demo for the detail sheet.
import { EXERCISES } from './data.js';
import { icon } from './ui.js';

const HAS = new Set(EXERCISES.map((e) => e.id));
export const exImg = (id, n = 0) => `img/ex/${id}-${n}.jpg`;

export function thumb(id, cls = '') {
  return HAS.has(id)
    ? `<span class="ex-th ${cls}"><img src="${exImg(id)}" alt="" loading="lazy" onerror="this.remove()"></span>`
    : `<span class="ex-th ${cls}">${icon('dumbbell', 18)}</span>`;
}
/** Start and end position, cross-fading, so the movement is visible. */
export function demo(id) {
  if (!HAS.has(id)) return '';
  return `<div class="demo"><img src="${exImg(id, 0)}" alt="Start position"><img src="${exImg(id, 1)}" alt="End position" onerror="this.remove()"></div>`;
}
