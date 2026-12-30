'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { Overlay } = require('../core/overlay');

function fakeTimers() {
  let id = 0;
  const q = new Map();
  return {
    setTimer(fn, ms) { const k = ++id; q.set(k, { fn, ms }); return k; },
    clearTimer(k) { q.delete(k); },
    fireAll() { for (const [k, item] of [...q]) { q.delete(k); item.fn(); } },
    count() { return q.size; },
  };
}

test('rise -> settle -> slow fade -> faded returns behind windows cleanly', () => {
  const t = fakeTimers();
  const events = [];
  let active = true;
  const ov = new Overlay({
    settleMs: 2000,
    fadeFallbackMs: 3000,
    isActive: () => active,
    onRise: fromBack => events.push(['rise', fromBack]),
    onFade: () => events.push(['fade']),
    onBack: () => events.push(['back']),
    setTimer: t.setTimer,
    clearTimer: t.clearTimer,
  });

  assert.equal(ov.mode, 'back');
  assert.equal(ov.onTop, false);
  assert.equal(ov.showDay, true);
  assert.equal(ov.showRing(true, 0, false), true);

  // User starts talking -> rises on top of windows, hiding desktop day clutter
  assert.equal(ov.rise(), true);
  assert.equal(ov.mode, 'front');
  assert.equal(ov.onTop, true);
  assert.equal(ov.showDay, false);
  assert.equal(ov.showRing(true, 0, false), true);
  assert.deepEqual(events, [['rise', true]]);

  // While still active (thinking/speaking), settle does not schedule fade
  assert.equal(ov.settle(), false);
  assert.equal(t.count(), 0);

  // Done answering -> schedules settle delay
  active = false;
  assert.equal(ov.settle(), true);
  assert.equal(t.count(), 1);
  assert.equal(ov.mode, 'front');

  // Settle delay fires -> enters slow fade while STILL on top
  t.fireAll();
  assert.equal(ov.mode, 'fade');
  assert.equal(ov.onTop, true);
  assert.equal(ov.fade, 'slow');
  assert.equal(ov.showRing(true, 0, false), false);
  assert.deepEqual(events, [['rise', true], ['fade']]);

  // Renderer reports vis === 0 -> drops behind windows cleanly
  assert.equal(ov.faded(), true);
  assert.equal(ov.mode, 'back');
  assert.equal(ov.onTop, false);
  assert.equal(ov.fade, null);
  assert.equal(ov.showDay, true);
  assert.equal(ov.showRing(true, 0, false), true);
  assert.equal(t.count(), 0);
  assert.deepEqual(events, [['rise', true], ['fade'], ['back']]);
});

test('talking again during slow fade cancels fade and stays on top without dropping behind', () => {
  const t = fakeTimers();
  const events = [];
  const ov = new Overlay({
    onRise: fromBack => events.push(['rise', fromBack]),
    onFade: () => events.push(['fade']),
    onBack: () => events.push(['back']),
    setTimer: t.setTimer,
    clearTimer: t.clearTimer,
  });

  ov.rise();
  ov.settle();
  t.fireAll(); // now in 'fade'
  assert.equal(ov.mode, 'fade');

  // User interrupts fade by talking again -> rises from 'fade' (fromBack=false)
  ov.rise();
  assert.equal(ov.mode, 'front');
  assert.equal(ov.fade, null);
  assert.equal(t.count(), 0);
  assert.deepEqual(events, [['rise', true], ['fade'], ['rise', false]]);
});

test('fallback timer returns behind windows if renderer never sends faded', () => {
  const t = fakeTimers();
  const events = [];
  const ov = new Overlay({
    onRise: () => events.push('rise'),
    onFade: () => events.push('fade'),
    onBack: () => events.push('back'),
    setTimer: t.setTimer,
    clearTimer: t.clearTimer,
  });

  ov.rise();
  ov.settle();
  t.fireAll(); // settle -> fade (arms fallback)
  assert.equal(ov.mode, 'fade');
  t.fireAll(); // fallback -> back
  assert.equal(ov.mode, 'back');
  assert.deepEqual(events, ['rise', 'fade', 'back']);
});

test('screen move and full-screen games drop behind scenes immediately and block rise', () => {
  const t = fakeTimers();
  let busy = false;
  const events = [];
  const ov = new Overlay({
    isBusy: () => busy,
    onRise: () => events.push('rise'),
    onFade: () => events.push('fade'),
    onBack: () => events.push('back'),
    setTimer: t.setTimer,
    clearTimer: t.clearTimer,
  });

  ov.rise();
  assert.equal(ov.drop(), true);
  assert.equal(ov.mode, 'back');
  assert.equal(ov.drop(), false); // already back

  // While busy (full-screen game or flying), rise is blocked
  busy = true;
  assert.equal(ov.rise(), false);
  assert.equal(ov.mode, 'back');
  assert.equal(ov.showRing(true, 3, false), false);
  assert.equal(ov.showRing(true, 0, true), false);
  assert.deepEqual(events, ['rise', 'back']);
});
