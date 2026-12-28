'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { ask, find, remove, change, resolveTo } = require('../core/caledit');
const { Calendar, read, times } = require('../core/calendar');

// Fixed clock: Monday 28 December 2026 at 11:05
const NOW = new Date(2026, 11, 28, 11, 5);
const mkDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'caledit-'));

/** Removes every VEVENT block with the given UID so we can assert every other byte is unchanged. */
function withoutUid(raw, uid) {
  const lines = (raw.match(/[^\r\n]*(?:\r\n|\n|\r)?/g) || []).filter(Boolean);
  const out = [];
  let inEv = false, depth = 0, buf = [];
  for (const line of lines) {
    const t = line.replace(/\r?\n$/, '').trim();
    if (!inEv) {
      if (/^BEGIN:VEVENT$/i.test(t)) { inEv = true; depth = 0; buf = [line]; }
      else out.push(line);
      continue;
    }
    buf.push(line);
    if (/^BEGIN:/i.test(t)) depth++;
    else if (/^END:VEVENT$/i.test(t) && depth === 0) {
      const unfolded = buf.join('').replace(/\r?\n[ \t]/g, '');
      const hasUid = new RegExp(`^UID(?:;[^:]*)?:${uid.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\r?$`, 'im').test(unfolded);
      if (!hasUid) out.push(...buf);
      inEv = false;
      buf = [];
    } else if (/^END:/i.test(t) && depth > 0) depth--;
  }
  return out.join('');
}

const richIcs = (eol = '\r\n') => [
  'BEGIN:VCALENDAR',
  'VERSION:2.0',
  'PRODID:-//Test Calendar//EN',
  'X-WR-CALNAME:Personal',
  'BEGIN:VTIMEZONE',
  'TZID:Europe/London',
  'BEGIN:STANDARD',
  'DTSTART:19701025T020000',
  'TZOFFSETFROM:+0100',
  'TZOFFSETTO:+0000',
  'END:STANDARD',
  'END:VTIMEZONE',
  'BEGIN:VEVENT',
  'UID:keep-untouched@local',
  'DTSTAMP:20261201T090000Z',
  'DTSTART:20261230T090000',
  'DTEND:20261230T100000',
  'SUMMARY:Untouched folded summary that wraps across',
  ' a second line with leading space',
  'X-CUSTOM-PROP:preserve-me-123',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'UID:dentist-1@local',
  'DTSTAMP:20261201T090000Z',
  'LAST-MODIFIED:20261201T090000Z',
  'SEQUENCE:2',
  'DTSTART;TZID=Europe/London:20261229T100000',
  'DTEND;TZID=Europe/London:20261229T104500',
  'SUMMARY:Dentist',
  'DESCRIPTION:Long note that stays',
  ' folded across lines',
  'X-KEEP-ME:yes',
  'BEGIN:VALARM',
  'ACTION:DISPLAY',
  'SUMMARY:Alarm summary must stay untouched',
  'TRIGGER:-PT30M',
  'END:VALARM',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'UID:utc-call@local',
  'DTSTAMP:20261201T090000Z',
  'DTSTART:20261229T140000Z',
  'DTEND:20261229T153000Z',
  'SUMMARY:UTC Call',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'UID:holiday-1@local',
  'DTSTAMP:20261201T090000Z',
  'DTSTART;VALUE=DATE:20270104',
  'DTEND;VALUE=DATE:20270106',
  'SUMMARY:Winter break',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'UID:choir-series@local',
  'DTSTAMP:20261201T090000Z',
  'SEQUENCE:1',
  'DTSTART;TZID=Europe/London:20261229T181000',
  'DTEND;TZID=Europe/London:20261229T191000',
  'RRULE:FREQ=WEEKLY;BYDAY=TU,FR',
  'SUMMARY:Choir',
  'BEGIN:VALARM',
  'ACTION:DISPLAY',
  'TRIGGER:-PT15M',
  'END:VALARM',
  'END:VEVENT',
  'END:VCALENDAR',
  ''
].join(eol);

