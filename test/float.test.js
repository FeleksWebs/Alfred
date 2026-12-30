'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { at } = require('../ui/float.js');

const STYLES = ['plain', 'comet', 'breeze', 'bubble', 'firefly', 'loop', 'deep'];

function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function ease(t) {
  return t * t * (3 - 2 * t);
}

function limAt(lim, t) {
  const e = ease(t);
  const mix = (p, q, u) => [p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u];
  return lim[2] ? (e < .5 ? mix(lim[0], lim[2], e * 2) : mix(lim[2], lim[1], e * 2 - 1)) : mix(lim[0], lim[1], e);
}

function makeFlight(rnd, style, call) {
  const R = 35 + rnd() * 75;
  const mon = () => {
    const top = Math.round((rnd() - .5) * 300);
    const h = 600 + Math.round(rnd() * 800);
    return [top + R * 1.08, top + h - R * 1.08];
  };
  const A = mon(), B = mon(), M = rnd() < .4 ? mon() : null;
  const fx = Math.round((rnd() - .5) * 3000);
  const tx = M ? fx + (rnd() < .5 ? 1 : -1) * (1400 + Math.round(rnd() * 2400)) : Math.round((rnd() - .5) * 3000);
  const fy = A[0] + rnd() * (A[1] - A[0]);
  const ty = B[0] + rnd() * (B[1] - B[0]);
  const way = Math.hypot(tx - fx, ty - fy);
  const bend = (rnd() * 2 - 1) * Math.min(350, way * .35);
  return {
    from: { x: fx, y: fy },
    to: { x: tx, y: ty },
    R,
    style,
    bend,
    call,
    lim: [A, B, M]
  };
}

test('at hits exact endpoints for every style and call', () => {
  const rnd = makeRng(42);
  for (const style of STYLES) {
    for (const call of [false, true]) {
      const o = makeFlight(rnd, style, call);
      const p0 = at(o, 0), p1 = at(o, 1);
      assert.equal(p0.x, o.from.x);
      assert.equal(p0.y, o.from.y);
      assert.equal(p0.r, 1);
      assert.equal(p1.x, o.to.x);
      assert.equal(p1.y, o.to.y);
      assert.equal(p1.r, 1);
      assert.deepEqual(at(o, -0.5), p0);
      assert.deepEqual(at(o, 1.5), p1);
    }
  }
});

test('call flight is straight and ignores style effects', () => {
  const o = {
    from: { x: 100, y: 300 },
    to: { x: 1500, y: 500 },
    R: 60,
    style: 'loop',
    bend: 280,
    call: true,
    lim: [[80, 900], [80, 900], null]
  };
  const mid = at(o, .5);
  assert.equal(mid.r, 1);
  assert.ok(Math.abs(mid.x - 800) < 1e-9);
  assert.ok(Math.abs(mid.y - 400) < 1e-9);
});

test('200 random flights stay inside lim and move smoothly', () => {
  const rnd = makeRng(2026);
  for (let n = 0; n < 200; n++) {
    const style = STYLES[n % STYLES.length];
    const call = n % 11 === 0;
    const o = makeFlight(rnd, style, call);
    const way = Math.hypot(o.to.x - o.from.x, o.to.y - o.from.y);
    const maxJump = Math.max(way * .06, o.R * .5);

    let prev = at(o, 0);
    assert.equal(prev.x, o.from.x);
    assert.equal(prev.y, o.from.y);

    for (let i = 1; i <= 100; i++) {
      const t = i / 100;
      const cur = at(o, t);
      assert.ok(Number.isFinite(cur.x) && Number.isFinite(cur.y) && Number.isFinite(cur.r) && Number.isFinite(cur.rot));
      assert.ok(cur.r > 0);

      const [lo, hi] = limAt(o.lim, t);
      assert.ok(cur.y >= lo - 1e-9 && cur.y <= hi + 1e-9, `flight ${n} (${style}) y=${cur.y} out of [${lo}, ${hi}] at t=${t}`);

      const step = Math.hypot(cur.x - prev.x, cur.y - prev.y);
      assert.ok(step <= maxJump + 1e-9, `flight ${n} (${style}) jump=${step} > max=${maxJump} at t=${t}`);
      prev = cur;
    }

    assert.equal(prev.x, o.to.x);
    assert.equal(prev.y, o.to.y);
  }
});

test('zero-distance flights remain valid and bounded', () => {
  for (const style of STYLES) {
    const o = {
      from: { x: 400, y: 400 },
      to: { x: 400, y: 400 },
      R: 60,
      style,
      bend: 0,
      call: false,
      lim: [[100, 800], [100, 800], null]
    };
    let prev = at(o, 0);
    for (let i = 1; i <= 100; i++) {
      const cur = at(o, i / 100);
      assert.ok(cur.y >= 100 - 1e-9 && cur.y <= 800 + 1e-9);
      assert.ok(Math.hypot(cur.x - prev.x, cur.y - prev.y) <= o.R * .5 + 1e-9);
      prev = cur;
    }
    assert.equal(prev.x, 400);
    assert.equal(prev.y, 400);
  }
});
