'use strict';
// The round button rests at the left or right edge of a screen, never in the middle. Pure sums, no side effects.
const PAD = 38, SIZE = 64;
const clamp = v => Math.max(0, Math.min(1, v));
/** Which edge is nearer: 0 = left, 1 = right. */
const side = x => (Number.isFinite(+x) && +x < 0.5 ? 0 : 1);
/** The place to keep after he lets go of the button (b = its box, a = the work area of that screen). */
function rest(b, a) {
  const part = (v, from, size) => clamp((v + SIZE / 2 - from - PAD) / Math.max(1, size - 2 * PAD));
  return { x: side(part(b.x, a.x, a.width)), y: part(b.y, a.y, a.height) };
}
/** Steps from one box to the next, quick at first and soft at the end. The last step is exactly the goal. */
function slide(from, to, n = 14) {
  const out = [];
  for (let i = 1; i <= n; i++) { const k = 1 - Math.pow(1 - i / n, 3); out.push({ x: Math.round(from.x + (to.x - from.x) * k), y: Math.round(from.y + (to.y - from.y) * k) }); }
  return out;
}
module.exports = { side, rest, slide, PAD, SIZE };
