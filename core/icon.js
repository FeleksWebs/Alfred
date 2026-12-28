'use strict';
// Draws the small icon near the clock from dots, by code. No picture files.
const PI2 = Math.PI * 2;
const COL = { white: [255, 255, 255], yellow: [255, 214, 64], violet: [190, 146, 255], green: [79, 209, 139], orange: [255, 177, 61], red: [255, 107, 96], blue: [110, 168, 254], turquoise: [52, 216, 214] };
const ring = Array.from({ length: 16 }, (_, i) => [Math.cos(i / 16 * PI2) * 11, Math.sin(i / 16 * PI2) * 11, 1.75]).concat(Array.from({ length: 6 }, (_, i) => [Math.cos(i / 6 * PI2) * 4, Math.sin(i / 6 * PI2) * 4, 1.9]));
const mail = [...Array.from({ length: 7 }, (_, i) => [-12 + i * 4, -8]), ...Array.from({ length: 7 }, (_, i) => [-12 + i * 4, 8]), [-12, -4], [-12, 0], [-12, 4], [12, -4], [12, 0], [12, 4], [-8, -5], [-4, -1.5], [0, 1.5], [4, -1.5], [8, -5]].map(p => [...p, 1.75]);
const clock = [...Array.from({ length: 16 }, (_, i) => [Math.cos(i / 16 * PI2) * 11.5, Math.sin(i / 16 * PI2) * 11.5]), [0, 0], [0, -3.6], [0, -7], [3.4, 1.7], [6.4, 3.4], [0, 0]].map(p => [...p, 1.75]);
const SHAPES = { ring, mail, clock };
/** size x size pixels, BGRA with premultiplied alpha, ready for Electron. mix 0..1 flies the dots from the ring to the shape. */
function icon({ colour = 'white', shape = 'ring', mix = 1, scale = 1, size = 32, back = false } = {}) {
  const to = SHAPES[shape], n = Math.max(ring.length, to.length), px = Buffer.alloc(size * size * 4), k = size / 32, [r, g, b] = COL[colour];
  const dots = Array.from({ length: n }, (_, i) => { const a = ring[i % ring.length], c = to[i % to.length], s = Math.sin(mix * Math.PI) * 2.5, q = Math.atan2(a[1], a[0]) + 1; return [16 + (a[0] + (c[0] - a[0]) * mix + Math.cos(q) * s) * scale, 16 + (a[1] + (c[1] - a[1]) * mix + Math.sin(q) * s) * scale, (a[2] + (c[2] - a[2]) * mix) * scale]; });
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let a = 0, e = 0; const X = (x + .5) / k, Y = (y + .5) / k;
    for (const d of dots) { const h = Math.hypot(X - d[0], Y - d[1]); a = Math.max(a, Math.min(1, (d[2] - h) * k + .5)); e = Math.max(e, Math.min(1, (d[2] + 1.1 - h) * k + .5)); }
    let dark = Math.max(0, e) * .55; // a thin dark edge, so white dots also show on a light taskbar
    if (back) dark = Math.max(dark, Math.min(1, (15.5 - Math.hypot(X - 16, Y - 16)) * k + .5));
    a = Math.max(0, a); const A = a + dark * (1 - a), o = (y * size + x) * 4, base = back ? 22 : 11;
    px[o] = b * a + base * dark * (1 - a); px[o + 1] = g * a + base * dark * (1 - a); px[o + 2] = r * a + base * dark * (1 - a); px[o + 3] = A * 255;
  }
  return px;
}
module.exports = { icon, COL };
