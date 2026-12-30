'use strict';
// Floating flight: the whole ring glides across monitors on one shared clock.

const at = (() => {
  const PI = Math.PI, TAU = PI * 2;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const ease = t => t * t * (3 - 2 * t);
  const lerp = (a, b, k) => a + (b - a) * k;
  const mix = (p, q, u) => [lerp(p[0], q[0], u), lerp(p[1], q[1], u)];

  return function at(o, t) {
    const a = o.from, b = o.to, R = o.R || 0;
    const q = clamp(t, 0, 1);
    const m = o.call ? 'plain' : (o.style || 'plain');
    const rot = m === 'breeze' ? Math.sin(q * TAU * 1.6) * .5 : m === 'loop' ? q * 6 : q * 2;
    if (q <= 0) return { x: a.x, y: a.y, r: 1, rot: 0 };
    if (q >= 1) return { x: b.x, y: b.y, r: 1, rot };

    const e = m === 'fling' ? 1 - (1 - q) ** 3 : ease(q), dx = b.x - a.x, dy = b.y - a.y, n = Math.hypot(dx, dy) || 1;
    const bend = o.call || m === 'fling' ? 0 : (o.bend || 0);
    const k = Math.sin(e * PI) * bend;
    let x = lerp(a.x, b.x, e) - dy / n * k;
    let y = lerp(a.y, b.y, e) + dx / n * k;
    const mid = Math.sin(PI * q);

    if (m === 'breeze') {
      y += Math.sin(q * TAU * 2.2) * R * .38 * mid;
    } else if (m === 'bubble') {
      y += -R * .55 * mid + Math.sin(q * TAU * 3) * R * .22 * mid;
    } else if (m === 'firefly') {
      x += Math.sin(q * TAU * 1.7) * R * .3 * mid;
      y += Math.cos(q * TAU * 2.3) * R * .3 * mid;
    } else if (m === 'loop' && q > .32 && q < .68) {
      const u = (q - .32) / .36, w = ease(u) * TAU, z = R * .95;
      x += Math.sin(w) * z * (dx < 0 ? -1 : 1);
      y -= (1 - Math.cos(w)) * z;
    }

    const lim = o.lim;
    if (lim && lim[0] && lim[1]) {
      const A1 = lim[0], B1 = lim[1], M1 = lim[2];
      const V = M1 ? (e < .5 ? mix(A1, M1, e * 2) : mix(M1, B1, e * 2 - 1)) : mix(A1, B1, e);
      y = V[0] <= V[1] ? clamp(y, V[0], V[1]) : (V[0] + V[1]) / 2;
    }

    let r = 1;
    if (m === 'bubble') {
      const u = q < .12 ? Math.sin(q / .12 * PI) * .14
        : q > .9 ? -Math.sin((q - .9) / .1 * PI) * .1
        : .05 * mid;
      r = 1 + u + .03 * Math.sin(q * TAU * 4) * mid;
    } else if (m === 'deep') {
      r = 1 - .52 * mid;
    }

    return { x, y, r, rot };
  };
})();

