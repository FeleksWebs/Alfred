"use strict";

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { ask, place, side } = require('../core/arrange');

const front = () => ({ kind: 'front' });
const app = (name) => ({ kind: 'app', name });
const win = (what, to, tab) => (tab ? { do: 'window', what, to, tab: true } : { do: 'window', what, to });
const sz = (what, how) => ({ do: 'size', what, how });
const pair = (a, b) => ({ do: 'pair', a, b });
const snd = (to) => ({ do: 'sound', to });
const mus = (what, to) => ({ do: 'music', what, to });
const opn = (name, to) => ({ do: 'open', name, to });

const UNDERSTOOD = [
  ['move this window to the tv', [win(front(), 'tv')]],
  ['send the current window to the left monitor', [win(front(), 'left')]],
  ['throw what I am looking at to the main pc', [win(front(), 'main')]],
  ['bring my current fire fox tab to the tee vee', [win(front(), 'tv', true)]],
  ['push this tab over to screen 2', [win(front(), '2', true)]],
  ['shift it to the other monitor', [win(front(), 'other')]],
  ['drag firefox to the second moniter', [win(app('firefox'), 'second')]],
  ['take my spotify app to the right display', [win(app('spotify'), 'right')]],
  ['move the music to the main computer', [win(app('music'), 'main')]],
  ['pop vlc over to the t v', [win(app('vlc'), 'tv')]],
  ['Alfred, can you please get discord to the left screen for me?', [win(app('discord'), 'left')]],
  ['stick my firefox tab on monitor 2', [win(app('firefox'), '2', true)]],
  ['I would like chrome on the main monitor', [win(app('chrome'), 'main')]],
  ['maximise this window', [sz(front(), 'full')]],
  ['make firefox full size', [sz(app('firefox'), 'full')]],
  ['have vlc fill the screen', [sz(app('vlc'), 'full')]],
  ['snap spotify to the left', [sz(app('spotify'), 'left')]],
  ['put discord on the right half', [sz(app('discord'), 'right')]],
  ['put notepad on the top half', [sz(app('notepad'), 'top')]],
  ['put the browser on the bottom', [sz(app('browser'), 'bottom')]],
  ['minimise discord', [sz(app('discord'), 'small')]],
  ['put it away', [sz(front(), 'small')]],
  ['restore firefox', [sz(app('firefox'), 'back')]],
  ['make this window normal size', [sz(front(), 'back')]],
  ['put firefox and discord side by side', [pair('firefox', 'discord')]],
  ['could you tile chrome and notepad?', [pair('chrome', 'notepad')]],
  ['put vlc next to spotify', [pair('vlc', 'spotify')]],
  ['change the windows output to the tv', [snd('tv')]],
  ['switch the sound to my headphones', [snd('headphones')]],
  ['play the sound on the tv', [snd('tv')]],
  ['use the speakers', [snd('speakers')]],
  ['windows audio to tv', [snd('tv')]],
  ['switch the windows out put to my headset', [snd('headset')]],
  ['put some music on the tv', [mus('', 'tv')]],
  ['play some jazz on the tv', [mus('jazz', 'tv')]],
  ['open youtube on the tv', [opn('youtube', 'tv')]],
  ['open spotify on the left monitor', [opn('spotify', 'left')]],
  [
    'put firefox on the left and discord on the right',
    [sz(app('firefox'), 'left'), sz(app('discord'), 'right')]
  ],
  [
    'move this to the tv and make it full screen',
    [win(front(), 'tv'), sz(front(), 'full')]
  ],
  [
    'put some music on the tv and the sound too',
    [mus('', 'tv'), snd('tv')]
  ],
  [
    'put spotify on the tv and play',
    [win(app('spotify'), 'tv'), mus('', null)]
  ],
  [
    'move firefox to the tv, maximise it, and also switch the sound to the tv',
    [win(app('firefox'), 'tv'), sz(app('firefox'), 'full'), snd('tv')]
  ],
  [
    'put vlc on the tv, make it full screen, and the sound as well',
    [win(app('vlc'), 'tv'), sz(app('vlc'), 'full'), snd('tv')]
  ],
  [
    'open youtube on the tv, then change the windows output to the tv, and play some jazz',
    [opn('youtube', 'tv'), snd('tv'), mus('jazz', null)]
  ],
  [
    'move firefox and discord to the tv, minimise spotify, open notepad on the left screen, and use the speakers',
    [win(app('firefox'), 'tv'), win(app('discord'), 'tv'), sz(app('spotify'), 'small'), opn('notepad', 'left'), snd('speakers')]
  ]
];