test('1. ask: parses remove, move, rename, and all-day/series requests', () => {
  const a = ask('delete the dentist for tomorrow', NOW);
  assert.equal(a.op, 'remove');
  assert.equal(a.name, 'dentist');
  assert.deepEqual(a.when.day, new Date(2026, 11, 29, 0, 0));
  assert.equal(a.when.time, null);
  assert.equal(a.to, null);
  assert.equal(a.all, false);

  const b = ask('cancel my dentist appointment', NOW);
  assert.equal(b.op, 'remove');
  assert.equal(b.name, 'dentist');
  assert.equal(b.when, null);
  assert.equal(b.all, false);

  const c = ask('remove choir on Friday from my calendar', NOW);
  assert.equal(c.op, 'remove');
  assert.equal(c.name, 'choir');
  assert.deepEqual(c.when.day, new Date(2027, 0, 1, 0, 0));
  assert.equal(c.all, false);

  const d = ask('move the dentist to 11', NOW);
  assert.equal(d.op, 'move');
  assert.equal(d.name, 'dentist');
  assert.equal(d.when, null);
  assert.equal(d.to.day, null);
  assert.equal(d.to.time.h, 11);
  assert.equal(d.to.time.m, 0);

  const e = ask('move the dentist from tomorrow to Friday at 3', NOW);
  assert.equal(e.op, 'move');
  assert.equal(e.name, 'dentist');
  assert.deepEqual(e.when.day, new Date(2026, 11, 29, 0, 0));
  assert.deepEqual(e.to.day, new Date(2027, 0, 1, 0, 0));
  assert.equal(e.to.time.h, 15);
  assert.equal(e.to.time.m, 0);

  const f = ask('change the dentist to half past ten', NOW);
  assert.equal(f.op, 'move');
  assert.equal(f.name, 'dentist');
  assert.equal(f.to.day, null);
  assert.equal(f.to.time.h, 10);
  assert.equal(f.to.time.m, 30);

  const g = ask('rename dentist to dentist check-up', NOW);
  assert.equal(g.op, 'rename');
  assert.equal(g.name, 'dentist');
  assert.equal(g.newName, 'Dentist check-up');
  assert.equal(g.when, null);
  assert.equal(g.to, null);

  const h = ask('delete everything in my calendar tomorrow', NOW);
  assert.equal(h.op, 'remove');
  assert.equal(h.name, null);
  assert.equal(h.all, true);
  assert.deepEqual(h.when.day, new Date(2026, 11, 29, 0, 0));

  const j = ask('delete every choir appointment', NOW);
  assert.equal(j.op, 'remove');
  assert.equal(j.name, 'choir');
  assert.equal(j.all, true);
});

test('2. ask: returns null for reminders, lists, emails, files, memories, screens, pronouns', () => {
  const rejects = [
    'delete the choir reminder',
    'cancel my 5 minute timer',
    'move the dentist reminder to 11',
    'delete milk from my to-do list',
    'remove bread from my shopping list',
    'delete that email',
    'delete the report file',
    'remove that memory',
    'move to the other screen',
    'move it to my list',
    'delete that',
    'cancel it',
    "don't delete the dentist",
    'put dentist in my calendar Friday at 10'
  ];
  for (const s of rejects) {
    assert.equal(ask(s, NOW), null, `Expected null for: ${s}`);
  }
});

