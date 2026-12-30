'use strict';
// Sentences he missed in his own practice. Invented examples only.
const test = require('node:test'), assert = require('node:assert/strict'), { ask } = require('../core/everyday'), STAGE = require('../core/stage'), NOW = new Date(2026, 9, 7, 15, 30);
test('the year and the month, with "today" at the end', () => {
  for (const t of ['what year is it today', 'Which year are we in today?', 'what year is it']) assert.equal(ask(t, NOW)?.say, 'It is 2026, {sir}.', t);
  assert.equal(ask('what month is it today', NOW)?.say, 'It is October, {sir}.');
  for (const t of ['what year is it set in', 'what year is it from', 'what month is it due', 'what year was the bridge built']) assert.equal(ask(t, NOW), null, t);
});
test('stepping out of sight hides him, ordinary talk does not', () => {
  for (const t of ['step out of sight', 'Could you step out of sight for a while?', 'step out of the way'.replace('the', 'my'), 'step away']) assert.equal(STAGE.ask(t)?.op, 'hide', t);
  for (const t of ['he stepped out of sight', 'step out of the car', 'the fox went out of sight', 'I had to step out of the room']) assert.equal(STAGE.ask(t), null, t);
});
test('greetings, add-as-task, self-cancel, vague delete, monitor side, forbidden folder delete, goal edge cases', () => {
  const { Talk } = require('../core/talk'), { Todo } = require('../core/todo'), { Memory } = require('../core/memory'), { Wishes } = require('../core/wishes');
  const SKILL = require('../core/skill'), GOAL = require('../core/goal'), { screenTalk } = require('../core/screens');
  const mem = { data: {}, load(k, d) { return this.data[k] || d; }, save(k, v) { this.data[k] = v; } };
  const todo = new Todo(mem), talk = new Talk({ todo, memory: new Memory(mem), wishes: new Wishes(mem), jobs: { view: () => [] }, now: () => NOW });
  // 1. Greeting "well good evening to you"
  for (const t of ['well good evening to you', 'Good morning to you', 'good afternoon to you']) { const r = talk.hear(t); assert.equal(r.say, 'Hello, sir.', t); assert.ok(!r.unknown, t); }
  // 2. "I need to call Sam later add that as a task"
  const add = talk.hear('I need to call Sam later add that as a task');
  assert.ok(!add.unknown, 'add as task should be understood');
  assert.ok(todo.open.some(i => /call sam later/i.test(i.text)), 'todo item added');
  // 3. Self-cancel mid-sentence
  for (const t of ["Could you tell... Actually, no. Don't do that", 'Open browser, wait, never mind', "No, don't do that", "Don't do that"]) { const r = talk.hear(t); assert.equal(r.say, 'Very good, sir. I shall leave that.', t); }
  assert.ok(talk.hear("Don't do that when the pan is hot").unknown);
  // 4. Vague pronoun delete asks which ones without deleting
  const before = todo.open.length;
  for (const t of ['Can you delete those?', 'Remove them please']) { const r = talk.hear(t); assert.ok(!r.unknown, t); assert.match(r.say, /which ones/i, t); }
  assert.equal(todo.open.length, before);
  // 5. Monitor with main + furthest/all the way on right/left
  assert.deepEqual(screenTalk('Could you come to the main screen, the furthest one on the right?'), { op: 'move', of: 'right' });
  assert.deepEqual(screenTalk('Can you come to my main monitor which is all the way on the right side?'), { op: 'move', of: 'right' });
  assert.deepEqual(screenTalk('Go to the monitor all the way on the left'), { op: 'move', of: 'left' });
  // 6. Never offer to build file/folder deletion
  assert.ok(SKILL.never('Can you delete all of my old project folders?'));
  assert.ok(SKILL.never('erase old files on the drive'));
  assert.equal(SKILL.cannot('Can you delete all of my old project folders?', 'I cannot delete folders.'), null);
  // 7. goal.js malformed timestamps, DST day boundary, extra phrasing
  const dstEvening = new Date(2026, 9, 25, 19, 0);
  const bad = [{ at: null, kind: 'not understood' }, { at: 'bad', kind: 'not understood' }, null, { at: +new Date(2026, 9, 24, 12, 0), kind: 'not understood' }, { at: +new Date(2026, 9, 24, 14, 0), kind: 'not understood' }, { at: +new Date(2026, 9, 24, 16, 0), kind: 'not understood' }, { at: +new Date(2026, 9, 25, 11, 0), kind: 'not understood' }];
  assert.match(GOAL.tell(bad, dstEvening), /Yesterday I got it wrong 3 times, today once/);
  for (const q of ['Tell me your goals right now', 'What are your goals now?', 'How are your goals?']) assert.ok(GOAL.asks(q), q);
});
