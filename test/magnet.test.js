'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const M = require('../core/magnet');
const A = { x: 1366, y: 0, width: 1920, height: 1040 };
test('the button goes to the nearer edge and keeps its height', () => {
  const l = M.rest({ x: 1366 + 500, y: 488 }, A), r = M.rest({ x: 1366 + 1400, y: 488 }, A);
  assert.equal(l.x, 0); assert.equal(r.x, 1); assert.equal(l.y, r.y); assert.ok(Math.abs(l.y - .5) < .01);
});
test('works on screens left of or above the first one, and past the edges', () => {
  const B = { x: -1920, y: -300, width: 1920, height: 1080 };
  assert.deepEqual(M.rest({ x: -1950, y: -400 }, B), { x: 0, y: 0 });
  assert.deepEqual(M.rest({ x: 40, y: 2000 }, B), { x: 1, y: 1 });
});
test('old saved places in the middle also go to an edge', () => { assert.equal(M.side(.3), 0); assert.equal(M.side(.5), 1); assert.equal(M.side(undefined), 1); });
test('the slide never jumps back and ends exactly at the goal', () => {
  const s = M.slide({ x: 900, y: 70 }, { x: 6, y: 72 }); assert.deepEqual(s.at(-1), { x: 6, y: 72 });
  for (let i = 1; i < s.length; i++) assert.ok(s[i].x <= s[i - 1].x);
});