test('3. find: fuzzy speech mistakes ("quire" for "choir"), past exclusion, explicit past day, same-name many', () => {
  const events = [
    { uid: 'past-1', title: 'Dentist', start: new Date(2026, 11, 27, 10, 0), end: new Date(2026, 11, 27, 11, 0), day: false, repeats: false },
    { uid: 'd-2', title: 'Dentist', start: new Date(2027, 0, 2, 14, 0), end: new Date(2027, 0, 2, 15, 0), day: false, repeats: false },
    { uid: 'd-1', title: 'Dentist', start: new Date(2026, 11, 29, 10, 0), end: new Date(2026, 11, 29, 10, 45), day: false, repeats: false },
    { uid: 'choir-1', title: 'Choir', start: new Date(2026, 11, 29, 18, 10), end: new Date(2026, 11, 29, 19, 10), day: false, repeats: true },
    { uid: 'choir-1', title: 'Choir', start: new Date(2027, 0, 1, 18, 10), end: new Date(2027, 0, 1, 19, 10), day: false, repeats: true }
  ];

  // Small speech mistake: "quire" matches "Choir", next coming one first.
  const gemHit = find(ask('cancel choirs', NOW), events, NOW);
  assert.ok(gemHit && gemHit.one);
  assert.equal(gemHit.one.uid, 'choir-1');
  assert.deepEqual(gemHit.one.start, new Date(2026, 11, 29, 18, 10));

  // Two events with the same name: returns { many } ordered next coming one first, never the past one.
  const two = find(ask('delete the dentist', NOW), events, NOW);
  assert.ok(two && two.many);
  assert.equal(two.many.length, 2);
  assert.equal(two.many[0].uid, 'd-1');
  assert.equal(two.many[1].uid, 'd-2');

  // Day narrows two same-name events to { one }.
  const one = find(ask('delete the dentist for tomorrow', NOW), events, NOW);
  assert.ok(one && one.one);
  assert.equal(one.one.uid, 'd-1');

  // Past event is only found when its day is explicitly said.
  const yest = find(ask('delete the dentist yesterday', NOW), events, NOW);
  assert.ok(yest && yest.one);
  assert.equal(yest.one.uid, 'past-1');
});

test('4. change (CRLF, TZID, VALARM, folded lines): move & rename keep duration, TZID, VALARM, other bytes equal', (t) => {
  const dir = mkDir(), bak = path.join(dir, 'bak'), file = path.join(dir, 'cal.ics');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const orig = richIcs('\r\n');
  fs.writeFileSync(file, orig, 'utf8');

  const before = read(orig);
  const dentist = before.find(e => e.uid === 'dentist-1@local');
  const newStart = new Date(+dentist.start + 36e5); // +1 hour

  const res = change(file, dentist, { start: newStart, title: 'Dentist check-up', now: NOW, backupDir: bak });
  assert.equal(res.ok, true);

  const afterRaw = fs.readFileSync(file, 'utf8');
  // Every byte outside dentist-1@local is identical (including CRLF, VTIMEZONE, folded other VEVENT, X-props).
  assert.equal(withoutUid(afterRaw, 'dentist-1@local'), withoutUid(orig, 'dentist-1@local'));
  // File stays pure CRLF.
  assert.equal(afterRaw.replace(/\r\n/g, '').includes('\n'), false);
  // TZID, duration (45 min), SEQUENCE (2->3), LAST-MODIFIED, DTSTAMP, folded DESCRIPTION, VALARM preserved.
  assert.match(afterRaw, /DTSTART;TZID=Europe\/London:20261229T110000\r\n/);
  assert.match(afterRaw, /DTEND;TZID=Europe\/London:20261229T114500\r\n/);
  assert.match(afterRaw, /SEQUENCE:3\r\n/);
  assert.match(afterRaw, /LAST-MODIFIED:20261228T\d{6}Z\r\n/);
  assert.match(afterRaw, /DTSTAMP:20261228T\d{6}Z\r\n/);
  assert.match(afterRaw, /SUMMARY:Dentist check-up\r\n/);
  assert.match(afterRaw, /DESCRIPTION:Long note that stays\r\n folded across lines\r\n/);
  assert.match(afterRaw, /X-KEEP-ME:yes\r\n/);
  assert.match(afterRaw, /BEGIN:VALARM\r\nACTION:DISPLAY\r\nSUMMARY:Alarm summary must stay untouched\r\nTRIGGER:-PT30M\r\nEND:VALARM\r\n/);

  const after = read(afterRaw);
  const edited = after.find(e => e.uid === 'dentist-1@local');
  assert.equal(edited.title, 'Dentist check-up');
  assert.equal(+edited.start, +newStart);
  assert.equal(+edited.end - +edited.start, 45 * 6e4);

  // Undo restores exact original bytes of this event.
  const u = res.undo({ now: NOW });
  assert.equal(u.ok, true);
  assert.equal(fs.readFileSync(file, 'utf8'), orig);
});

