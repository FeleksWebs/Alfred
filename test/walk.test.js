'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { Walk, pickSpot, workedOn, ask } = require('../core/walk');

// Three monitors: 1920x1080, 1366x768 beside it a bit lower, 1920x1080.
const THREE_MONITORS = [
  {
    id: 1,
    bounds: { x: 0, y: 0, width: 1920, height: 1080 },
    workArea: { x: 0, y: 0, width: 1920, height: 1040 },
  },
  {
    id: 2,
    bounds: { x: 1920, y: 180, width: 1366, height: 768 },
    workArea: { x: 1920, y: 180, width: 1366, height: 728 },
  },
  {
    id: 3,
    bounds: { x: 3286, y: 0, width: 1920, height: 1080 },
    workArea: { x: 3286, y: 0, width: 1920, height: 1040 },
  },
];

const ONE_MONITOR = [THREE_MONITORS[0]];

function makeRnd(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeStore(initial = {}) {
  let saved = { ...initial };
  const calls = [];
  return {
    load(key, def) {
      calls.push({ op: 'load', key });
      return Object.keys(saved).length ? { ...saved } : def;
    },
    save(key, val) {
      calls.push({ op: 'save', key, val: { ...val } });
      saved = { ...val };
    },
    calls,
    get saved() {
      return saved;
    },
  };
}

function checkSpotOnDisplay(spot, d, R, wantOuter) {
  assert.ok(Number.isInteger(spot.x), 'x must be a whole number');
  assert.ok(Number.isInteger(spot.y), 'y must be a whole number');
  const w = d.workArea;
  const wantPad = R * 1.75 + 16;
  const minPad = R * 1.3;
  const padX = w.width >= 2 * wantPad + 2 ? wantPad : minPad;
  const padY = w.height >= 2 * wantPad + 2 ? wantPad : minPad;

  assert.ok(spot.x - w.x >= padX, 'too close to left edge');
  assert.ok(w.x + w.width - spot.x >= padX, 'too close to right edge');
  assert.ok(spot.y - w.y >= padY, 'too close to top edge');
  assert.ok(w.y + w.height - spot.y >= padY, 'too close to bottom edge');

  if (wantOuter) {
    const inLeft = spot.x <= w.x + w.width / 3;
    const inRight = spot.x >= w.x + (w.width * 2) / 3;
    assert.ok(inLeft || inRight, 'must be in left or right outer third');
  }
}

// --- 1. workedOn ---

test('workedOn: cursor counts only when moved < 60000', () => {
  const active = workedOn(THREE_MONITORS, {
    cursor: { x: 2500, y: 500 },
    moved: 59999,
    typed: 99999,
    front: null,
    full: [],
  });
  assert.deepEqual([...active], [2]);

  const idle = workedOn(THREE_MONITORS, {
    cursor: { x: 2500, y: 500 },
    moved: 60000,
    typed: 99999,
    front: null,
    full: [],
  });
  assert.deepEqual([...idle], []);
});

test('workedOn: middle of front window counts only when typed < 60000', () => {
  // Window spans monitors 1 and 2, middle at (2000, 400) is on monitor 2.
  const front = { x: 1700, y: 250, width: 600, height: 300 };
  const active = workedOn(THREE_MONITORS, {
    cursor: { x: 100, y: 100 },
    moved: 120000,
    typed: 1000,
    front,
    full: [],
  });
  assert.deepEqual([...active], [2]);

  const idle = workedOn(THREE_MONITORS, {
    cursor: { x: 100, y: 100 },
    moved: 120000,
    typed: 60000,
    front,
    full: [],
  });
  assert.deepEqual([...idle], []);
});

test('workedOn: full-screen monitors always count and combine with cursor and front', () => {
  const used = workedOn(THREE_MONITORS, {
    cursor: { x: 500, y: 500 },
    moved: 500,
    typed: 500,
    front: { x: 3400, y: 100, width: 800, height: 600 },
    full: [2],
  });
  assert.deepEqual([...used].sort(), [1, 2, 3]);

  const onlyFull = workedOn(THREE_MONITORS, {
    cursor: { x: 500, y: 500 },
    moved: 999999,
    typed: 999999,
    front: { x: 3400, y: 100, width: 800, height: 600 },
    full: [2],
  });
  assert.deepEqual([...onlyFull], [2]);
});

test('workedOn: cursor on taskbar (in bounds, outside workArea) still counts', () => {
  const used = workedOn(THREE_MONITORS, {
    cursor: { x: 500, y: 1060 },
    moved: 100,
    typed: 99999,
    front: null,
    full: [],
  });
  assert.deepEqual([...used], [1]);
});

test('workedOn: point in gap above lower middle monitor counts as nothing', () => {
  const used = workedOn(THREE_MONITORS, {
    cursor: { x: 2500, y: 50 },
    moved: 100,
    typed: 100,
    front: { x: 2400, y: 10, width: 200, height: 80 },
    full: [],
  });
  assert.equal(used.size, 0);
});

// --- 2. pickSpot ---

test('pickSpot: returns null when no displays or all displays are full-screen', () => {
  assert.equal(pickSpot([], 40), null);
  assert.equal(pickSpot(ONE_MONITOR, 40, { full: [1] }), null);
  assert.equal(pickSpot(THREE_MONITORS, 40, { full: [1, 2, 3] }), null);
});

test('pickSpot: avoids full and avoid monitors when another is free', () => {
  const rnd = makeRnd(42);
  for (let i = 0; i < 60; i++) {
    const spot = pickSpot(THREE_MONITORS, 44, {
      avoid: new Set([1]),
      full: [2],
      from: { id: 1, x: 500, y: 500 },
      rnd,
    });
    assert.ok(spot);
    assert.equal(spot.id, 3);
    checkSpotOnDisplay(spot, THREE_MONITORS[2], 44, false);
  }
});

test('pickSpot: one monitor in avoid uses outer thirds and stays away from from', () => {
  const rnd = makeRnd(101);
  const R = 48;
  let from = { id: 1, x: 300, y: 500 };
  for (let i = 0; i < 300; i++) {
    const spot = pickSpot(ONE_MONITOR, R, {
      avoid: new Set([1]),
      from,
      rnd,
    });
    assert.ok(spot);
    assert.equal(spot.id, 1);
    checkSpotOnDisplay(spot, ONE_MONITOR[0], R, true);
    assert.ok(Math.hypot(spot.x - from.x, spot.y - from.y) >= R * 2.4);
    from = spot;
  }
});

test('pickSpot: small monitor shrinks margin but keeps ring (R*1.3) inside workArea', () => {
  const tiny = [
    {
      id: 9,
      bounds: { x: 0, y: 0, width: 220, height: 200 },
      workArea: { x: 0, y: 0, width: 220, height: 200 },
    },
  ];
  const R = 60; // wantPad = 121 (too big for 220), minPad = 78 (fits)
  const spot = pickSpot(tiny, R, { rnd: makeRnd(7) });
  assert.ok(spot);
  assert.equal(spot.id, 9);
  assert.ok(Number.isInteger(spot.x) && Number.isInteger(spot.y));
  assert.ok(spot.x >= R * 1.3 && 220 - spot.x >= R * 1.3);
  assert.ok(spot.y >= R * 1.3 && 200 - spot.y >= R * 1.3);

  // Monitor too small even for R*1.3 returns null.
  const impossible = [
    {
      id: 10,
      bounds: { x: 0, y: 0, width: 100, height: 100 },
      workArea: { x: 0, y: 0, width: 100, height: 100 },
    },
  ];
  assert.equal(pickSpot(impossible, R, { rnd: makeRnd(7) }), null);
});

test('pickSpot: picks another monitor in 3 of 4 cases when free', () => {
  const R = 40;
  const from = { id: 1, x: 500, y: 500 };

  // Deterministic boundary check: rnd < 0.75 switches monitor, rnd >= 0.75 stays.
  const sw = pickSpot(THREE_MONITORS, R, { from, rnd: () => 0.74 });
  assert.notEqual(sw.id, 1);

  const stay = pickSpot(THREE_MONITORS, R, { from, rnd: () => 0.75 });
  assert.equal(stay.id, 1);
  assert.ok(Math.hypot(stay.x - from.x, stay.y - from.y) >= R * 2.4);

  // Statistical check over 400 runs.
  const rnd = makeRnd(2026);
  let otherCount = 0;
  for (let i = 0; i < 400; i++) {
    const spot = pickSpot(THREE_MONITORS, R, { from, rnd });
    if (spot.id !== 1) otherCount++;
  }
  assert.ok(otherCount > 260 && otherCount < 340, `expected ~300/400, got ${otherCount}`);
});

test('pickSpot: 300 random spots on three monitors all obey every rule', () => {
  const rnd = makeRnd(999);
  const R = 45;
  const byId = new Map(THREE_MONITORS.map((d) => [d.id, d]));
  let from = { id: 1, x: 400, y: 400 };

  for (let i = 0; i < 300; i++) {
    const avoid = i % 5 === 0 ? new Set([2]) : i % 7 === 0 ? new Set([1, 2, 3]) : new Set();
    const full = i % 6 === 0 ? [3] : [];
    const spot = pickSpot(THREE_MONITORS, R, { avoid, full, from, rnd });
    assert.ok(spot, `spot ${i} should not be null`);
    assert.ok(!full.includes(spot.id), 'must never land on full-screen monitor');

    const nonFull = THREE_MONITORS.filter((d) => !full.includes(d.id));
    const hasFree = nonFull.some((d) => !avoid.has(d.id));
    if (hasFree) {
      assert.ok(!avoid.has(spot.id), 'must not land on avoid monitor when another is free');
    }

    const d = byId.get(spot.id);
    assert.ok(d, 'spot id must match a real monitor');
    checkSpotOnDisplay(spot, d, R, !hasFree);
    assert.ok(
      Math.hypot(spot.x - from.x, spot.y - from.y) >= R * 2.4,
      'must be at least R*2.4 away from previous spot'
    );
    from = spot;
  }
});

// --- 3. Walk class ---

test('Walk: constructor loads defaults and saved settings, plans next within +-20%', () => {
  let t = 100000;
  const store1 = makeStore();
  const wLow = new Walk(store1, { now: () => t, rnd: () => 0 });
  assert.deepEqual(wLow.d, { on: true, every: 10, style: 'deep' });
  assert.equal(wLow.next, t + 8 * 60000);

  const wHigh = new Walk(store1, { now: () => t, rnd: () => 1 });
  assert.equal(wHigh.next, t + 12 * 60000);

  const store2 = makeStore({ on: false, every: 20, style: 'comet' });
  const wSaved = new Walk(store2, { now: () => t, rnd: () => 0.5 });
  assert.deepEqual(wSaved.d, { on: false, every: 20, style: 'comet' });
  assert.equal(wSaved.next, t + 20 * 60000);
});

test('Walk: due returns time at next and resets on walked()', () => {
  let t = 0;
  const w = new Walk(makeStore(), { now: () => t, rnd: () => 0.5 });
  assert.equal(w.next, 600000);

  t = 599999;
  assert.equal(w.due({ free: true, here: 1, worked: new Set() }), null);

  t = 600000;
  assert.equal(w.due({ free: true, here: 1, worked: new Set() }), 'time');

  w.walked();
  assert.equal(w.next, 1200000);
  assert.equal(w.due({ free: true, here: 1, worked: new Set() }), null);
});

test('Walk: away triggers after >8s unbroken on worked monitor with 60s walk cooldown', () => {
  let t = 0;
  const w = new Walk(makeStore(), { now: () => t, rnd: () => 0.5 });
  const onWorked = { free: true, here: 1, worked: new Set([1]) };
  const offWorked = { free: true, here: 1, worked: new Set([2]) };

  assert.equal(w.due(onWorked), null);
  t = 8000;
  assert.equal(w.due(onWorked), null);
  t = 8001;
  assert.equal(w.due(onWorked), 'away');

  // After walked(), 60s cooldown blocks away.
  w.walked();
  t = 10000;
  assert.equal(w.due(onWorked), null);
  t = 68000; // 59.999s since walk at 8001
  assert.equal(w.due(onWorked), null);
  t = 68001; // 60s since walk at 8001 and >8s on worked
  assert.equal(w.due(onWorked), 'away');

  // Break resets the 8 seconds.
  w.walked();
  t = 200000;
  assert.equal(w.due(onWorked), null);
  t = 206000;
  assert.equal(w.due(offWorked), null);
  t = 207000;
  assert.equal(w.due(onWorked), null);
  t = 214000; // only 7s since 207000
  assert.equal(w.due(onWorked), null);
  t = 215001; // >8s since 207000
  assert.equal(w.due(onWorked), 'away');
});

test('Walk: not free or off never triggers and restarts the 8-second counter', () => {
  let t = 0;
  const w = new Walk(makeStore(), { now: () => t, rnd: () => 0.5 });
  const onWorked = { free: true, here: 1, worked: new Set([1]) };

  assert.equal(w.due(onWorked), null);
  t = 7000;
  assert.equal(w.due({ free: false, here: 1, worked: new Set([1]) }), null);
  t = 8000;
  assert.equal(w.due(onWorked), null);
  t = 15000; // only 7s since becoming free at 8000
  assert.equal(w.due(onWorked), null);
  t = 16001;
  assert.equal(w.due(onWorked), 'away');

  // Off disables both time and away.
  w.set({ on: false });
  t = 9999999;
  assert.equal(w.due(onWorked), null);
});

test('Walk: called() holds walks for 3 minutes and restarts the 8-second counter', () => {
  let t = 0;
  const w = new Walk(makeStore(), { now: () => t, rnd: () => 0.5 });
  const onWorked = { free: true, here: 1, worked: new Set([1]) };

  t = 590000;
  assert.equal(w.due(onWorked), null);
  t = 595000;
  w.called(); // hold until 775000

  t = 600000; // past next, still held
  assert.equal(w.due(onWorked), null);
  t = 774999;
  assert.equal(w.due(onWorked), null);
  t = 775000;
  assert.equal(w.due({ free: true, here: 1, worked: new Set() }), 'time');

  // Also test away timer restarts after 3-minute hold when next is far away.
  w.walked();
  t = 780000;
  w.called(); // hold until 960000
  t = 959999;
  assert.equal(w.due(onWorked), null);
  t = 960000;
  assert.equal(w.due(onWorked), null);
  t = 968000;
  assert.equal(w.due(onWorked), null);
  t = 968001;
  assert.equal(w.due(onWorked), 'away');
});

test('Walk: set() validates every (1..240) and style, and saves', () => {
  let t = 0;
  const store = makeStore();
  const w = new Walk(store, { now: () => t, rnd: () => 0.5 });

  w.set({ every: 0, style: 'rocket' });
  assert.equal(w.d.every, 10);
  assert.equal(w.d.style, 'deep');

  w.set({ every: 241 });
  assert.equal(w.d.every, 10);

  w.set({ every: 1, style: 'firefly', on: false });
  assert.deepEqual(w.d, { on: false, every: 1, style: 'firefly' });
  assert.deepEqual(store.saved, { on: false, every: 1, style: 'firefly' });
  assert.equal(w.next, 60000);

  w.set({ every: 240, on: true, style: 'deep' });
  assert.deepEqual(w.d, { on: true, every: 240, style: 'deep' });
  assert.equal(w.next, 240 * 60000);
});

test('Walk: way() returns fixed style or non-repeating random style for mix', () => {
  
  const w = new Walk(makeStore(), { rnd: makeRnd(55) });
  w.set({ style: "mix" });
  let prev = null;
  const seen = new Set();
  for (let i = 0; i < 80; i++) {
    const s = w.way();
    assert.notEqual(s, 'mix');
    assert.notEqual(s, prev, 'mix must not repeat the last style');
    seen.add(s);
    prev = s;
  }
  assert.equal(seen.size, 7);

  w.set({ style: 'breeze' });
  assert.equal(w.way(), 'breeze');
  assert.equal(w.way(), 'breeze');
});

// --- 4. ask (50+ sentences including positives, wrappers, STT slips, and nulls) ---

test('ask: understands walk commands and rejects unrelated sentences', () => {
  const cases = [
    // go
    ['go for a walk', { op: 'go' }],
    ['take a walk', { op: 'go' }],
    ['walk around', { op: 'go' }],
    ['wander around', { op: 'go' }],
    ['have a stroll', { op: 'go' }],
    ['fly around a bit', { op: 'go' }],
    ['float around', { op: 'go' }],
    ['stretch your legs', { op: 'go' }],
    ['Alfred, could you go for a walk please?', { op: 'go' }],
    ['wonder around a bit, can you, Alfred?', { op: 'go' }],

    // off
    ['stop walking around', { op: 'off' }],
    ['stay where you are', { op: 'off' }],
    ['stay there', { op: 'off' }],
    ['stand still', { op: 'off' }],
    ["don't move around", { op: 'off' }],
    ['no more walks', { op: 'off' }],
    ["don't wander", { op: 'off' }],
    ['Alferd, stay where you are, could you please?', { op: 'off' }],
    ['dont wonder around, Alfred', { op: 'off' }],

    // on
    ['you can walk around again', { op: 'on' }],
    ['start walking', { op: 'on' }],
    ['walk around by yourself', { op: 'on' }],
    ['move around freely', { op: 'on' }],
    ['roam', { op: 'on' }],
    ['please roam around, Alfred', { op: 'on' }],
    ['hey Alfred, you can float around again', { op: 'on' }],

    // every
    ['walk every 5 minutes', { op: 'every', minutes: 5 }],
    ['walk around more often', { op: 'every', by: 'more' }],
    ['walk around less often', { op: 'every', by: 'less' }],
    ['walk every half an hour', { op: 'every', minutes: 30 }],
    ['walk once an hour', { op: 'every', minutes: 60 }],
    ['Alfred, please float every 15 mins', { op: 'every', minutes: 15 }],
    ['wander every two hours, could you?', { op: 'every', minutes: 120 }],
    ['walk every twenty five minutes', { op: 'every', minutes: 25 }],
    ['walk every hour and a half', { op: 'every', minutes: 90 }],
    ["don't walk around so often", { op: 'every', by: 'less' }],

    // style
    ['float like a comet', { op: 'style', style: 'comet' }],
    ['use the bubble float', { op: 'style', style: 'bubble' }],
    ['walk like a firefly', { op: 'style', style: 'firefly' }],
    ['try another float', { op: 'style', style: 'next' }],
    ['surprise me with the float', { op: 'style', style: 'mix' }],
    ['Alfred, float like a comment please', { op: 'style', style: 'comet' }],
    ['use the plane float, can you?', { op: 'style', style: 'plain' }],
    ['walk like a fire fly', { op: 'style', style: 'firefly' }],
    ['change the float to deep', { op: 'style', style: 'deep' }],
    ['float in loops', { op: 'style', style: 'loop' }],
    ['switch to the breeze float', { op: 'style', style: 'breeze' }],

    // styles
    ['which floats are there', { op: 'styles' }],
    ['how can you float', { op: 'styles' }],
    ['Alfred, what are your float styles please?', { op: 'styles' }],

    // must be null (unrelated sentences)
    ['I go for a walk every morning', null],
    ['remind me to walk the dog', null],
    ['walk me through the settings', null],
    ['move to monitor 2', null],
    ['stop', null],
    ['stay hidden', null],
    ['float the idea to my boss', null],
    ['Alfred, please stop', null],
    ['could you stay hidden, Alfred?', null],
    ['I like to wander around the city', null],
    ['set a timer for 5 minutes', null],
    ['remind me every half an hour', null],
    ['a comet passed by last night', null],
    ['pop the bubble on the chart', null],
    ['how do you work', null],
    ['', null],
  ];

  assert.ok(cases.length >= 40, 'must test at least 40 sentences');
  for (const [text, expected] of cases) {
    assert.deepEqual(ask(text), expected, `failed for: ${JSON.stringify(text)}`);
  }
});
