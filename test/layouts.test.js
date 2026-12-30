'use strict';

const test = require('node:test');
const assert = require('node:assert');
const { ask, keep, plan, say, about } = require('../core/layouts');

// --- ask: positive sentences ---

const POSITIVE_CASES = [
  // save
  ['remember this layout as work', {}, { op: 'save', name: 'work' }],
  ['save my windows as gaming', {}, { op: 'save', name: 'gaming' }],
  ['keep this window layout, call it study', {}, { op: 'save', name: 'study' }],
  ['remember where my windows are', {}, { op: 'save', name: 'usual' }],
  ['Alfred, please save my windows as deep work for me now?', {}, { op: 'save', name: 'deep work' }],
  ['Could you remember this layout as late night study?', {}, { op: 'save', name: 'late night study' }],
  ['keep where my windows are now', {}, { op: 'save', name: 'usual' }],
  ['save the reading layout', {}, { op: 'save', name: 'reading' }],
  ['remember this window setup as morning focus', {}, { op: 'save', name: 'morning focus' }],
  ['I want you to keep this layout called coding', {}, { op: 'save', name: 'coding' }],

  // use
  ['put my windows back as work', {}, { op: 'use', name: 'work' }],
  ['work layout please', { names: ['work', 'gaming', 'reading', 'coding'] }, { op: 'use', name: 'work' }],
  ['use the gaming layout', { names: ['work', 'gaming', 'reading', 'coding'] }, { op: 'use', name: 'gaming' }],
  ['set up my windows for study', {}, { op: 'use', name: 'study' }],
  ['arrange my windows like work', {}, { op: 'use', name: 'work' }],
  ['put my windows where they usually are', {}, { op: 'use', name: 'usual' }],
  ['Alfred, can you put my windows back as work again?', {}, { op: 'use', name: 'work' }],
  ['study window layout', {}, { op: 'use', name: 'study' }],
  ['switch to the reading layout please', { names: ['work', 'gaming', 'reading', 'coding'] }, { op: 'use', name: 'reading' }],
  ['restore my coding layout', { names: ['work', 'gaming', 'reading', 'coding'] }, { op: 'use', name: 'coding' }],
  ['work', { names: ['work', 'gaming'] }, { op: 'use', name: 'work' }],
  ['Gaming, please', { names: ['work', 'gaming'] }, { op: 'use', name: 'gaming' }],
  ['switch to deep work', { names: ['deep work'] }, { op: 'use', name: 'deep work' }],
  ['back to study now', { names: ['study'] }, { op: 'use', name: 'study' }],

  ['move my windows back to the left monitor', {}, { op: 'gather', to: 'left' }],
  ['switch to the code and chat layout', { names: ['code and chat'] }, { op: 'use', name: 'code and chat' }],
  ['edit video layout', { names: ['edit video'] }, { op: 'use', name: 'edit video' }],

  // drop
  ['forget the work layout', {}, { op: 'drop', name: 'work' }],
  ['delete my gaming layout', {}, { op: 'drop', name: 'gaming' }],
  ['Alfred, remove the deep work window layout please', {}, { op: 'drop', name: 'deep work' }],
  ['drop layout study', {}, { op: 'drop', name: 'study' }],

  // names
  ['which layouts do you know', {}, { op: 'names' }],
  ['what window layouts have I saved', {}, { op: 'names' }],
  ['Alfred, list my saved layouts please?', {}, { op: 'names' }],
  ['what layouts are saved?', {}, { op: 'names' }],

  // list
  ['what is open on the TV', {}, { op: 'list', to: 'tv' }],
  ['which windows are on the main monitor', {}, { op: 'list', to: 'main' }],
  ['what windows do I have open', {}, { op: 'list', to: null }],
  ["what's open on the right screen?", {}, { op: 'list', to: 'right' }],
  ['what windows are open on the laptop', {}, { op: 'list', to: 'laptop' }],
  ['Alfred, what is open on the other monitor?', {}, { op: 'list', to: 'other' }],
  ['which windows are open here', {}, { op: 'list', to: 'here' }],
  ['what is on the main monitor', {}, { op: 'list', to: 'main' }],
  ['list my open windows', {}, { op: 'list', to: null }],

  // gather
  ['bring all my windows to the main monitor', {}, { op: 'gather', to: 'main' }],
  ['move everything to the TV', {}, { op: 'gather', to: 'tv' }],
  ['gather my windows here', {}, { op: 'gather', to: 'here' }],
  ['I want you to move everything to the main pc now', {}, { op: 'gather', to: 'main' }],
  ['move everything to the laptop', {}, { op: 'gather', to: 'laptop' }],
  ['move everything to the left screen', {}, { op: 'gather', to: 'left' }],
  ['move everything here please', {}, { op: 'gather', to: 'here' }],
  ['bring all my windows to the other monitor', {}, { op: 'gather', to: 'other' }],

  // swap
  ['swap the windows on the TV and the main monitor', {}, { op: 'swap', a: 'tv', b: 'main' }],
  ['swap the left and right monitor', {}, { op: 'swap', a: 'left', b: 'right' }],
  ['Alfred, could you swap the TV and the laptop for me?', {}, { op: 'swap', a: 'tv', b: 'laptop' }],
  ['swap the main screen with the other screen', {}, { op: 'swap', a: 'main', b: 'other' }],

  // clear
  ['put away everything on the TV', {}, { op: 'clear', to: 'tv' }],
  ['clear the main screen', {}, { op: 'clear', to: 'main' }],
  ['minimise all windows', {}, { op: 'clear', to: null }],
  ['show my desktop', {}, { op: 'clear', to: null }],
  ['minimize all windows please', {}, { op: 'clear', to: null }],
  ['clear the left monitor', {}, { op: 'clear', to: 'left' }],
  ['minimise all windows on the right monitor', {}, { op: 'clear', to: 'right' }],
  ['clear this screen', {}, { op: 'clear', to: 'here' }]
];

