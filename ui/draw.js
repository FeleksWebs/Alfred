'use strict';
// The dots. Shared by the ring, the flight between monitors and the memory page.
const PI = Math.PI, TAU = 2 * PI, N = 704;
const COL = { white: [255, 255, 255], yellow: [255, 214, 64], violet: [190, 146, 255], green: [79, 209, 139], orange: [255, 177, 61], red: [255, 107, 96], blue: [110, 168, 254], turquoise: [52, 216, 214] };
const sm = x => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
const rnd = i => { const v = Math.sin(i * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };
// where every shape's dots go, in ring sizes from the middle
const along = (pts, n) => { const L = [0]; for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); const T = L.at(-1); return Array.from({ length: n }, (_, i) => { const d = i / n * T; let k = 1; while (k < L.length - 1 && L[k] < d) k++; const f = (d - L[k - 1]) / (L[k] - L[k - 1] || 1); return [pts[k - 1][0] + (pts[k][0] - pts[k - 1][0]) * f, pts[k - 1][1] + (pts[k][1] - pts[k - 1][1]) * f]; }); };
const SHAPE = { mail: [], clock: [] };
for (let r = 0; r < 4; r++) { const w = 1.28 - r * .062, h = .86 - r * .062; SHAPE.mail.push(...along([[-w, -h], [w, -h], [w, h], [-w, h], [-w, -h]], 126), ...along([[-w, -h], [0, .16 - r * .062], [w, -h]], 50)); }
for (let r = 0; r < 4; r++) SHAPE.clock.push(...Array.from({ length: 130 }, (_, i) => [(1.2 - r * .07) * Math.cos((i + r / 2) / 130 * TAU), (1.2 - r * .07) * Math.sin((i + r / 2) / 130 * TAU)]), ...along([[(r - 1.5) * .06, 0], [(r - 1.5) * .06, -.78]], 26), ...along([[0, (r - 1.5) * .06], [.55, (r - 1.5) * .06]], 20));
const D = Array.from({ length: N }, (_, i) => ({ i, k: (i % 8) * 4 / 7, a: (Math.floor(i / 8) + (i % 8 % 2) / 2) / 88 * TAU, h: rnd(i) }));
const place = (d, R, ph, amp = 1) => { const r = R * (1.1 + d.k * .09 + .24 * (d.k + 1) * .021 * amp * (Math.sin(d.a * 4 + ph * 1.6 - d.k * .5) + Math.sin(d.a * 7 - ph * 2))); return [r * Math.cos(d.a), r * Math.sin(d.a)]; };
// memories: empty dots are half bright; a memory is larger and grows to bright white the more it is used
const strengths = list => { const s = new Float32Array(N), stars = []; for (const [dot, v] of list) if (dot < N) s[dot] = v; else stars.push([dot, v]); return { s, stars }; };
const bright = v => v ? .8 + .2 * v : .62, big = v => v ? 1.12 + .4 * v : 1;
// Drawing hundreds of dots one by one is slow. Dots that look the same are drawn together.
class Batch {
  constructor(g) { this.g = g; this.m = new Map(); this.edge = new Path2D(); }
  add(x, y, r, al, c, mix) { if (al < .01) return; const a = Math.round(Math.min(1, al) * 20), k = Math.round(Math.min(1, mix) * 10), id = a * 11 + k; let p = this.m.get(id); if (!p) this.m.set(id, p = { a: a / 20, c: `rgb(${c.map(v => Math.round(255 + (v - 255) * k / 10))})`, p: new Path2D() }); p.p.moveTo(x + r, y); p.p.arc(x, y, r, 0, TAU); this.edge.moveTo(x + r + .9, y); this.edge.arc(x, y, r + .9, 0, TAU); }
  draw(al = 1) { const g = this.g; g.globalAlpha = .6 * al; g.fillStyle = '#0b0c10'; g.fill(this.edge); for (const { a, c, p } of this.m.values()) { g.globalAlpha = a * al; g.fillStyle = c; g.fill(p); } g.globalAlpha = 1; }
}
// The travelling light: speeds up, 2 turns, slows past the top and fades in the lower half. About 4 seconds.
const V0 = .1, V1 = 1.05, ramp = (x, T) => T * (V0 * x + (V1 - V0) * (x ** 3 - x ** 4 / 2)), RT = 1 / (V0 + V1), PT = 1 / V1;
class Light {
  constructor() { this.level = 0; this.mode = 0; this.head = -PI / 2; this.tail = .8; this.col = COL.yellow; }
  start(col, mode) { this.col = COL[col]; this.mode = mode; this.t = 0; const e = this.ex = mode === 2 ? .37 : .3 + .3 * Math.random(); this.rd = (1 + 2 * e) / (V0 + V1); this.cy = RT + PT + this.rd; }
  stop() { this.mode = 0; }
  get busy() { return this.mode > 0 || this.level > .01; }
  step(dt, still) {
    let on = false;
    if (this.mode) {
      this.t += dt; const n = this.mode === 2 ? Math.floor(this.t / this.cy) : 0, t = this.t - n * this.cy; let v, w;
      if (t < RT) { v = ramp(t / RT, RT); w = sm(t / RT); } else if (t < RT + PT) { v = .5 + (t - RT) * V1; w = 1; } else if (t < this.cy) { v = 2 + this.ex - ramp((this.cy - t) / this.rd, this.rd); w = sm((this.cy - t) / this.rd); } else { v = 2 + this.ex + (t - this.cy) * V0; w = 0; }
      on = this.mode === 2 || t < this.cy - this.rd * .4;
      if (still) { this.head = PI * .8; this.tail = 2.3; on = this.mode === 2 || t < 4; } else { this.head = (v + n * (2 + this.ex)) * TAU - PI / 2; this.tail = .8 + 2.6 * w; }
      if (this.mode === 1 && t > this.cy + 3) this.mode = 0;
    }
    this.level += ((on ? 1 : 0) - this.level) * (1 - Math.exp(-dt * (on ? 5.6 : 1.5))); if (!on && this.level < .005) this.level = 0;
  }
  at(a) { const t = ((this.head - a) % TAU + TAU) % TAU; return Math.max(0, 1 - t / this.tail) * this.level; }
  glow(g, x0, y0, R, al, squash = 1) { if (this.level < .01) return; const c = this.col.join(); for (let j = 0; j < 14; j++) { const k = 1 - j / 14, a = this.head - j * this.tail / 14, x = x0 + R * 1.33 * Math.cos(a), y = y0 + R * 1.33 * squash * Math.sin(a), r = R * (.42 + .3 * k), q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(${c},.34)`); q.addColorStop(.45, `rgba(${c},.14)`); q.addColorStop(1, `rgba(${c},0)`); g.globalAlpha = this.level * k * al; g.fillStyle = q; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); } g.globalAlpha = 1; }
}
