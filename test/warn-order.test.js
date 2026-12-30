'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { parseOrder, sanitize, DEFAULT_WARN } = require('../core/warnorder');

test('warnorder: bigupdate returns default CPU/GPU heads-up message', () => {
  assert.deepEqual(parseOrder('bigupdate\n', { restart: () => {} }), { kind: 'warn', text: DEFAULT_WARN });
  assert.deepEqual(parseOrder('  BIGUPDATE  ', { restart: () => {} }), { kind: 'warn', text: DEFAULT_WARN });
});

test('warnorder: warn:<message> parses, sanitizes control chars, and bounds length to 220', () => {
  const r = parseOrder('warn: Big change coming.\r\n\tExpect high\x00 CPU and GPU usage.', { restart: () => {} });
  assert.equal(r.kind, 'warn');
  assert.equal(r.text, 'Big change coming. Expect high CPU and GPU usage.');

  const empty = parseOrder('warn:   \n  ', {});
  assert.deepEqual(empty, { kind: 'warn', text: DEFAULT_WARN });

  const long = parseOrder('warn: ' + 'A'.repeat(400), {});
  assert.equal(long.kind, 'warn');
  assert.equal(long.text.length, 220);
  assert.equal(sanitize('hello\u0007\nworld'), 'hello world');
});

test('warnorder: preserves known orders and refuses unknown words or prototype keys', () => {
  const orders = { restart: () => {}, stress: () => {} };
  assert.deepEqual(parseOrder('restart', orders), { kind: 'order', name: 'restart' });
  assert.deepEqual(parseOrder('  STRESS\r\n', orders), { kind: 'order', name: 'stress' });
  assert.deepEqual(parseOrder('toString', orders), { kind: 'unknown' });
  assert.deepEqual(parseOrder('constructor', orders), { kind: 'unknown' });
  assert.deepEqual(parseOrder('rm -rf /', orders), { kind: 'unknown' });
  assert.deepEqual(parseOrder('', orders), { kind: 'unknown' });
});

test('main.js announceWarn respects quiet hours and busy game state', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8');
  assert.match(src, /function announceWarn\(msg\)[\s\S]*if \(!busy\)[\s\S]*if \(mayStart\(\)\)/);
});
