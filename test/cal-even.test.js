'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), { Talk } = require('../core/talk'), CALW = require('../core/calwrite');
const NOW = () => new Date(2026, 11, 28, 12, 0);
const mk = () => { const saved = [], k = new Talk({ jobs: { view: () => [] }, reminders: { list: () => [], add: () => ({ id: 1 }) }, now: NOW }); k.saveEvent = e => { saved.push(e); return { say: 'Saved, {sir}.' }; }; k.saved = saved; return k; };

test('create an even/event for me asks for title and time, then saves to calendar', () => {
  for (const q of ['Create an even for me for every tuesday and friday', 'Create an event for me for every tuesday and friday']) {
    const k = mk();
    assert.equal(k.hear(q).say, 'What shall I put in the calendar, sir?', q);
    assert.equal(k.hear('Choir').say, 'At what time, sir? Or say: all day.', q);
    assert.match(k.hear('18:00').say, /Choir, Tuesday 29 December at 18:00, every Tuesday and Friday\. Shall I save it in the calendar\?/, q);
    assert.equal(k.hear('Yes').say, 'Saved, sir.', q);
    assert.equal(k.saved.length, 1, q);
    assert.equal(k.saved[0].title, 'Choir', q);
    assert.equal(k.saved[0].repeat, 'FREQ=WEEKLY;BYDAY=TU,FR', q);
  }
  const k = mk();
  assert.equal(k.hear('Add to my calendar Friday at 10').say, 'What shall I put in the calendar, sir?');
  assert.match(k.hear('Dentist').say, /^Dentist, Friday 1 January 2027 at 10:00\. Shall I save it in the calendar\?$/);
  const keep = CALW.ask('Add an even number to my calendar tomorrow at 5', NOW());
  assert.equal(keep.title, 'Even number');
});

test('near sentences with "even" must not trigger calendar event creation', () => {
  for (const q of ['Create an even number for Tuesday', 'Make an even split for Friday', 'Create an even bigger list on Tuesday', 'Make it even for me tomorrow', 'Create an even for me', 'Create an even']) {
    assert.equal(CALW.ask(q, NOW()), null, q);
    assert.doesNotMatch(mk().hear(q).say || '', /calendar/, q);
  }
});
