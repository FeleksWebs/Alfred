'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), { ask, pick, question, preview } = require('../core/share'), { Talk } = require('../core/talk');
const LOG = [['Move the calendar to the left?', 1], ['I can put it on the left, sir.', 0], ['Any important emails?', 1], ['Bill: calendar invoice', 0, 'mail'], ['What about calendars on my phone, call 07123 ' + '456789', 1], ['That comes later, sir.', 0], ['(something private, not kept)', 1], ['I never keep that, sir.', 0], ['How tall is Big Ben?', 1], ['96 metres, sir.', 0], ['Tell the online team what we said about the calendar', 1]];
test('ways to ask for it', () => {
  for (const [q, who, about] of [['Tell the online team what we said about the calendar', null, 'calendar'], ['Can you send this chat to Gemini?', 'gemini', null], ['Share our conversation about the new pop-up with the AI team', null, 'new pop-up'], ['Let the AI team know what we talked about', null, null], ['Show Claude our last chat', 'claude', null], ['Pass this conversation on to the online AI team, please', null, null], ['Send everything we discussed about the choir to ChatGPT', 'chatgpt', 'choir']]) assert.deepEqual(ask(q), { who, about }, q);
  for (const q of ["Don't send this chat to Gemini", 'Ask Gemini how tall Big Ben is', 'Open the chat', 'What did we say about the calendar?', 'Send a message to my team', 'Tell the AI team to add a clock', 'Did you send this chat to Gemini?', 'Never share our conversation with the AI team', 'What happens if I send this chat to Gemini?']) assert.equal(ask(q), null, q);
});
test('only the right lines, without emails, secrets and numbers', () => {
  let r = pick(LOG, 'calendar'); assert.equal(r.n, 2); assert.match(r.text, /^Me: Move the calendar/); assert.match(r.text, /\[phone number\]/); assert.doesNotMatch(r.text, /invoice|emails|456789|Big Ben|private, not/);
  r = pick(LOG); assert.equal(r.n, 3); assert.match(r.text, /Big Ben/); assert.equal(pick(LOG, 'holiday').n, 0); assert.equal(pick([], null).n, 0); assert.equal(pick(LOG, 'the').n, 0);
  assert.match(preview(r), /Shall I\?$/); assert.ok(question(r.text).endsWith(r.text));
  assert.deepEqual(pick([['My doctor called', 1], ['Noted, sir.', 0], ['x', 1]]).topics, ['health']);
  const old = [...LOG, ['I would send this, sir:\nMe: calendar', 0], ['No', 1], ['As you wish, sir.', 0], ['Send this chat to Gemini', 1]]; assert.doesNotMatch(pick(old, 'calendar').text, /I would send/);
});
test('a long chat stays short, and a number is never cut in half', () => { const l = []; for (let i = 0; i < 40; i++) l.push(['choir ' + 'a'.repeat(290) + ' 07123 ' + '456789', 1], ['b'.repeat(900), 0]); const r = pick([...l, ['x', 1]], 'choir'); assert.ok(r.text.length < 1500 && r.n >= 1); assert.doesNotMatch(r.text, /0712/); });
test('Alfred hands it on, and other requests stay as they were', () => {
  const k = new Talk({ jobs: { view: () => [] }, wishes: { add: x => ({ item: { id: 1, text: x } }), open: [] }, todo: { open: [], find: () => [] } }); k.team = true; k.shares = true;
  assert.deepEqual(k.hear('Alfred, can you tell the online team what we said about the calendar?'), { say: '', act: 'share', who: null, about: 'calendar' });
  assert.equal(k.hear('Send our chat about the choir to the AI team').act, 'share'); assert.equal(k.hear('Ask Gemini how tall Big Ben is').act, 'team');
  k.team = false; assert.notEqual(k.hear('Send this chat to Gemini').act, 'share');
});
