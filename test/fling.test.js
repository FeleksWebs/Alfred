'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const FLING = require('../core/fling');
const { at } = require('../ui/float');

const D3 = [
  { id: 1, workArea: { x: -1920, y: 0, width: 1920, height: 1040 } }, // left monitor
  { id: 2, workArea: { x: 0, y: 0, width: 1920, height: 1040 } },     // middle monitor
  { id: 3, workArea: { x: 1920, y: 0, width: 1920, height: 1040 } }   // right monitor
];

const swipe = (x0, y0, dx, dy, ms = 60, steps = 4) =>
  Array.from({ length: steps + 1 }, (_, i) => ({
    x: x0 + (dx * i) / steps,
    y: y0 + (dy * i) / steps,
    t: 1000 + (ms * i) / steps
  }));

test('calm drop stays where released and pauses before release cancel flick', () => {
  const still = swipe(900, 500, 4, 2, 80);
  const r1 = FLING.target({ id: 2, x: 904, y: 502 }, still, D3, 96);
  assert.equal(r1.mode, 'drop');
  assert.equal(r1.id, 2);
  assert.equal(r1.x, 904);
  assert.equal(r1.y, 502);

  // Fast drag followed by 120ms pause before mouseup -> calm drop
  const paused = [
    { x: 1200, y: 500, t: 1000 },
    { x: 900, y: 500, t: 1050 },
    { x: 900, y: 500, t: 1170 }
  ];
  const r2 = FLING.target({ id: 2, x: 900, y: 500 }, paused, D3, 96);
  assert.equal(r2.mode, 'drop');
});

test('gentle flick moves a short distance in any direction', () => {
  // ~400 px/s to the left
  const sLeft = swipe(1000, 500, -24, 0, 60);
  const rLeft = FLING.target({ id: 2, x: 976, y: 500 }, sLeft, D3, 96);
  assert.equal(rLeft.mode, 'glide');
  assert.equal(rLeft.id, 2);
  assert.ok(rLeft.x < 900 && rLeft.x > 700, `expected short glide left, got ${rLeft.x}`);
  assert.equal(rLeft.y, 500);

  // ~500 px/s upward
  const sUp = swipe(1000, 600, 0, -30, 60);
  const rUp = FLING.target({ id: 2, x: 1000, y: 570 }, sUp, D3, 96);
  assert.equal(rUp.mode, 'glide');
  assert.equal(rUp.id, 2);
  assert.ok(rUp.y < 500 && rUp.y > 300, `expected short glide up, got ${rUp.y}`);
});

test('sharp swing sends Alfred to the next monitor; huge swing crosses to farthest monitor', () => {
  // Sharp swing (~1400 px/s) left from right monitor -> middle monitor
  const sSharp = swipe(2900, 500, -84, 0, 60);
  const rSharp = FLING.target({ id: 3, x: 2816, y: 500 }, sSharp, D3, 96);
  assert.equal(rSharp.mode, 'fling');
  assert.equal(rSharp.id, 2);

  // Huge swing (~2800 px/s) left from right monitor -> all the way to left monitor
  const sHuge = swipe(2900, 500, -168, 0, 60);
  const rHuge = FLING.target({ id: 3, x: 2732, y: 500 }, sHuge, D3, 96);
  assert.equal(rHuge.mode, 'fling');
  assert.equal(rHuge.id, 1);
  assert.ok(rHuge.x >= -1920 + 120 && rHuge.x < -1920 + 960);
});

test('sharp swing with no monitor in that direction glides to the far edge safely', () => {
  const sLeft = swipe(-500, 500, -120, 0, 60);
  const r = FLING.target({ id: 1, x: -620, y: 500 }, sLeft, D3, 96);
  assert.equal(r.mode, 'fling');
  assert.equal(r.id, 1);
  assert.equal(r.x, -1920 + Math.round(96 * 1.35));
});

test('vertical monitor arrangement supports upward and downward swings', () => {
  const D2V = [
    { id: 10, workArea: { x: 0, y: -1080, width: 1920, height: 1080 } }, // top monitor
    { id: 11, workArea: { x: 0, y: 0, width: 1920, height: 1040 } }      // bottom monitor
  ];
  const sUp = swipe(960, 400, 0, -90, 60);
  const rUp = FLING.target({ id: 11, x: 960, y: 310 }, sUp, D2V, 96);
  assert.equal(rUp.mode, 'fling');
  assert.equal(rUp.id, 10);
});

test('float.js fling style uses straight cubic ease-out', () => {
  const o = { from: { x: 0, y: 0 }, to: { x: 1000, y: 0 }, R: 96, style: 'fling', bend: 200 };
  const q25 = at(o, 0.25);
  const q50 = at(o, 0.5);
  assert.equal(Math.round(q25.x), Math.round(1000 * (1 - 0.75 ** 3)));
  assert.equal(Math.round(q50.x), 875);
  assert.equal(q50.y, 0);
});

test('FLING.step launches immediately and decelerates smoothly to target', () => {
  const from = { x: 1000, y: 500 }, to = { x: 0, y: 200 };
  const p0 = FLING.step(from, to, 0, 400);
  const pHalf = FLING.step(from, to, 200, 400);
  const pEnd = FLING.step(from, to, 400, 400);
  assert.deepEqual(p0, { x: 1000, y: 500, done: false });
  // Cubic ease-out covers 87.5% of distance in first half (fast launch, gentle stop)
  assert.deepEqual(pHalf, { x: 125, y: 238, done: false });
  assert.deepEqual(pEnd, { x: 0, y: 200, done: true });
});
