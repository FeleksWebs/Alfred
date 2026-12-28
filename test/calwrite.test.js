'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { ask, pick, write, undo, describe } = require('../core/calwrite');
const { read, times } = require('../core/calendar');

// Fixed clock: Monday 28 December 2026 at 11:05
const NOW = new Date(2026, 11, 28, 11, 5);
const mkDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'calwrite-'));

const sampleIcs = (eol = '\r\n') => [
  'BEGIN:VCALENDAR',
  'VERSION:2.0',
  'PRODID:-//Test//EN',
  'BEGIN:VEVENT',
  'UID:existing-1@local',
  'DTSTAMP:20261201T090000Z',
  'DTSTART:20261229T090000',
  'DTEND:20261229T100000',
  'SUMMARY:Morning standup',
  'BEGIN:VALARM',
  'ACTION:DISPLAY',
  'TRIGGER:-PT15M',
  'END:VALARM',
  'END:VEVENT',
  'END:VCALENDAR',
  ''
].join(eol);

test('1. ask: basic put in calendar with day and hour', () => {
  const ev = ask('Put dentist in my calendar Friday at 10', NOW);
  assert.ok(ev);
  assert.equal(ev.title, 'Dentist');
  assert.equal(ev.day, false);
  assert.equal(ev.repeat, null);
  assert.equal(ev.need, null);
  assert.deepEqual(ev.start, new Date(2027, 0, 1, 10, 0));
  assert.deepEqual(ev.end, new Date(2027, 0, 1, 11, 0));
});

test('2. ask: add appointment with calendar at end', () => {
  const ev = ask('Add an appointment with the dentist on Friday at 10 to my calendar', NOW);
  assert.ok(ev);
  assert.equal(ev.title, 'Appointment with the dentist');
  assert.equal(ev.need, null);
  assert.deepEqual(ev.start, new Date(2027, 0, 1, 10, 0));
  assert.deepEqual(ev.end, new Date(2027, 0, 1, 11, 0));
});

test('3. ask: schedule with time range and polite lead-in', () => {
  const ev = ask('Can you schedule lunch with Tom next Tuesday from 12 to 1 pm', NOW);
  assert.ok(ev);
  assert.equal(ev.title, 'Lunch with Tom');
  assert.equal(ev.day, false);
  assert.equal(ev.repeat, null);
  assert.equal(ev.need, null);
  assert.deepEqual(ev.start, new Date(2026, 11, 29, 12, 0));
  assert.deepEqual(ev.end, new Date(2026, 11, 29, 13, 0));
});

test('4. ask: yearly whole-day birthday', () => {
  const ev = ask("Add mum's birthday on 3 May to the calendar every year", NOW);
  assert.ok(ev);
  assert.equal(ev.title, "Mum's birthday");
  assert.equal(ev.day, true);
  assert.equal(ev.repeat, 'FREQ=YEARLY');
  assert.equal(ev.need, null);
  assert.deepEqual(ev.start, new Date(2027, 4, 3, 0, 0));
  assert.deepEqual(ev.end, new Date(2027, 4, 4, 0, 0));
});

test('5. ask: repeating weekly on multiple days with 24h time', () => {
  const ev = ask('Put the choir in my calendar every Tuesday and Friday at 18:10', NOW);
  assert.ok(ev);
  assert.equal(ev.title, 'Choir');
  assert.equal(ev.day, false);
  assert.equal(ev.repeat, 'FREQ=WEEKLY;BYDAY=TU,FR');
  assert.equal(ev.need, null);
  assert.deepEqual(ev.start, new Date(2026, 11, 29, 18, 10));
  assert.deepEqual(ev.end, new Date(2026, 11, 29, 19, 10));
});