test('5. change (LF, UTC, all-day): keeps LF, UTC Z form, and multi-day VALUE=DATE length', (t) => {
  const dir = mkDir(), bak = path.join(dir, 'bak'), file = path.join(dir, 'cal.ics');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const orig = richIcs('\n');
  fs.writeFileSync(file, orig, 'utf8');

  // Move UTC event +2 hours (keeps 90-min length and Z suffix).
  const utcEv = read(orig).find(e => e.uid === 'utc-call@local');
  const r1 = change(file, utcEv, { start: new Date(+utcEv.start + 72e5), now: NOW, backupDir: bak });
  assert.equal(r1.ok, true);
  const midRaw = fs.readFileSync(file, 'utf8');
  assert.equal(midRaw.includes('\r\n'), false);
  assert.equal(withoutUid(midRaw, 'utc-call@local'), withoutUid(orig, 'utc-call@local'));
  assert.match(midRaw, /DTSTART:20261229T160000Z\n/);
  assert.match(midRaw, /DTEND:20261229T173000Z\n/);

  // Move 2-day all-day event from Jan 4 to Jan 10 (keeps 2-day length and VALUE=DATE).
  const holEv = read(midRaw).find(e => e.uid === 'holiday-1@local');
  const r2 = change(file, holEv, { start: new Date(2027, 0, 10, 0, 0), now: NOW, backupDir: bak });
  assert.equal(r2.ok, true);
  const endRaw = fs.readFileSync(file, 'utf8');
  assert.equal(withoutUid(endRaw, 'holiday-1@local'), withoutUid(midRaw, 'holiday-1@local'));
  assert.match(endRaw, /DTSTART;VALUE=DATE:20270110\n/);
  assert.match(endRaw, /DTEND;VALUE=DATE:20270112\n/);
});

test('6. repeating event: remove only:true adds TZID EXDATE; change only:true adds RECURRENCE-ID override; undo works', (t) => {
  const dir = mkDir(), bak = path.join(dir, 'bak'), file = path.join(dir, 'gym.ics');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const orig = richIcs('\r\n');
  fs.writeFileSync(file, orig, 'utf8');

  const master = read(orig).find(e => e.uid === 'choir-series@local');
  const occs = times(master, new Date(2026, 11, 28), new Date(2027, 0, 10));
  assert.ok(occs.length >= 3);
  const fri = occs[1]; // Friday 1 Jan 2027 18:10 Europe/London
  const target = { uid: master.uid, title: master.title, start: fri, end: new Date(+fri + 36e5), day: false, repeats: true };

  // Remove ONLY Friday occurrence -> EXDATE with same TZID form.
  const rDel = remove(file, target, { only: true, now: NOW, backupDir: bak });
  assert.equal(rDel.ok, true);
  const afterDel = fs.readFileSync(file, 'utf8');
  assert.equal(withoutUid(afterDel, 'choir-series@local'), withoutUid(orig, 'choir-series@local'));
  assert.match(afterDel, /EXDATE;TZID=Europe\/London:20270101T181000\r\n/);
  const occsAfterDel = times(read(afterDel).find(e => e.uid === 'choir-series@local'), new Date(2026, 11, 28), new Date(2027, 0, 10));
  assert.equal(occsAfterDel.some(d => +d === +fri), false);
  assert.equal(occsAfterDel.length, occs.length - 1);

  // Undo restores exact original file.
  assert.equal(rDel.undo({ now: NOW }).ok, true);
  assert.equal(fs.readFileSync(file, 'utf8'), orig);

  // Move ONLY Friday occurrence +1h -> RECURRENCE-ID override with same TZID form.
  const newFri = new Date(+fri + 36e5);
  const rMove = change(file, target, { start: newFri, only: true, now: NOW, backupDir: bak });
  assert.equal(rMove.ok, true);
  const afterMove = fs.readFileSync(file, 'utf8');
  assert.equal(withoutUid(afterMove, 'choir-series@local'), withoutUid(orig, 'choir-series@local'));
  assert.match(afterMove, /RECURRENCE-ID;TZID=Europe\/London:20270101T181000\r\n/);
  assert.match(afterMove, /DTSTART;TZID=Europe\/London:20270101T191000\r\n/);
  assert.match(afterMove, /DTEND;TZID=Europe\/London:20270101T201000\r\n/);

  const parsedMove = read(afterMove);
  const ov = parsedMove.find(e => e.uid === 'choir-series@local' && e.instead === +fri);
  assert.ok(ov);
  assert.equal(+ov.start, +newFri);
  // Master excludes the original Friday slot.
  const mAfter = parsedMove.find(e => e.uid === 'choir-series@local' && e.rule);
  assert.equal(times(mAfter, new Date(2026, 11, 28), new Date(2027, 0, 10)).some(d => +d === +fri), false);

  // Undo removes ONLY the override and restores exact bytes.
  assert.equal(rMove.undo({ now: NOW }).ok, true);
  assert.equal(fs.readFileSync(file, 'utf8'), orig);
});