const MUST_BE_NULL = [
  'move to the tv',
  'go to the left screen',
  'come to the main monitor',
  'stay on top',
  'move yourself to the tv',
  'move alfred to the right monitor',
  'move the file to documents',
  'move the dentist to Friday',
  'put milk on my list',
  'put the meeting on my calendar',
  'move the folder to downloads',
  'send the email to archive',
  'put a reminder on for tomorrow',
  'move report.pdf to the tv',
  'open spotify',
  'open youtube',
  'play some jazz',
  'play some music',
  'turn up the volume',
  'turn down the volume on the tv',
  'mute the sound',
  'talk through my headphones',
  'speak on the tv',
  'speak through the speakers',
  'I put the tv on the wall',
  'what should I put on the tv tonight?',
  'the music on the tv was loud',
  'where is firefox?',
  'move firefox to the tv and make me a coffee',
  'put firefox on the left and open spotify'
];

// Deterministic PRNG for pure, repeatable geometry tests.
function makeRnd(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function rndInt(rnd, lo, hi) {
  return lo + Math.floor(rnd() * (hi - lo + 1));
}

describe('ask() understood sentences', () => {
  it('has 45 exact test cases', () => {
    assert.equal(UNDERSTOOD.length, 45);
    for (const [text, steps] of UNDERSTOOD) {
      assert.deepEqual(ask(text), { steps }, `failed for: ${text}`);
    }
  });
});

describe('ask() rejected sentences', () => {
  it('returns null for 30 unsupported sentences', () => {
    assert.equal(MUST_BE_NULL.length, 30);
    for (const text of MUST_BE_NULL) {
      assert.equal(ask(text), null, `expected null for: ${text}`);
    }
  });

  it('returns null for empty, invalid, or >5 steps', () => {
    assert.equal(ask(''), null);
    assert.equal(ask('   '), null);
    assert.equal(ask(null), null);
    const six = 'minimise a, minimise b, minimise c, minimise d, minimise e, minimise f';
    assert.equal(ask(six), null);
  });
});

describe('side()', () => {
  it('splits even, odd, and negative work areas cleanly', () => {
    const a = { x: -1920, y: 40, width: 1365, height: 727 };
    const full = side(a, 'full');
    const left = side(a, 'left');
    const right = side(a, 'right');
    const top = side(a, 'top');
    const bottom = side(a, 'bottom');

    assert.deepEqual(full, a);
    assert.deepEqual(left, { x: -1920, y: 40, width: 682, height: 727 });
    assert.deepEqual(right, { x: -1238, y: 40, width: 683, height: 727 });
    assert.deepEqual(top, { x: -1920, y: 40, width: 1365, height: 363 });
    assert.deepEqual(bottom, { x: -1920, y: 403, width: 1365, height: 364 });
    assert.equal(side(a, 'unknown'), null);
  });

  it('holds whole-number and tiling rules on random work areas', () => {
    const rnd = makeRnd(42);
    for (let i = 0; i < 100; i++) {
      const a = {
        x: rndInt(rnd, -3840, 3840),
        y: rndInt(rnd, -1080, 1080),
        width: rndInt(rnd, 320, 3840),
        height: rndInt(rnd, 240, 2160)
      };
      const [f, l, r, t, b] = ['full', 'left', 'right', 'top', 'bottom'].map((h) => side(a, h));
      for (const box of [f, l, r, t, b]) {
        assert.ok(Number.isInteger(box.x) && Number.isInteger(box.y));
        assert.ok(Number.isInteger(box.width) && Number.isInteger(box.height));
      }
      assert.equal(l.x, a.x);
      assert.equal(l.x + l.width, r.x);
      assert.equal(r.x + r.width, a.x + a.width);
      assert.equal(t.y, a.y);
      assert.equal(t.y + t.height, b.y);
      assert.equal(b.y + b.height, a.y + a.height);
    }
  });
});

describe('place()', () => {
  it('fills target when window filled source within 20px', () => {
    const from = { x: 0, y: 0, width: 1920, height: 1040 };
    const to = { x: 1920, y: 0, width: 3840, height: 2120 };
    assert.deepEqual(place({ x: 0, y: 0, width: 1920, height: 1040 }, from, to), to);
    assert.deepEqual(place({ x: -8, y: -8, width: 1936, height: 1056 }, from, to), to);
    assert.deepEqual(place({ x: 10, y: 10, width: 1900, height: 1020 }, from, to), to);
    const notFull = place({ x: 0, y: 0, width: 1890, height: 1040 }, from, to);
    assert.equal(notFull.width, 1890);
  });

  it('keeps proportion, keeps size when it fits, shrinks when too big', () => {
    const from = { x: 0, y: 0, width: 1920, height: 1080 };
    const big = { x: 1920, y: 0, width: 2560, height: 1440 };
    const small = { x: -1280, y: 0, width: 1280, height: 720 };

    // Centered window stays centered with same size on bigger monitor.
    assert.deepEqual(
      place({ x: 560, y: 240, width: 800, height: 600 }, from, big),
      { x: 2800, y: 420, width: 800, height: 600 }
    );
    // Flush right-bottom stays flush right-bottom.
    assert.deepEqual(
      place({ x: 1120, y: 480, width: 800, height: 600 }, from, big),
      { x: 3680, y: 840, width: 800, height: 600 }
    );
    // Window taller and wider than target shrinks to fit inside target.
    assert.deepEqual(
      place({ x: 100, y: 100, width: 1500, height: 900 }, from, small),
      { x: -1280, y: 0, width: 1280, height: 720 }
    );
  });

  it('keeps all invariants on 200 random windows and monitors', () => {
    const rnd = makeRnd(99);
    for (let i = 0; i < 200; i++) {
      const from = {
        x: rndInt(rnd, -2000, 2000),
        y: rndInt(rnd, -1000, 1000),
        width: rndInt(rnd, 640, 3840),
        height: rndInt(rnd, 480, 2160)
      };
      const to = {
        x: rndInt(rnd, -2000, 2000),
        y: rndInt(rnd, -1000, 1000),
        width: rndInt(rnd, 640, 3840),
        height: rndInt(rnd, 480, 2160)
      };
      const w = {
        x: from.x + rndInt(rnd, -50, from.width),
        y: from.y + rndInt(rnd, -50, from.height),
        width: rndInt(rnd, 120, from.width + 100),
        height: rndInt(rnd, 100, from.height + 100)
      };
      const res = place(w, from, to);

      assert.ok(Number.isInteger(res.x) && Number.isInteger(res.y));
      assert.ok(Number.isInteger(res.width) && Number.isInteger(res.height));
      assert.ok(res.x >= to.x && res.y >= to.y);
      assert.ok(res.x + res.width <= to.x + to.width);
      assert.ok(res.y + res.height <= to.y + to.height);

      const filled =
        Math.abs(w.x - from.x) <= 20 &&
        Math.abs(w.y - from.y) <= 20 &&
        Math.abs((w.x + w.width) - (from.x + from.width)) <= 20 &&
        Math.abs((w.y + w.height) - (from.y + from.height)) <= 20;

      if (filled) {
        assert.deepEqual(res, to);
      } else {
        assert.equal(res.width, Math.min(w.width, to.width));
        assert.equal(res.height, Math.min(w.height, to.height));
      }
    }
  });
});

it('found by the review: sizes in two words, songs with "to" inside', () => {
  const one = t => ask(t)?.steps[0];
  assert.equal(one('unmaximize chrome')?.how, 'back');
  assert.equal(one('make this window full screen')?.how, 'full');
  assert.equal(one('put this window back to normal')?.how, 'back');
  assert.equal(one('play the way to the river on the right screen')?.to, 'right');
});
