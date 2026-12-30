'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { CASES } = require('../core/practice');

test('CASES has at least 140 entries', () => {
  assert.ok(Array.isArray(CASES), 'CASES must be an array');
  assert.ok(CASES.length >= 140, `expected at least 140 cases, got ${CASES.length}`);
});

test('every case has a unique sentence of 2 to 25 words', () => {
  const seen = new Set();

  for (const item of CASES) {
    assert.strictEqual(typeof item.say, 'string', 'say must be a string');
    const trimmed = item.say.trim();
    const words = trimmed.split(/\s+/).filter(Boolean);
    assert.ok(
      words.length >= 2 && words.length <= 25,
      `expected 2 to 25 words, got ${words.length}: ${item.say}`
    );

    const key = trimmed.toLowerCase();
    assert.ok(!seen.has(key), `duplicate sentence: ${item.say}`);
    seen.add(key);
  }
});

test('every ok predicate is a function that does not throw on sample replies', () => {
  for (const item of CASES) {
    assert.strictEqual(typeof item.ok, 'function', `ok must be a function for: ${item.say}`);
    assert.doesNotThrow(
      () => item.ok({ say: '', unknown: true }),
      `ok threw on unknown reply for: ${item.say}`
    );
    assert.doesNotThrow(
      () => item.ok({ say: 'x' }),
      `ok threw on short reply for: ${item.say}`
    );
  }
});