test('7. repeating event: change & remove with only:false affect the whole series', (t) => {
  const dir = mkDir(), bak = path.join(dir, 'bak'), file = path.join(dir, 'gym.ics');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const orig = richIcs('\n');
  fs.writeFileSync(file, orig, 'utf8');

  const master = read(orig).find(e => e.uid === 'choir-series@local');
  const occs = times(master, new Date(2026, 11, 28), new Date(2027, 0, 10));
  const fri = occs[1];
  const target = { uid: master.uid, title: master.title, start: fri, end: new Date(+fri + 36e5), day: false, repeats: true };

  // Shift whole series by +50 min and rename it.
  const rAll = change(file, target, { start: new Date(+fri + 50 * 6e4), title: 'Weight training', only: false, now: NOW, backupDir: bak });
  assert.equal(rAll.ok, true);
  const afterAll = fs.readFileSync(file, 'utf8');
  assert.equal(withoutUid(afterAll, 'choir-series@local'), withoutUid(orig, 'choir-series@local'));
  assert.match(afterAll, /DTSTART;TZID=Europe\/London:20261229T190000\n/);
  assert.match(afterAll, /DTEND;TZID=Europe\/London:20261229T200000\n/);
  assert.match(afterAll, /SUMMARY:Weight training\n/);

  // Remove whole series with only:false.
  const rDel = remove(file, target, { only: false, now: NOW, backupDir: bak });
  assert.equal(rDel.ok, true);
  const afterDel = fs.readFileSync(file, 'utf8');
  assert.equal(read(afterDel).some(e => e.uid === 'choir-series@local'), false);
  assert.equal(afterDel, withoutUid(orig, 'choir-series@local'));

  // Undo restores the whole series.
  assert.equal(rDel.undo({ now: NOW }).ok, true);
  assert.equal(read(fs.readFileSync(file, 'utf8')).some(e => e.uid === 'choir-series@local'), true);
});