// --- ask: sentences that must give null ---

const NULL_CASES = [
  ['save my current layout', {}],
  ['arrange my windows into two columns', {}],
  ['time line layout', {}],
  ['what is on TV tonight', {}],
  ['what is on TV', {}],
  ['what is on my calendar', {}],
  ['what is on the list', {}],
  ['clear my list', {}],
  ['clear the chat', {}],
  ['clear the table', {}],
  ['clear everything', {}],
  ['how do I save a layout in excel', {}],
  ['Alfred, how do I arrange my windows?', {}],
  ['can I save a layout in a drawing app?', {}],
  ['why did my windows move to the TV?', {}],
  ['I moved everything to the main monitor', {}],
  ['I saved my windows as gaming', {}],
  ['I cleared the main screen earlier', {}],
  ['we swapped the left and right monitor', {}],
  ['yesterday I put my windows back as work', {}],
  ['remember this layout as it', {}],
  ['save my windows as this', {}],
  ['keep this window layout, call it that', {}],
  ['save my windows as one two three four', {}],
  ['save my windows as abcdefghijklmnopqrstuvwxy', {}],
  ['work', { names: [] }],
  ['gaming', { names: ['work'] }],
  ['switch to study', { names: [] }],
  ['move everything to the left', {}],
  ['move everything to the trash', {}],
  ['move everything to the folder', {}],
  ['swap the left and right', {}],
  ['swap the TV and the TV', {}],
  ["don't minimise all windows", {}],
  ['do not clear the main screen', {}],
  ['what is open nearby', {}],
  ['what layout', {}],
  ['delete my layout', {}],
  ['hello Alfred', {}],
  ['   ', {}]
];

test('ask: handles positive requests', () => {
  assert.ok(POSITIVE_CASES.length >= 40);
  for (const [text, opts, expected] of POSITIVE_CASES) {
    assert.deepStrictEqual(ask(text, opts), expected, `Failed for: "${text}"`);
  }
});

test('ask: returns null for non-requests, past tense, how-to, and bad names', () => {
  assert.ok(NULL_CASES.length >= 25);
  assert.ok(POSITIVE_CASES.length + NULL_CASES.length >= 60);
  for (const [text, opts] of NULL_CASES) {
    assert.strictEqual(ask(text, opts), null, `Expected null for: "${text}"`);
  }
  assert.strictEqual(ask(null), null);
  assert.strictEqual(ask(undefined), null);
});

