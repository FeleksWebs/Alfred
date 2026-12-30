'use strict';
// Stress & unit tests for sticky edge/corner snapping and resize/move push-away (core/dock.js).
const test = require('node:test'), assert = require('node:assert/strict');
const DOCK = require('../core/dock');
const RAIL = require('../core/rail');

const HD = { x: 0, y: 0, width: 1920, height: 1040 };

test('dock.snap: sticks cleanly to top, bottom, left, right, and corners (both axes at once)', () => {
  // Top-right corner sticks to BOTH top and right simultaneously
  const tr = DOCK.snap({ x: 1920 - 600 - 18, y: 15, width: 600, height: 300 }, HD);
  assert.equal(tr.snapped, true);
  assert.equal(tr.x, 1920 - 8 - 600);
  assert.equal(tr.y, 8);

  // Top-left corner
  const tl = DOCK.snap({ x: 16, y: 19, width: 500, height: 300 }, HD);
  assert.equal(tl.snapped, true);
  assert.equal(tl.x, 8);
  assert.equal(tl.y, 8);

  // Bottom-right corner
  const br = DOCK.snap({ x: 1920 - 500 - 20, y: 1040 - 300 - 16, width: 500, height: 300 }, HD);
  assert.equal(br.snapped, true);
  assert.equal(br.x, 1920 - 8 - 500);
  assert.equal(br.y, 1040 - 8 - 300);

  // Middle of screen does NOT snap
  const mid = DOCK.snap({ x: 600, y: 350, width: 500, height: 300 }, HD);
  assert.equal(mid.snapped, false);
  assert.equal(mid.x, 600);
  assert.equal(mid.y, 350);

  // Negative-coordinate secondary monitor
  const leftMon = { x: -1920, y: 0, width: 1920, height: 1040 };
  const sLeft = DOCK.snap({ x: -1905, y: 14, width: 500, height: 300 }, leftMon);
  assert.equal(sLeft.x, -1920 + 8);
  assert.equal(sLeft.y, 8);
});

test('dock.snap: sticks cleanly to neighboring Alfred window edge with 8px gap', () => {
  const cal = { x: 1180, y: 8, width: 732, height: 300 };
  const mail = DOCK.snap({ x: 1185, y: 324, width: 732, height: 340 }, HD, [cal]);
  assert.equal(mail.snapped, true);
  assert.equal(mail.x, 1920 - 8 - 732); // right edge
  assert.equal(mail.y, cal.y + cal.height + 8); // snaps cleanly below cal with 8px gap
});

test('dock.pushAway: resizing Calendar taller pushes Emails and Online team down in cascade without overlap', () => {
  const rail = RAIL.layout(HD, ['cal', 'mail', 'team']);
  // User stretches Calendar down by 120px
  const tallerCal = { ...rail.cal, height: rail.cal.height + 120 };
  const moved = DOCK.pushAway(
    { id: 'cal', rect: tallerCal },
    [
      { id: 'mail', rect: rail.mail, minW: 340, minH: 200 },
      { id: 'team', rect: rail.team, minW: 420, minH: 240 }
    ],
    HD
  );
  assert.ok(moved.length >= 1, 'should push neighbor(s) down');
  const byId = Object.fromEntries(moved.map(m => [m.id, m.rect]));
  const mRect = byId.mail || rail.mail;
  const tRect = byId.team || rail.team;

  // Zero overlap between cal, mail, team, and all stay inside HD workArea
  assert.equal(DOCK.collides(tallerCal, mRect, 6), false, 'cal and mail must not overlap');
  assert.equal(DOCK.collides(mRect, tRect, 6), false, 'mail and team must not overlap');
  assert.equal(DOCK.collides(tallerCal, tRect, 6), false, 'cal and team must not overlap');
  for (const r of [tallerCal, mRect, tRect]) {
    assert.ok(r.x >= HD.x && r.y >= HD.y);
    assert.ok(r.x + r.width <= HD.x + HD.width);
    assert.ok(r.y + r.height <= HD.y + HD.height);
  }
});

test('dock.pushAway: widening a window pushes a side-by-side neighbor sideways cleanly', () => {
  const left = { x: 200, y: 100, width: 650, height: 400 }; // expanded right into neighbor
  const right = { x: 750, y: 100, width: 500, height: 400 };
  const moved = DOCK.pushAway({ id: 'a', rect: left }, [{ id: 'b', rect: right, minW: 340, minH: 200 }], HD);
  assert.equal(moved.length, 1);
  assert.equal(moved[0].id, 'b');
  assert.ok(moved[0].rect.x >= left.x + left.width + 8, 'right window pushed past left + 8px gap');
  assert.equal(moved[0].rect.y, 100);
});

test('dock: 500 randomized resize & drag scenarios always stay in bounds and never produce NaN', () => {
  let seed = 424242;
  const rnd = n => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed % n; };
  const areas = [
    { x: 0, y: 0, width: 1920, height: 1040 },
    { x: 1920, y: 0, width: 2560, height: 1400 },
    { x: -1920, y: 0, width: 1920, height: 1032 },
    { x: 0, y: 0, width: 1366, height: 728 }
  ];

  for (let i = 0; i < 500; i++) {
    const a = areas[i % areas.length];
    const mk = () => {
      const w = 360 + rnd(340), h = 210 + rnd(220);
      const x = a.x + rnd(Math.max(1, a.width - w));
      const y = a.y + rnd(Math.max(1, a.height - h));
      return { x, y, width: w, height: h };
    };
    const r0 = DOCK.snap(mk(), a);
    assert.ok(Number.isFinite(r0.x) && Number.isFinite(r0.y) && r0.width >= 120 && r0.height >= 120);
    assert.ok(r0.x >= a.x && r0.y >= a.y && r0.x + r0.width <= a.x + a.width && r0.y + r0.height <= a.y + a.height);

    const others = [
      { id: 1, rect: mk(), minW: 340, minH: 200 },
      { id: 2, rect: mk(), minW: 420, minH: 240 }
    ];
    const pushed = DOCK.pushAway({ id: 0, rect: r0 }, others, a);
    for (const p of pushed) {
      const r = p.rect;
      assert.ok(Number.isFinite(r.x) && Number.isFinite(r.y) && Number.isFinite(r.width) && Number.isFinite(r.height));
      assert.ok(r.x >= a.x && r.y >= a.y && r.x + r.width <= a.x + a.width && r.y + r.height <= a.y + a.height);
    }
  }
});
