'use strict';
process.env.TZ = 'Europe/London';
const test = require('node:test'), assert = require('node:assert/strict'), P = require('../core/peek');

const now = new Date(2026, 11, 30, 12, 0);
const at = (d, h, m = 0) => +new Date(2026, 11, d, h, m);

test('mail split preview supplies day, dayKey, and time per email', () => {
  const v = P.mails('newest emails', [
    { from: 'North Bakery', subject: 'Bread ready', at: at(30, 8, 5) },
    { from: 'City Library', subject: 'Book due soon', at: at(29, 21, 15) }
  ], () => 'today at 08:05', now);
  assert.equal(v.kind, 'mail');
  assert.deepEqual(v.items.map(i => [i.big, i.day, i.time]), [
    ['North Bakery', 'Today', '8:05'],
    ['City Library', 'Yesterday', '21:15']
  ]);
  assert.ok(v.items[0].dayKey > v.items[1].dayKey);
});

test('mail split preview uses roomy split window size for cards and combo looks', () => {
  const v = { kind: 'mail', items: [1, 2, 3] };
  assert.deepEqual(P.size('cards', v), { width: 880, height: 420 });
  assert.deepEqual(P.size('combo', v), { width: 880, height: 420 });
  assert.deepEqual(P.size('one', v), { width: 560, height: 268 });
  assert.deepEqual(P.size('line', v), { width: 900, height: 340 });
});