if (typeof document !== 'undefined') {
  const TAU = Math.PI * 2;
  const cv = document.getElementById('c');
  const g = cv.getContext('2d');
  const rnd = i => { const x = Math.sin(i * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
  let raf = 0;

  function dot(x, y, r, a, c) {
    if (a <= .01 || r <= 0) return;
    g.globalAlpha = a;
    g.fillStyle = c || '#fff';
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
    g.fill();
  }

  function inBox(px, py, pad, ax, ay, W, H) {
    const x = px - ax, y = py - ay;
    return x + pad >= 0 && x - pad <= W && y + pad >= 0 && y - pad <= H;
  }

  function visible(o, pos, t, T, W, H) {
    const R = o.R, ax = o.at.x, ay = o.at.y;
    if (inBox(pos.x, pos.y, Math.max(R, o.R2 || 0) * 3, ax, ay, W, H)) return true;
    if (o.call || t <= 0 || t >= 1) return false;
    const m = o.style;
    let span = 0;
    if (m === 'comet') span = .29;
    else if (m === 'loop') span = .15;
    else if (m === 'firefly') span = Math.min(1, 900 / T);
    if (!span) return false;
    const pad = R * 1.5;
    for (let i = 1; i <= 4; i++) {
      const p = at(o, Math.max(0, t - span * i / 4));
      if (inBox(p.x, p.y, pad, ax, ay, W, H)) return true;
    }
    return false;
  }

  function drawRing(x, y, r, rot, fx, ms, now, M, W, H, moving) {
    if (fx.glow) {
      const a = Math.round(Math.max(0, Math.min(1, fx.glow)) * 120).toString(16).padStart(2, '0');
      const q = g.createRadialGradient(x, y, r * .6, x, y, r * 2);
      q.addColorStop(0, '#6ea8fe' + a);
      q.addColorStop(1, '#6ea8fe00');
      g.fillStyle = q;
      g.beginPath();
      g.arc(x, y, r * 2, 0, TAU);
      g.fill();
    }

    // the same shade and circle as the real ring, so that nothing jumps when it takes over
    const shade = g.createRadialGradient(x, y, r * .9, x, y, r * 1.72); shade.addColorStop(0, 'rgba(14,15,19,.62)'); shade.addColorStop(.6, 'rgba(14,15,19,.46)'); shade.addColorStop(1, 'rgba(14,15,19,0)');
    g.globalAlpha = 1; g.fillStyle = shade; g.beginPath(); g.arc(x, y, r * 1.72, 0, TAU); g.fill();
    g.globalAlpha = .4; g.strokeStyle = '#fff'; g.lineWidth = 1.2; g.beginPath(); g.arc(x, y, r, 0, TAU); g.stroke(); g.globalAlpha = 1;

    const b = new Batch(g);
    const loose = fx.v && fx.loose > 0 ? fx.loose : 0;
    const invR = r > 0 ? 1 / r : 0;
    for (const q of D) {
      let [u, v] = place(q, r, rot);
      if (loose) {
        const dist = Math.hypot(u, v) || 1;
        const back = Math.max(0, -(u * fx.v[0] + v * fx.v[1]) / dist);
        if (back > 0) {
          const layer = Math.max(.35, Math.min(1.55, .35 + (dist * invR - .66) * 3.8));
          const z = back * back * loose * r * layer * (.6 + .4 * Math.sin(q.i * 7.3 + ms / 170 + q.h * 5));
          u -= fx.v[0] * z;
          v -= fx.v[1] * z + Math.sin(q.i * 3 + ms / 210) * z * .25;
        }
      }
      const px = x + u, py = y + v;
      if (px <= -9 || px >= W + 9 || py <= -9 || py >= H + 9) continue;
      const k = M.s[q.i];
      const rad = Math.max(.55, r * .0175 * big(k));
      const l = moving ? (.75 + .25 * Math.sin(ms / 260 + q.a * 2 - q.h * 2)) : 1;
      const al = Math.min(1, bright(k) * l);
      if (fx.glow && q.i % 3 === 0) dot(px, py, rad, al, '#a9cbff');
      else b.add(px, py, rad, al, COL.white, 0);
    }
    g.globalAlpha = 1;
    b.draw(1);

    const n = new Date(now), T = (q, z, dy, w) => { g.font = `${w} ${z}px Figtree,"Segoe UI",sans-serif`; g.strokeText(q, x, y + dy); g.fillText(q, x, y + dy); };
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 3; g.strokeStyle = '#15171d90'; g.fillStyle = '#fff'; g.globalAlpha = .92;
    T(String(n.getHours()).padStart(2, '0') + ':' + String(n.getMinutes()).padStart(2, '0'), r * .56, -r * .1, 500); T(n.toLocaleDateString('en-GB', { weekday: 'long' }), Math.max(13 * Math.min(1, r / 58), r * .23), r * .38, 400); g.globalAlpha = 1;
  }

  alfred.on('fly', o => {
    if (raf) cancelAnimationFrame(raf);
    const d = devicePixelRatio || 1, W = innerWidth, H = innerHeight;
    const M = strengths(o.dots), T = Math.max(1, o.T || 1), R9 = o.R2 || o.R;
    cv.width = W * d; cv.height = H * d;
    cv.style.width = W + 'px'; cv.style.height = H + 'px';
    g.setTransform(d, 0, 0, d, 0, 0);

    const still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (still) {
      g.clearRect(0, 0, W, H);
      const end = at(o, 1);
      if (visible(o, end, 1, T, W, H)) {
        drawRing(end.x - o.at.x, end.y - o.at.y, R9, end.rot, {}, T, Date.now(), M, W, H, false);
      }
      alfred.send('landed');
      return;
    }

    let sent = false;
    const fr = () => {
      const now = Date.now(), ms = now - o.start, raw = ms / T;
      const t = raw < 0 ? 0 : raw > 1 ? 1 : raw;
      const moving = raw > 0 && raw < 1;
      const pos = at(o, t), R = o.R + (R9 - o.R) * t * t * (3 - 2 * t); // he grows or shrinks on the way

      g.clearRect(0, 0, W, H);
      if (visible(o, pos, t, T, W, H)) {
        const lx = pos.x - o.at.x, ly = pos.y - o.at.y, r = R * pos.r;
        let fx = {};

        if (moving) {
          if (o.call) {
            const c = Math.max(0, 1 - t * 2.2);
            if (c > 0) {
              for (let i = 0; i < 60; i++) {
                const w = i / 60 * TAU;
                dot(lx + Math.cos(w) * R * (1.2 + 1.5 * c), ly + Math.sin(w) * R * (1.2 + 1.5 * c), 1.1, c * .8, '#ffd640');
              }
            }
          } else {
            const prev = at(o, Math.max(0, t - .02));
            const vx = pos.x - prev.x, vy = pos.y - prev.y, sp = Math.hypot(vx, vy);
            const v = sp > .01 ? [vx / sp, vy / sp] : [1, 0];
            const f = Math.min(1, sp / (R * .16 || 1));
            const mid = Math.sin(Math.PI * t);
            const m = o.style || 'plain';

            if (m === 'comet') {
              for (let i = 1; i < 34; i++) {
                const q = t - i * .0085;
                if (q < 0) break;
                const p = at(o, q), z = 1 - i / 34;
                for (let k = -1; k < 2; k++) {
                  const h = Math.sin(i * 2.7 + k * 4) * R * .5 * z;
                  dot(p.x - v[1] * h - o.at.x, p.y + v[0] * h - o.at.y, R * .045 * z + .4, .75 * z * z * f, i % 4 ? '#fff' : '#6ea8fe');
                }
              }
              fx = { v, loose: f * .55 };
            } else if (m === 'breeze') {
              fx = { v, loose: f * 1.5 };
            } else if (m === 'bubble') {
              for (let i = 0; i < 6; i++) {
                const p = ((ms / 900 + i / 6) % 1 + 1) % 1;
                const c = lx + Math.sin(i * 9) * R * .6;
                dot(c, ly + R * (1 + p * .8), R * .04 * (1 - p) + .4, .5 * (1 - p) * mid, '#fff');
              }
            } else if (m === 'firefly') {
              const gl = .55 + .45 * Math.sin(ms / 260);
              fx = { v, loose: f * .3, glow: gl * Math.min(1, mid * 2) };
              // Compute sparks from time so every monitor draws the exact same ones.
              const step = 28, life = 900;
              const k0 = Math.max(1, Math.floor((ms - life) / step) + 1);
              const k1 = Math.min(Math.floor((T - 1) / step), Math.floor(ms / step));
              for (let k = k0; k <= k1; k++) {
                if (rnd(k * 3.1) > .65) continue;
                const born = k * step, age = ms - born;
                if (age < 0 || age >= life) continue;
                const z = 1 - age / life;
                const sp0 = at(o, born / T);
                const ox = (rnd(k * 7 + 1) * 2 - 1) * R * .8;
                const oy = (rnd(k * 7 + 2) * 2 - 1) * R * .8;
                const dr = (rnd(k * 7 + 3) * 2 - 1) * .3;
                dot(sp0.x + ox + dr * 20 * (1 - z) - o.at.x, sp0.y + oy + 12 * (1 - z) - o.at.y, R * .04 * z + .5, z, '#a9cbff');
              }
            } else if (m === 'loop') {
              fx = { v, loose: f * .7 };
              for (let i = 1; i < 12; i++) {
                const q = t - i * .012;
                if (q < 0) break;
                const p = at(o, q);
                dot(p.x - o.at.x, p.y - o.at.y, R * .05, .4 * (1 - i / 12) * f, '#fff');
              }
            } else if (m === 'deep') {
              g.globalAlpha = .35;
              g.fillStyle = '#000';
              g.beginPath();
              g.ellipse(lx, ly + R * (1.1 + .5 * mid), r * (.8 - .2 * mid), r * .13, 0, 0, TAU);
              g.fill();
              g.globalAlpha = 1;
              fx = { v, loose: f * .25 };
            } else if (m === 'fling') {
              fx = { v, loose: f * .65 };
            } else {
              fx = { v, loose: f * .12 };
            }
          }
          g.globalAlpha = 1;
        }

        drawRing(lx, ly, r, pos.rot, fx, ms, now, M, W, H, moving);
      }

      if (raw >= 1 && !sent) {
        sent = true;
        alfred.send('landed');
      }
      raf = requestAnimationFrame(fr);
    };
    fr();
  });

  alfred.send('ready');
}

if (typeof module !== 'undefined') module.exports = { at };
