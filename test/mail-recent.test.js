'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { asks, pick } = require('../core/mail');

function fakeMail(items) {
  return {
    async latest({ max = 40, since = 0 } = {}) {
      return items
        .filter(m => m.at >= since)
        .sort((a, b) => b.at - a.at)
        .slice(0, max);
    }
  };
}

test('asks parses recent counts, day ranges, and anyAge cleanly', () => {
  assert.deepEqual(asks('show me recent emails', false), { op: 'list', who: null, days: null, anyAge: true });
  assert.deepEqual(asks('show me last 10 recent emails', false), { op: 'list', who: null, days: null, count: 10, anyAge: true });
  assert.deepEqual(asks('show me the last five emails', false), { op: 'list', who: null, days: null, count: 5, anyAge: true });
  assert.deepEqual(asks('show me 8 recent emails', false), { op: 'list', who: null, days: null, count: 8, anyAge: true });
  assert.deepEqual(asks('check my emails', false), { op: 'list', who: null, days: null });
  assert.deepEqual(asks('any emails today', false), { op: 'list', who: null, days: 1 });
  assert.deepEqual(asks('any emails from the last 3 days', false), { op: 'list', who: null, days: 3 });
  assert.deepEqual(asks('any emails from the last 2 weeks', false), { op: 'list', who: null, days: 14 });
  assert.equal(asks('read the latest email', false).op, 'read');
  assert.equal(asks('read email number 2', false).op, 'read');
});

test('pick returns newest emails across Sunday/Monday and older than 7 days', async () => {
  const monday = new Date('2027-01-04T09:00:00Z'); // Monday
  const sunday = new Date('2027-01-03T20:00:00Z'); // Sunday
  const items = [
    { from: 'Bakery', mail: 'hi@bakery.example', subject: 'Bread order', at: +new Date('2027-01-03T18:00:00Z') }, // Sunday
    { from: 'Library', mail: 'info@library.example', subject: 'Book due', at: +new Date('2026-12-20T12:00:00Z') }, // 15 days ago
    { from: 'Optician', mail: 'desk@optician.example', subject: 'Check-up', at: +new Date('2026-12-10T10:00:00Z') } // 25 days ago
  ];
  const m = fakeMail(items);

  // Recent emails on Monday ignores saved 7-day mailDays and picks Sunday + older emails
  const rMon = await pick(m, asks('show me last 10 recent emails', false), 7, monday);
  assert.equal(rMon.all.length, 3);
  assert.equal(rMon.all[0].from, 'Bakery');
  assert.equal(rMon.all[2].from, 'Optician');
  assert.equal(rMon.days, null);

  // Same on Sunday
  const rSun = await pick(m, asks('show me recent emails', false), 7, sunday);
  assert.equal(rSun.all.length, 3);

  // General "check my emails" with no saved mailDays is NOT restricted to 7 days
  const rDefault = await pick(m, asks('check my emails', false), undefined, monday);
  assert.equal(rDefault.all.length, 3);

  // General "check my emails" with saved mailDays falls back when window is empty
  const olderOnly = fakeMail(items.slice(1)); // only 15+ days old
  const rFallback = await pick(olderOnly, asks('check my emails', false), 7, monday);
  assert.equal(rFallback.all.length, 2);
  assert.equal(rFallback.fellBack, true);
  assert.equal(rFallback.newest.from, 'Library');

  // Explicit "today" stays strict to today, but still exposes newest fetched email for hint
  const rToday = await pick(m, asks('any emails today', false), 7, monday);
  assert.equal(rToday.all.length, 0);
  assert.equal(rToday.fellBack, false);
  assert.equal(rToday.newest.from, 'Bakery');
});