test('6. ask: speech-to-text variants (fillers, 5:00 PM, 17.30, duration, ranges)', () => {
  const a = ask('Um Alfred could you please put dentist in my calendar Friday at 5:00 PM please', NOW);
  assert.equal(a.title, 'Dentist');
  assert.deepEqual(a.start, new Date(2027, 0, 1, 17, 0));
  assert.deepEqual(a.end, new Date(2027, 0, 1, 18, 0));

  const b = ask('Put piano lesson in my calendar Friday at 17.30 for 2 hours', NOW);
  assert.equal(b.title, 'Piano lesson');
  assert.deepEqual(b.start, new Date(2027, 0, 1, 17, 30));
  assert.deepEqual(b.end, new Date(2027, 0, 1, 19, 30));

  const c = ask('Schedule team workshop tomorrow from 2 to 4 pm', NOW);
  assert.equal(c.title, 'Team workshop');
  assert.deepEqual(c.start, new Date(2026, 11, 29, 14, 0));
  assert.deepEqual(c.end, new Date(2026, 11, 29, 16, 0));
});

test('7. ask: missing day, time, or title sets need and never guesses missing day', () => {
  const noDay = ask('Add dentist to my calendar at 10', NOW);
  assert.equal(noDay.title, 'Dentist');
  assert.equal(noDay.need, 'day');
  assert.equal(noDay.start, null);
  assert.equal(noDay.end, null);

  const noTime = ask('Put dentist in my calendar Friday', NOW);
  assert.equal(noTime.title, 'Dentist');
  assert.equal(noTime.need, 'time');
  assert.equal(noTime.day, false);
  assert.deepEqual(noTime.start, new Date(2027, 0, 1, 0, 0));
  assert.equal(noTime.end, null);

  const noTitle = ask('Put in my calendar Friday at 10', NOW);
  assert.equal(noTitle.title, '');
  assert.equal(noTitle.need, 'title');

  const badDate = ask('Add dentist on 31 February at 10 to my calendar', NOW);
  assert.equal(badDate.need, 'day');
  assert.equal(badDate.start, null);
});

test('8. ask: returns null when not about adding to the calendar', () => {
  const rejects = [
    'What is in my calendar on Friday',
    'Remind me to call the dentist Friday at 10',
    'Set a reminder for choir on Tuesday at 18:10',
    'Add milk to my list',
    'Put eggs on my shopping list',
    'Delete dentist from my calendar',
    'Cancel my Friday appointment',
    'Show my schedule for tomorrow',
    'Move dentist on my calendar to Monday',
    'Can you check what is on my calendar Friday'
  ];
  for (const line of rejects) {
    assert.equal(ask(line, NOW), null, `Expected null for: ${line}`);
  }
});

test('8b. ask: calendar reminder phrasing and "next hour" relative times', () => {
  const ev = ask('Alfred, could you create a calendar reminder next hour to water the plants?', NOW);
  assert.ok(ev);
  assert.equal(ev.title, 'Water the plants');
  assert.equal(ev.need, null);
  assert.equal(ev.day, false);
  assert.deepEqual(ev.start, new Date(2026, 11, 28, 12, 5));
  assert.deepEqual(ev.end, new Date(2026, 11, 28, 13, 5));

  const ev2 = ask('Add a reminder to my calendar tomorrow at 10 to call Tom', NOW);
  assert.ok(ev2);
  assert.equal(ev2.title, 'Call Tom');
  assert.equal(ev2.need, null);
  assert.deepEqual(ev2.start, new Date(2026, 11, 29, 10, 0));

  const ev3 = ask('Put dentist in my calendar in the next 30 minutes', NOW);
  assert.ok(ev3);
  assert.equal(ev3.title, 'Dentist');
  assert.equal(ev3.need, null);
  assert.deepEqual(ev3.start, new Date(2026, 11, 28, 11, 35));

  const { plainAsk } = require('../core/asked');
  assert.equal(plainAsk('Can you create a reminder next hour to water the plants?'), 'Remind me next hour to water the plants?');
});