// --- keep ---

test('keep: filters mine/empty apps, drops titles, assigns n, and maps displays', () => {
  // Pass displays unsorted to check sorting by x.
  const displays = [
    { id: 'right', workArea: { x: 1920, y: 0, width: 1920, height: 1040 } },
    { id: 'left', workArea: { x: 0, y: 0, width: 1920, height: 1040 } }
  ];
  const windows = [
    { h: 1, title: 'Alfred', app: 'Alfred', rect: { x: 10, y: 10, width: 400, height: 300 }, state: 'normal', mine: true },
    { h: 2, title: 'Private Document', app: 'Writer', rect: { x: 100, y: 100, width: 960, height: 520 }, state: 'normal', mine: false },
    { h: 3, title: 'No App', app: '', rect: { x: 0, y: 0, width: 500, height: 400 }, state: 'normal', mine: false },
    { h: 4, title: 'Second Doc', app: 'Writer', rect: { x: 2020, y: 200, width: 960, height: 520 }, state: 'max', mine: false },
    { h: 5, title: 'Far Away', app: 'Notes', rect: { x: 5000, y: 500, width: 400, height: 300 }, state: 'min', mine: false }
  ];

  const saved = keep(windows, displays);
  assert.strictEqual(saved.length, 3);

  assert.strictEqual('title' in saved[0], false);
  assert.deepStrictEqual(saved[0], {
    app: 'Writer',
    n: 0,
    rect: { x: 100, y: 100, width: 960, height: 520 },
    state: 'normal',
    screen: { x: 0, y: 0, w: 1920, h: 1040, i: 0 },
    rel: { x: 100 / 1920, y: 100 / 1040, width: 0.5, height: 0.5 }
  });

  assert.strictEqual('title' in saved[1], false);
  assert.strictEqual(saved[1].app, 'Writer');
  assert.strictEqual(saved[1].n, 1);
  assert.strictEqual(saved[1].state, 'max');
  assert.deepStrictEqual(saved[1].screen, { x: 1920, y: 0, w: 1920, h: 1040, i: 1 });
  assert.strictEqual(saved[1].rel.x, 100 / 1920);

  // No overlap: nearest monitor is display 1 (x: 1920..3840).
  assert.strictEqual(saved[2].app, 'Notes');
  assert.strictEqual(saved[2].n, 0);
  assert.strictEqual(saved[2].state, 'min');
  assert.strictEqual(saved[2].screen.i, 1);
});

test('keep: picks display with biggest overlap and caps at 30 windows', () => {
  const displays = [
    { id: 'd0', workArea: { x: 0, y: 0, width: 1000, height: 800 } },
    { id: 'd1', workArea: { x: 1000, y: 0, width: 1000, height: 800 } }
  ];
  const windows = [];
  for (let i = 0; i < 35; i++) {
    windows.push({
      h: i + 1,
      title: 'Window ' + i,
      app: 'Browser',
      rect: { x: 900, y: 100, width: 400, height: 300 },
      state: 'normal',
      mine: false
    });
  }

  const saved = keep(windows, displays);
  assert.strictEqual(saved.length, 30);
  // 100px on d0, 300px on d1 -> belongs to d1.
  assert.strictEqual(saved[0].screen.i, 1);
  assert.strictEqual(saved[0].n, 0);
  assert.strictEqual(saved[29].n, 29);
});

// --- plan ---

