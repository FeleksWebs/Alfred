'use strict';
// The versions he can switch between: how Alfred appears and how he goes.
// dot(d, x, y, p, R): where a dot is at the moment p (0 to 1). x and y are its own place in the ring. null: it is not there (yet).
const step = (p, from, len) => Math.max(0, Math.min(1, (p - from) / len));
const IN = {
  whirl: { t: 1, dot(d, x, y, p) { const q = Birth.dot(d.h, p); if (!q) return null; const a = Math.atan2(y, x) + q.a, r = Math.hypot(x, y) * q.r; return { x: r * Math.cos(a), y: r * Math.sin(a), z: q.z, hot: q.hot, al: 1 }; } },
  // a flower: six petals open one after the other out of the middle
  flower: { t: 1, dot(d, x, y, p) { const a = Math.atan2(y, x), n = Math.floor((a + PI) / TAU * 6) % 6, from = [0, 3, 1, 4, 2, 5][n] * .055 + d.h * .06, k = ease(step(p, from, .42)); if (p <= from) return null; const r = Math.hypot(x, y) * k * (1 + .3 * Math.sin(PI * k)), b = a + (1 - k) * .9, hot = 1 - sm(k * 1.1 - .1); return { x: r * Math.cos(b), y: r * Math.sin(b), z: 1 + .7 * hot, hot, al: 1 }; } },
  // a stone in the water: row after row runs outwards
  ripple: { t: .85, dot(d, x, y, p) { const from = d.k / 4 * .36, k = step(p, from, .34); if (k <= 0) return null; const e = ease(k), over = 1 + .22 * Math.sin(PI * k) * (1 - k), hot = 1 - sm(k * 1.2 - .2); return { x: x * e * over, y: y * e * over, z: 1 + .5 * hot, hot, al: 1 }; } },
  // rain: the dots fall from above and bounce once
  rain: { t: 1, dot(d, x, y, p, R) { const from = d.h * .34 + (1 - (y / R + 1.5) / 3) * .16, k = step(p, from, .34); if (k <= 0) return null; const f = Math.min(1, k / .72), j = k > .72 ? Math.sin((k - .72) / .28 * PI) * R * .1 * d.h : 0, top = -R * 1.85; return { x, y: top + (y - top) * f * f - j, z: 1, hot: 1 - sm(k * 1.3 - .3), al: sm(f * 3) }; } },
  // a clock hand: the ring is drawn once around, starting at the top
  hand: { t: .95, dot(d, x, y, p) { const t = ((Math.atan2(y, x) + PI / 2) / TAU + 1) % 1, k = step(p, t * .62, .12); if (k <= 0) return null; const hot = 1 - k; return { x, y, z: 1 + 1.5 * hot, hot, al: sm(k * 2) }; } },
  // stars: the dots stand all over the place like a night sky and find each other
  stars: { t: 1.1, dot(d, x, y, p, R) { const k = sm(step(p, .1 + d.h * .22, .42)), a = rnd(d.i + 900) * TAU, r = R * (.5 + 2.3 * Math.sqrt(rnd(d.i + 1800))), sx = r * Math.cos(a), sy = Math.max(-R * 1.8, r * Math.sin(a) * .9); return { x: sx + (x - sx) * k, y: sy + (y - sy) * k, z: .8 + .2 * k + .6 * Math.sin(PI * k), hot: .5 * Math.sin(PI * k), al: sm(p / .1 - d.h * .4) }; } }
};
const OUT = {
  // the slow, quiet fade he always had
  fade: { t: 1, dot: (_d, x, y, p) => ({ x, y, z: 1, hot: 0, al: 1 - sm(p) }), left: p => ({ clock: 1 - sm(p), shade: 1 - sm(p) }) },
  whirl: { t: 1, rev: 'whirl' }, // everything runs back into the middle, down to one dot
  hand: { t: .9, rev: 'hand' }, // the ring is wiped away once around
  wind: { t: 1.15, dot(d, x, y, p, R) { const from = (1 - (x / R / 1.6 + 1) / 2) * .34 + d.h * .16, k = step(p, from, .5); return { x: x + R * 1.7 * k * k, y: y - R * .4 * k + Math.sin(k * 6 + d.h * 9) * R * .13 * k, z: 1 - .35 * k, hot: 0, al: 1 - sm(k) }; } },
  sand: { t: 1.15, dot(d, x, y, p, R) { const from = (1 - (y / R + 1.5) / 3) * .26 + d.h * .24, k = step(p, from, .5); return { x: x + (d.h - .5) * R * .4 * k, y: y + R * 2.3 * k * k, z: 1, hot: 0, al: 1 - sm(step(k, .45, .55)) }; } },
  sparks: { t: .75, dot(d, x, y, p) { const k = step(p, d.h * .14, .8), e = ease(k), q = 1 + (.35 + .4 * d.h) * e; return { x: x * q, y: y * q + 14 * k * k, z: 1 + .9 * (1 - k) * Math.min(1, k * 8), hot: Math.min(1, k * 8) * (1 - k), al: 1 - sm(step(k, .3, .7)) }; } },
  // an old television: he becomes a line, then a dot, then nothing
  tv: { t: .7, dot(_d, x, y, p) { const v = 1 - .985 * sm(step(p, 0, .5)), u = 1 - sm(step(p, .52, .34)); return { x: x * u, y: y * v, z: 1, hot: sm(step(p, .1, .5)), al: 1 - sm(step(p, .86, .14)) }; } }
};
/** While an ending without its own middle runs: how much of the clock and of the dark shade is left */
const left = p => ({ clock: 1 - sm(p / .35), shade: 1 - sm(step(p, .3, .55)) });
