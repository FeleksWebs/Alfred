'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

function loadWindowsAsNonWin32() {
  const modPath = require.resolve('../win/windows');
  const prevCache = require.cache[modPath];
  const prevDesc = Object.getOwnPropertyDescriptor(process, 'platform');

  try {
    delete require.cache[modPath];
    if (process.platform === 'win32') {
      Object.defineProperty(process, 'platform', {
        value: 'linux',
        configurable: true,
        enumerable: true,
        writable: true,
      });
    }
    return require(modPath);
  } finally {
    if (prevDesc) {
      Object.defineProperty(process, 'platform', prevDesc);
    }
    if (prevCache) {
      require.cache[modPath] = prevCache;
    } else {
      delete require.cache[modPath];
    }
  }
}

test('win/windows.js returns empty answers on non-win32 without throwing', () => {
  const win = loadWindowsAsNonWin32();

  assert.deepStrictEqual(win.list(), []);
  assert.strictEqual(win.frame(12345), null);
  assert.strictEqual(win.move(12345, { x: 0, y: 0, width: 400, height: 300 }), false);
  assert.strictEqual(win.show(12345, 'max'), false);
  assert.strictEqual(win.show(12345, 'min'), false);
  assert.strictEqual(win.show(12345, 'back'), false);
  assert.strictEqual(win.show(12345, 'front'), false);
  assert.strictEqual(win.alive(12345), false);
  assert.strictEqual(win.error(), null);
});

test('win/sound.ps1 contains no forbidden commands or web references', () => {
  const scriptPath = path.join(__dirname, '..', 'win', 'sound.ps1');
  const text = fs.readFileSync(scriptPath, 'utf8');
  const lower = text.toLowerCase();

  const forbidden = [
    'remove-',
    'invoke-webrequest',
    'start-process',
    'set-itemproperty',
    'http',
  ];

  for (const word of forbidden) {
    assert.strictEqual(
      lower.includes(word),
      false,
      'sound.ps1 must not contain ' + word
    );
  }
});
