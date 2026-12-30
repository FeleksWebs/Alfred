'use strict';
process.env.TZ = 'Europe/London';
const test = require('node:test'), assert = require('node:assert/strict'), P = require('../core/peek');

const now = new Date(2026, 11, 30, 12, 0); // Wed 30 Dec 2026
const at = (y, m, d, h, min = 0) => +new Date(y, m, d, h, min);

test('multi-day calendar groups events by day and inserts free-day gap markers', () => {
  const list = [
    { at: at(2026, 11, 31, 9, 0), text: 'language lesson' },            // Thu 31 Dec (Tomorrow)
    { at: at(2027, 0, 1, 10, 0), text: 'morning walk' },                // Fri 1 Jan
    { at: at(2027, 0, 1, 17, 0), text: 'evening swim' },                // Fri 1 Jan (same day)
    { at: at(2027, 0, 4, 17, 30), text: 'call dentist' },               // Mon 4 Jan (Sat-Sun free)
    { at: at(2027, 0, 5, 17, 0), text: 'choir practice' }               // Tue 5 Jan
  ];
  const v = P.calendar('in the next 7 days', list, now, true);
  assert.equal(v.days, true);
  assert.equal(v.dayCols.length, 4);
  assert.deepEqual(v.dayCols.map(c => [c.day, c.shortDate, c.items.length]), [
    ['Tomorrow', 'Thu 31', 1],
    ['Friday', '1 Jan', 2],
    ['Monday', '4 Jan', 1],
    ['Tuesday', '5 Jan', 1]
  ]);
  assert.equal(v.dayCols[0].next, true);
  assert.equal(v.dayCols[0].gapBefore, null);
  assert.equal(v.dayCols[1].gapBefore, null);
  assert.deepEqual(v.dayCols[2].gapBefore, { count: 2, label: 'Sat \u2013 Sun free' });
  assert.equal(v.dayCols[3].gapBefore, null);
});

test('gap labels format 1 free day and 3+ free days cleanly', () => {
  const list = [
    { at: at(2027, 0, 4, 9, 0), text: 'library visit' },                // Mon 4 Jan
    { at: at(2027, 0, 6, 11, 0), text: 'bakery pickup' },               // Wed 6 Jan (1 free day: Tue)
    { at: at(2027, 0, 11, 14, 0), text: 'book club' }                   // Mon 11 Jan (4 free days)
  ];
  const v = P.calendar('next two weeks', list, now, true);
  assert.equal(v.dayCols.length, 3);
  assert.deepEqual(v.dayCols[1].gapBefore, { count: 1, label: 'Tue free' });
  assert.deepEqual(v.dayCols[2].gapBefore, { count: 4, label: '4 free days' });
  assert.equal(v.dayCols[2].day, '11 January');
  assert.equal(v.dayCols[2].shortDate, 'Mon');
});

test('multi-day calendar window sizing accounts for gaps and stacked events', () => {
  const list = [
    { at: at(2026, 11, 31, 9, 0), text: 'language lesson' },
    { at: at(2027, 0, 1, 10, 0), text: 'morning walk' },
    { at: at(2027, 0, 1, 17, 0), text: 'evening swim' },
    { at: at(2027, 0, 4, 17, 30), text: 'call dentist' }
  ];
  const v = P.calendar('this week', list, now, true);
  const combo = P.size('combo', v);
  const cards = P.size('cards', v);
  assert.equal(combo.width, 48 + 3 * 218 + 94);
  assert.equal(combo.height, 316 + 62);
  assert.equal(cards.width, 48 + 3 * 218 + 94);
  assert.equal(cards.height, 264 + 62);
});
