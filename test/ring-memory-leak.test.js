'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');

test('ui/draw.js Batch avoids per-frame Path2D allocations and draws all buckets via beginPath/arc/fill', () => {
  const src = fs.readFileSync(path.join(root, 'ui', 'draw.js'), 'utf8');
  assert.equal(/\bnew\s+Path2D\b/.test(src), false, 'draw.js must not allocate Path2D objects per frame');
  assert.match(src, /function glowSprite/);

  // Execute Batch in a sandbox with a mock 2D context to verify exact drawing behavior
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(src + '\nthis._Batch = Batch; this._COL = COL;', ctx);

  let begins = 0, arcs = 0, fills = 0;
  const g = {
    globalAlpha: 1,
    fillStyle: '',
    beginPath() { begins++; },
    moveTo() {},
    arc() { arcs++; },
    fill() { fills++; }
  };
  const b = new ctx._Batch(g);
  b.add(10, 20, 2, 0.8, ctx._COL.white, 0);
  b.add(30, 40, 2, 0.8, ctx._COL.white, 0);
  b.add(50, 60, 3, 0.5, ctx._COL.blue, 1);
  b.draw(1);

  assert.equal(begins, 4, 'two buckets -> two shadow passes + two color passes');
  assert.equal(fills, 4);
  assert.equal(arcs, 6, '3 dots * 2 passes (shadow + fill)');
  assert.equal(g.globalAlpha, 1);
});

test('ui/ring.js caches radial gradients and prunes stale flash entries', () => {
  const ringJs = fs.readFileSync(path.join(root, 'ui', 'ring.js'), 'utf8');
  assert.match(ringJs, /shadeCache/);
  assert.match(ringJs, /pressCache/);
  assert.match(ringJs, /flash\.delete\(k\)/);
});

test('main.js releases GPU split and Whisper unload when auto voice steps down to normal voice', () => {
  const mainJs = fs.readFileSync(path.join(root, 'main.js'), 'utf8');
  assert.match(mainJs, /const humanActive = \(\) => humanOn\(\) && voiceMaxFit !== 'none'/);
  assert.match(mainJs, /function shareCard\(\) \{ const on = humanActive\(\)/);
  assert.match(mainJs, /onStepDown: next => \{ voiceMaxFit = next;[\s\S]*?shareCard\(\); \}/);
  assert.match(mainJs, /if \(humanActive\(\)\) ear\.free\(\)/);
});