test('8. undo: keeps another event added meanwhile, and refuses if this event was changed by someone else', (t) => {
  const dir = mkDir(), bak = path.join(dir, 'bak'), file = path.join(dir, 'cal.ics');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const orig = richIcs('\n');
  fs.writeFileSync(file, orig, 'utf8');

  const dentist = read(orig).find(e => e.uid === 'dentist-1@local');
  const r1 = change(file, dentist, { title: 'Dentist check-up', now: NOW, backupDir: bak });
  assert.equal(r1.ok, true);

  // Thunderbird adds a brand-new unrelated event to the same file.
  const externalEvent = [
    'BEGIN:VEVENT',
    'UID:tb-added@local',
    'DTSTAMP:20261228T120000Z',
    'DTSTART:20270115T090000',
    'DTEND:20270115T100000',
    'SUMMARY:Added by Thunderbird',
    'END:VEVENT',
    ''
  ].join('\n');
  const withTb = fs.readFileSync(file, 'utf8').replace('END:VCALENDAR', externalEvent + 'END:VCALENDAR');
  fs.writeFileSync(file, withTb, 'utf8');

  // Undo puts back ONLY dentist-1@local and keeps Thunderbird's event.
  const u1 = r1.undo({ now: NOW });
  assert.equal(u1.ok, true);
  const afterU1 = read(fs.readFileSync(file, 'utf8'));
  assert.equal(afterU1.find(e => e.uid === 'dentist-1@local').title, 'Dentist');
  assert.equal(afterU1.find(e => e.uid === 'tb-added@local').title, 'Added by Thunderbird');

  // Now edit dentist again, then simulate Thunderbird modifying dentist-1@local meanwhile.
  const r2 = change(file, dentist, { title: 'Dentist check-up', now: NOW, backupDir: bak });
  assert.equal(r2.ok, true);
  const hijacked = fs.readFileSync(file, 'utf8').replace('SUMMARY:Dentist check-up', 'SUMMARY:Changed in Thunderbird');
  fs.writeFileSync(file, hijacked, 'utf8');

  // Undo MUST refuse and leave Thunderbird's edit intact.
  const u2 = r2.undo({ now: NOW });
  assert.equal(u2.ok, false);
  assert.match(u2.why, /changed by someone else/i);
  assert.equal(read(fs.readFileSync(file, 'utf8')).find(e => e.uid === 'dentist-1@local').title, 'Changed in Thunderbird');
});

test('9. concurrent file change: retries once and succeeds, stops after two changes', (t) => {
  const dir = mkDir(), bak = path.join(dir, 'bak'), file = path.join(dir, 'cal.ics');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(file, richIcs('\n'), 'utf8');

  const dentist = read(fs.readFileSync(file, 'utf8')).find(e => e.uid === 'dentist-1@local');

  // Changes once on attempt 0 -> retries on attempt 1 and succeeds.
  const r1 = change(file, dentist, {
    title: 'Dentist retry ok',
    now: NOW,
    backupDir: bak,
    _beforeWrite(attempt) {
      if (attempt === 0) {
        const cur = fs.readFileSync(file, 'utf8');
        fs.writeFileSync(file, cur.replace('X-CUSTOM-PROP:preserve-me-123', 'X-CUSTOM-PROP:changed-once'), 'utf8');
      }
    }
  });
  assert.equal(r1.ok, true);
  assert.match(fs.readFileSync(file, 'utf8'), /X-CUSTOM-PROP:changed-once/);
  assert.equal(read(fs.readFileSync(file, 'utf8')).find(e => e.uid === 'dentist-1@local').title, 'Dentist retry ok');

  // Changes on both attempts -> stops with { ok: false }.
  const r2 = change(file, dentist, {
    title: 'Should stop',
    now: NOW,
    backupDir: bak,
    _beforeWrite(attempt) {
      const cur = fs.readFileSync(file, 'utf8');
      fs.writeFileSync(file, cur.replace(/X-CUSTOM-PROP:[^\n]+/, `X-CUSTOM-PROP:clash-${attempt}`), 'utf8');
    }
  });
  assert.equal(r2.ok, false);
  assert.match(r2.why, /changed while editing/i);
});

test('10. Calendar.between() integration + resolveTo helper', (t) => {
  const dir = mkDir(), file = path.join(dir, 'cal.ics');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(file, richIcs('\r\n'), 'utf8');

  const cal = new Calendar([dir]);
  const list = cal.between(new Date(2026, 11, 28), new Date(2027, 0, 10));
  const req = ask('move the dentist to 11', NOW);
  const found = find(req, list, NOW);
  assert.ok(found && found.one);
  const next = resolveTo(found.one, req.to);
  assert.equal(next.start.getHours(), 11);
  assert.equal(next.start.getMinutes(), 0);
  assert.equal(+next.end - +next.start, 45 * 6e4);
});