test('plan: keeps exact rect on same monitors, skips windows within 6px and same state', () => {
  const displays = [
    { id: 'd0', workArea: { x: 0, y: 0, width: 1920, height: 1040 } },
    { id: 'd1', workArea: { x: 1920, y: 0, width: 1920, height: 1040 } }
  ];
  const saved = keep([
    { h: 1, title: 'a', app: 'Browser', rect: { x: 100, y: 100, width: 800, height: 600 }, state: 'normal', mine: false },
    { h: 2, title: 'b', app: 'Browser', rect: { x: 2000, y: 50, width: 900, height: 700 }, state: 'max', mine: false },
    { h: 3, title: 'c', app: 'Chat', rect: { x: 100, y: 100, width: 500, height: 500 }, state: 'normal', mine: false },
    { h: 4, title: 'd', app: 'Chat', rect: { x: 600, y: 100, width: 500, height: 500 }, state: 'normal', mine: false }
  ], displays);

  const current = [
    // Within 6px and same state -> should be skipped.
    { h: 10, title: 'x', app: 'Browser', rect: { x: 105, y: 96, width: 804, height: 595 }, state: 'normal', mine: false },
    // Same place but different state -> must move.
    { h: 11, title: 'y', app: 'Browser', rect: { x: 2000, y: 50, width: 900, height: 700 }, state: 'normal', mine: false }
    // Chat is closed -> listed once in missing.
  ];

  const result = plan(saved, current, displays);
  assert.deepStrictEqual(result.moves, [
    { h: 11, rect: { x: 2000, y: 50, width: 900, height: 700 }, state: 'max' }
  ]);
  assert.deepStrictEqual(result.missing, ['Chat']);
});

test('plan: matches first open windows when fewer windows of an app are open', () => {
  const displays = [{ id: 'd0', workArea: { x: 0, y: 0, width: 1920, height: 1040 } }];
  const saved = keep([
    { h: 1, title: 'a', app: 'Editor', rect: { x: 50, y: 50, width: 800, height: 600 }, state: 'normal', mine: false },
    { h: 2, title: 'b', app: 'Editor', rect: { x: 900, y: 50, width: 800, height: 600 }, state: 'normal', mine: false }
  ], displays);

  const current = [
    { h: 20, title: 'open', app: 'Editor', rect: { x: 300, y: 200, width: 600, height: 400 }, state: 'normal', mine: false }
  ];

  const result = plan(saved, current, displays);
  assert.deepStrictEqual(result.moves, [
    { h: 20, rect: { x: 50, y: 50, width: 800, height: 600 }, state: 'normal' }
  ]);
  assert.deepStrictEqual(result.missing, []);
});

test('plan: scales with rel on different monitor size and enforces min 300x200 inside workArea', () => {
  const oldDisplays = [{ id: 'old', workArea: { x: 0, y: 0, width: 2000, height: 1000 } }];
  const saved = keep([
    // Big half-screen window.
    { h: 1, title: 'a', app: 'Browser', rect: { x: 1000, y: 0, width: 1000, height: 1000 }, state: 'normal', mine: false },
    // Very small window near bottom-right corner.
    { h: 2, title: 'b', app: 'Clock', rect: { x: 1850, y: 900, width: 150, height: 100 }, state: 'normal', mine: false }
  ], oldDisplays);

  const newDisplays = [{ id: 'new', workArea: { x: 40, y: 20, width: 1200, height: 800 } }];
  const current = [
    { h: 10, title: 'a', app: 'Browser', rect: { x: 0, y: 0, width: 400, height: 400 }, state: 'normal', mine: false },
    { h: 11, title: 'b', app: 'Clock', rect: { x: 0, y: 0, width: 400, height: 400 }, state: 'normal', mine: false }
  ];

  const result = plan(saved, current, newDisplays);
  assert.strictEqual(result.moves.length, 2);

  // Browser: right half of new workArea (x: 40 + 600 = 640, y: 20, w: 600, h: 800).
  assert.deepStrictEqual(result.moves[0], {
    h: 10,
    rect: { x: 640, y: 20, width: 600, height: 800 },
    state: 'normal'
  });

  // Clock: scaled size would be 90x80 -> clamped to 300x200 and kept inside workArea.
  const clockRect = result.moves[1].rect;
  assert.strictEqual(clockRect.width, 300);
  assert.strictEqual(clockRect.height, 200);
  assert.ok(clockRect.x >= 40);
  assert.ok(clockRect.y >= 20);
  assert.ok(clockRect.x + clockRect.width <= 40 + 1200);
  assert.ok(clockRect.y + clockRect.height <= 20 + 800);
});

