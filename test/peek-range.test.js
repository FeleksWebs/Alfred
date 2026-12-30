'use strict';
process.env.TZ = 'Europe/London';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const P = require('../core/peek'), CALE = require('../core/caledit'), { Calendar } = require('../core/calendar');

const now = new Date(2026, 11, 30, 10, 0); // Wed 30 Dec 2026 10:00
const at = (y, m, d, h, min = 0) => +new Date(y, m, d, h, min);

test('calendar peek infers and preserves Today / 7d / 30d ranges and empty state', () => {
  const todayEmpty = P.calendar('Today', [], now, false, { range: 'today' });
  assert.equal(todayEmpty.kind, 'cal');
  assert.equal(todayEmpty.range, 'today');
  assert.equal(todayEmpty.sub, 'Nothing scheduled');
  assert.deepEqual(todayEmpty.items, []);
  assert.equal(todayEmpty.days, false);

  const week = P.calendar('In the next 7 days', [
    { at: at(2026, 11, 31, 9, 0), text: 'dentist visit' },
    { at: at(2027, 0, 3, 15, 0), text: 'park walk' }
  ], now, true);
  assert.equal(week.range, '7d');
  assert.equal(week.days, true);
  assert.equal(week.dayCols.length, 2);
  assert.deepEqual(week.dayCols[1].gapBefore, { count: 2, label: 'Fri \u2013 Sat free' });

  const month = P.calendar('In the next 30 days', [
    { at: at(2026, 11, 31, 9, 0), text: 'dentist visit' },
    { at: at(2027, 0, 18, 11, 0), text: 'car inspection' }
  ], now, true, { range: '30d' });
  assert.equal(month.range, '30d');
  assert.equal(month.days, true);
  assert.equal(month.dayCols.length, 2);
  assert.equal(month.dayCols[1].gapBefore.count, 17);
});

test('calendar peek exposes only boolean canRemove flag and never leaks .ics file paths', () => {
  const list = [
    { at: at(2026, 11, 31, 9, 0), text: 'library return', _ev: { uid: 'u-1', file: 'C:\\secret\\cal.ics', title: 'library return' } },
    { at: at(2026, 11, 31, 14, 0), text: 'plain reminder' }
  ];
  const v = P.calendar('Today', list, now, false, { range: 'today' });
  assert.equal(v.items[0].canRemove, true);
  assert.equal(v.items[1].canRemove, undefined);
  assert.equal(JSON.stringify(v).includes('cal.ics'), false);
  assert.equal(JSON.stringify(v).includes('secret'), false);
});

test('calendar safe remove creates backup and supports full undo on temp .ics file', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'alfred-peek-rm-'));
  const bk = path.join(dir, 'backups');
  const ics = path.join(dir, 'test.ics');
  fs.writeFileSync(ics, [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'BEGIN:VEVENT',
    'UID:evt-safe-1',
    'DTSTART:20261231T090000',
    'DTEND:20261231T100000',
    'SUMMARY:Morning walk',
    'END:VEVENT',
    'BEGIN:VEVENT',
    'UID:evt-safe-2',
    'DTSTART:20270102T140000',
    'DTEND:20270102T150000',
    'SUMMARY:Book club',
    'END:VEVENT',
    'END:VCALENDAR',
    ''
  ].join('\r\n'));

  try {
    const cal = new Calendar([dir]);
    const before = cal.between(new Date(2026, 11, 30), new Date(2027, 0, 10));
    assert.equal(before.length, 2);
    const target = before.find(e => e.uid === 'evt-safe-1');
    assert.ok(target);

    const res = CALE.remove(target.file, target, { only: true, backupDir: bk });
    assert.equal(res.ok, true);
    assert.ok(fs.readdirSync(bk).length >= 1, 'backup must be written before deletion');

    cal.seen.clear();
    const after = cal.between(new Date(2026, 11, 30), new Date(2027, 0, 10));
    assert.equal(after.length, 1);
    assert.equal(after[0].uid, 'evt-safe-2');

    res.undo();
    cal.seen.clear();
    const restored = cal.between(new Date(2026, 11, 30), new Date(2027, 0, 10));
    assert.equal(restored.length, 2);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('ui/peek.js requires explicit confirmation bar before sending remove IPC', () => {
  const js = fs.readFileSync(path.join(__dirname, '..', 'ui', 'peek.js'), 'utf8');
  const html = fs.readFileSync(path.join(__dirname, '..', 'ui', 'peek.html'), 'utf8');
  assert.ok(html.includes('data-r="today"') && html.includes('data-r="7d"') && html.includes('data-r="30d"'));
  assert.ok(html.includes('id="cf"') && html.includes('id="cfy"') && html.includes('id="cfn"'));
  assert.match(js, /b\.onclick = e => \{ e\.stopPropagation\(\); askRemove\(i\); \};/);
  assert.match(js, /\$\('cfy'\)\.onclick = \(\) => \{[^}]*op: 'remove'/);
});