test('9. pick: chooses matching .ics file by basename with fallbacks', () => {
  const all = [
    'C:\\Cal\\work.ics',
    'C:\\Cal\\calendar.ics',
    'C:\\Cal\\gym.ics',
    'C:\\Cal\\appointments.ics',
    'C:\\Cal\\restaurant.ics',
    'C:\\Cal\\family.ics'
  ];
  assert.equal(pick(all, 'Gym'), 'C:\\Cal\\gym.ics');
  assert.equal(pick(all, 'Appointment with the dentist'), 'C:\\Cal\\appointments.ics');
  assert.equal(pick(all, 'Doctor checkup'), 'C:\\Cal\\appointments.ics');
  assert.equal(pick(all, 'Optician'), 'C:\\Cal\\appointments.ics');
  assert.equal(pick(all, 'Hairdresser'), 'C:\\Cal\\appointments.ics');
  assert.equal(pick(all, 'Dinner with Sam'), 'C:\\Cal\\restaurant.ics');
  assert.equal(pick(all, 'Italian restaurant'), 'C:\\Cal\\restaurant.ics');
  assert.equal(pick(all, "Mum's birthday"), 'C:\\Cal\\family.ics');
  assert.equal(pick(all, 'Call dad'), 'C:\\Cal\\family.ics');
  assert.equal(pick(all, 'Tax return'), 'C:\\Cal\\calendar.ics');
  assert.equal(pick(['C:\\Cal\\work.ics', 'C:\\Cal\\other.ics'], 'Choir'), 'C:\\Cal\\work.ics');
  assert.equal(pick([], 'Choir'), null);
});

test('10. write: inserts timed VEVENT, backs up, keeps CRLF and reads back via calendar.read', (t) => {
  const dir = mkDir(), bak = path.join(dir, 'bak'), file = path.join(dir, 'calendar.ics');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const orig = sampleIcs('\r\n');
  fs.writeFileSync(file, orig, 'utf8');

  const ev = ask('Put dentist in my calendar Friday at 10', NOW);
  const res = write(file, ev, { now: NOW, backupDir: bak });

  assert.ok(res.uid);
  assert.ok(fs.existsSync(res.backup));
  assert.equal(fs.readFileSync(res.backup, 'utf8'), orig);

  const afterRaw = fs.readFileSync(file, 'utf8');
  assert.ok(afterRaw.includes('\r\n'));
  assert.equal(afterRaw.replace(/\r\n/g, '').includes('\n'), false);
  assert.match(afterRaw, /DTSTAMP:20261228T\d{6}Z\r\n/);
  assert.match(afterRaw, /DTSTART:20270101T100000\r\n/);
  assert.match(afterRaw, /DTEND:20270101T110000\r\n/);

  const parsed = read(afterRaw);
  assert.equal(parsed.length, 2);
  const added = parsed.find(e => e.uid === res.uid);
  assert.equal(added.title, 'Dentist');
  assert.deepEqual(added.start, new Date(2027, 0, 1, 10, 0));
  assert.deepEqual(added.end, new Date(2027, 0, 1, 11, 0));
});

test('11. write: keeps LF, whole-day VALUE=DATE, RRULE, and inserts before LAST END:VCALENDAR', (t) => {
  const dir = mkDir(), bak = path.join(dir, 'bak'), file = path.join(dir, 'family.ics');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(file, sampleIcs('\n'), 'utf8');

  const ev = ask("Add mum's birthday on 3 May to the calendar every year", NOW);
  const res = write(file, ev, { now: NOW, backupDir: bak });

  const afterRaw = fs.readFileSync(file, 'utf8');
  assert.equal(afterRaw.includes('\r\n'), false);
  assert.match(afterRaw, /DTSTART;VALUE=DATE:20270503\n/);
  assert.match(afterRaw, /DTEND;VALUE=DATE:20270504\n/);
  assert.match(afterRaw, /RRULE:FREQ=YEARLY\n/);

  const parsed = read(afterRaw);
  const added = parsed.find(e => e.uid === res.uid);
  assert.equal(added.day, true);
  assert.deepEqual(added.rule, { FREQ: 'YEARLY' });
  const hits = times(added, new Date(2027, 0, 1), new Date(2029, 0, 1));
  assert.equal(hits.length, 2);
  assert.equal(hits[0].getFullYear(), 2027);
  assert.equal(hits[1].getFullYear(), 2028);
});