test('plan: puts windows from missing monitors onto the last monitor using rel', () => {
  const twoDisplays = [
    { id: 'd0', workArea: { x: 0, y: 0, width: 1920, height: 1040 } },
    { id: 'd1', workArea: { x: 1920, y: 0, width: 1280, height: 720 } }
  ];
  const saved = keep([
    { h: 1, title: 'a', app: 'Browser', rect: { x: 0, y: 0, width: 960, height: 1040 }, state: 'normal', mine: false },
    { h: 2, title: 'b', app: 'Music', rect: { x: 1920 + 640, y: 0, width: 640, height: 360 }, state: 'normal', mine: false }
  ], twoDisplays);

  // Only one monitor now (same size as old d0).
  const oneDisplay = [{ id: 'only', workArea: { x: 0, y: 0, width: 1920, height: 1040 } }];
  const current = [
    { h: 10, title: 'a', app: 'Browser', rect: { x: 100, y: 100, width: 500, height: 500 }, state: 'normal', mine: false },
    { h: 11, title: 'b', app: 'Music', rect: { x: 100, y: 100, width: 500, height: 500 }, state: 'normal', mine: false }
  ];

  const result = plan(saved, current, oneDisplay);
  assert.strictEqual(result.moves.length, 2);
  // Music was on right-top quarter of d1 -> right-top quarter of the only monitor.
  assert.deepStrictEqual(result.moves[1], {
    h: 11,
    rect: { x: 960, y: 0, width: 960, height: 520 },
    state: 'normal'
  });
});

// --- about ---

test('about: lists non-minimised apps front first, without mine, each once', () => {
  const displays = [
    { id: 'd0', workArea: { x: 0, y: 0, width: 1920, height: 1040 } },
    { id: 'd1', workArea: { x: 1920, y: 0, width: 1920, height: 1040 } }
  ];
  const windows = [
    { h: 1, title: 'Alfred', app: 'Alfred', rect: { x: 10, y: 10, width: 400, height: 300 }, state: 'normal', mine: true },
    { h: 2, title: 'Code 1', app: 'Editor', rect: { x: 100, y: 100, width: 800, height: 600 }, state: 'normal', mine: false },
    { h: 3, title: 'Hidden', app: 'Music', rect: { x: 100, y: 100, width: 800, height: 600 }, state: 'min', mine: false },
    { h: 4, title: 'Web', app: 'Browser', rect: { x: 2000, y: 100, width: 800, height: 600 }, state: 'max', mine: false },
    { h: 5, title: 'Code 2', app: 'editor', rect: { x: 200, y: 200, width: 800, height: 600 }, state: 'normal', mine: false },
    { h: 6, title: 'Pad', app: 'Notes', rect: { x: 300, y: 200, width: 500, height: 400 }, state: 'normal', mine: false }
  ];

  assert.deepStrictEqual(about(windows, displays, 0), ['Editor', 'Notes']);
  assert.deepStrictEqual(about(windows, displays, 1), ['Browser']);
  assert.deepStrictEqual(about(windows, displays, null), ['Editor', 'Browser', 'Notes']);
  assert.deepStrictEqual(about(windows, displays, 5), []);
});

// --- say ---

test('say: formats short English app lists with deduplication and max 4 names', () => {
  assert.strictEqual(say([]), '');
  assert.strictEqual(say(null), '');
  assert.strictEqual(say(['firefox']), 'Firefox');
  assert.strictEqual(say(['firefox', 'Firefox', 'discord']), 'Firefox and Discord');
  assert.strictEqual(say(['firefox', 'discord', 'notes']), 'Firefox, Discord and Notes');
  assert.strictEqual(say(['firefox', 'discord', 'notes', 'music']), 'Firefox, Discord, Notes and Music');
  assert.strictEqual(
    say(['firefox', 'discord', 'notes', 'music', 'editor']),
    'Firefox, Discord, Notes, Music and 1 more'
  );
  assert.strictEqual(
    say(['firefox', 'discord', 'notes', 'music', 'editor', 'chat', 'mail']),
    'Firefox, Discord, Notes, Music and 3 more'
  );
});
