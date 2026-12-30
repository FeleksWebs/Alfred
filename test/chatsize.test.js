'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const CS = require('../core/chatsize');

test('clampSize keeps width and height inside monitor bounds and falls back cleanly', () => {
  const area = { x: 0, y: 0, width: 1366, height: 728 };
  assert.deepEqual(CS.clampSize(null, area), { w: 400, h: 440, maxW: 720, maxH: 708 });
  assert.deepEqual(CS.clampSize({ w: 120, h: 9999 }, area), { w: 320, h: 708, maxW: 720, maxH: 708 });
  assert.deepEqual(CS.clampSize({ w: 540, h: 500 }, area), { w: 540, h: 500, maxW: 720, maxH: 708 });
});

test('cornerFor and dragDelta match all four screen anchor corners', () => {
  assert.equal(CS.cornerFor(true, true), 'tl');
  assert.equal(CS.cornerFor(false, true), 'tr');
  assert.equal(CS.cornerFor(true, false), 'bl');
  assert.equal(CS.cornerFor(false, false), 'br');

  // Dragging left (-20) and up (-30) grows top-left corner
  assert.deepEqual(CS.dragDelta('tl', -20, -30), { dw: 20, dh: 30 });
  // Dragging right (+20) and up (-30) grows top-right corner
  assert.deepEqual(CS.dragDelta('tr', 20, -30), { dw: 20, dh: 30 });
  // Dragging left (-20) and down (+30) grows bottom-left corner
  assert.deepEqual(CS.dragDelta('bl', -20, 30), { dw: 20, dh: 30 });
  // Dragging right (+20) and down (+30) grows bottom-right corner
  assert.deepEqual(CS.dragDelta('br', 20, 30), { dw: 20, dh: 30 });
});

test('chatBounds keeps resized chat on-screen and anchored to the round button', () => {
  const a = { x: 0, y: 0, width: 1920, height: 1040 };
  const b = CS.chatBounds({ a, x: 1882, y: 1002, w: 540, h: 520 });
  assert.equal(b.width, 540);
  assert.equal(b.height, 520);
  assert.equal(b.right, true);
  assert.equal(b.bottom, true);
  assert.equal(b.corner, 'tl');
  assert.equal(b.x, 1376);
  assert.equal(b.y, 520);
  assert.equal(b.x + b.width <= a.width, true);
  assert.equal(b.y >= a.y, true);
});