test('12. write: escapes special characters and folds lines to at most 75 UTF-8 bytes', (t) => {
  const dir = mkDir(), bak = path.join(dir, 'bak'), file = path.join(dir, 'calendar.ics');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(file, sampleIcs('\r\n'), 'utf8');

  const title = 'Meeting with Paweł, Zofia; discuss Q1 budget, travel & Żółć plan for Kraków office \\ room 4';
  const res = write(file, {
    title,
    start: new Date(2027, 0, 4, 14, 0),
    end: new Date(2027, 0, 4, 15, 0),
    day: false,
    repeat: null
  }, { now: NOW, backupDir: bak });

  const afterRaw = fs.readFileSync(file, 'utf8');
  for (const line of afterRaw.split('\r\n')) {
    assert.ok(Buffer.byteLength(line, 'utf8') <= 75, `Line exceeds 75 bytes: ${line}`);
  }
  const added = read(afterRaw).find(e => e.uid === res.uid);
  assert.equal(added.title, title);
});

test('13. write and undo: refuse files without BEGIN:VCALENDAR without touching them', (t) => {
  const dir = mkDir(), bak = path.join(dir, 'bak'), file = path.join(dir, 'notes.txt');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(file, 'Not a calendar file\n', 'utf8');

  const ev = ask('Put dentist in my calendar Friday at 10', NOW);
  assert.throws(() => write(file, ev, { now: NOW, backupDir: bak }), /BEGIN:VCALENDAR/);
  assert.throws(() => undo(file, 'any-uid', { now: NOW, backupDir: bak }), /BEGIN:VCALENDAR/);
  assert.equal(fs.readFileSync(file, 'utf8'), 'Not a calendar file\n');
  assert.equal(fs.existsSync(bak), false);
});

test('14. write: rolls back to backup and throws when verification fails', (t) => {
  const dir = mkDir(), bak = path.join(dir, 'bak'), file = path.join(dir, 'broken.ics');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  // Unclosed VALARM makes calendar.read skip the inserted VEVENT, triggering rollback.
  const broken = [
    'BEGIN:VCALENDAR',
    'BEGIN:VEVENT',
    'UID:old-1',
    'SUMMARY:Old',
    'DTSTART:20261229T090000',
    'BEGIN:VALARM',
    'END:VCALENDAR',
    ''
  ].join('\n');
  fs.writeFileSync(file, broken, 'utf8');

  const ev = ask('Put dentist in my calendar Friday at 10', NOW);
  assert.throws(() => write(file, ev, { now: NOW, backupDir: bak }), /Verification failed/);
  assert.equal(fs.readFileSync(file, 'utf8'), broken);
});

test('15. undo: removes only the target UID and keeps existing events intact', (t) => {
  const dir = mkDir(), bak = path.join(dir, 'bak'), file = path.join(dir, 'calendar.ics');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(file, sampleIcs('\r\n'), 'utf8');

  const ev = ask('Put the choir in my calendar every Tuesday and Friday at 18:10', NOW);
  const w = write(file, ev, { now: NOW, backupDir: bak });
  assert.equal(read(fs.readFileSync(file, 'utf8')).length, 2);

  const u = undo(file, w.uid, { now: NOW, backupDir: bak });
  assert.equal(u.uid, w.uid);
  assert.ok(fs.existsSync(u.backup));

  const after = read(fs.readFileSync(file, 'utf8'));
  assert.equal(after.length, 1);
  assert.equal(after[0].uid, 'existing-1@local');
  assert.equal(after[0].title, 'Morning standup');

  assert.throws(() => undo(file, 'missing-uid', { now: NOW, backupDir: bak }), /not found/i);
});

test('16. describe: formats timed, custom-duration, whole-day and repeating events', () => {
  const dentist = ask('Put dentist in my calendar Friday at 10', NOW);
  assert.equal(describe(dentist, new Date(2027, 0, 1, 8, 0)), 'Dentist, Friday 1 January at 10:00');
  assert.equal(describe(dentist, NOW), 'Dentist, Friday 1 January 2027 at 10:00');

  const bday = ask("Add mum's birthday on 3 May to the calendar every year", NOW);
  assert.equal(describe(bday, NOW), "Mum's birthday, Monday 3 May 2027, all day, every year");

  const choir = ask('Put the choir in my calendar every Tuesday and Friday at 18:10', NOW);
  assert.equal(describe(choir, NOW), 'Choir, Tuesday 29 December at 18:10, every Tuesday and Friday');

  const workshop = ask('Schedule team workshop tomorrow from 2 to 4 pm', NOW);
  assert.equal(describe(workshop, NOW), 'Team workshop, Tuesday 29 December from 14:00 to 16:00');
});
