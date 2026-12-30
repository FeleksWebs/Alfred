'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), { Again, fresh } = require('../core/again'), { Talk } = require('../core/talk'), { Todo } = require('../core/todo'), { Self } = require('../core/self');
const mem = () => ({ load: (k, x) => x, save() {} }), make = (jobs = ['Buy 3 egg boxes', 'Paint something blue in the hall']) => { const s = mem(), todo = new Todo(s), k = new Talk({ now: () => new Date(2026, 9, 7, 12), todo, calendar: { all: () => [], between: () => [] } }); for (const j of jobs) todo.add(j); k.self = new Self(s); k.self.set = () => {}; let n = 'online team'; k.setTeam = x => { const w = n; n = x; return w; }; k.team = k.finds = true; k.editEvent = () => ({ say: 'x' }); return k; }, left = k => k.todo.open.map(i => i.text);
test('well done once, then nothing, then he asks what is wrong', () => { let t = 1e6; const a = new Again(() => t); assert.deepEqual([1, 1, 1, 1, 2].map(i => (t += 2000, a.tick(i))), ['first', 'again', 'odd', 'again', 'first']); t += 11 * 6e4; assert.equal(a.tick(1), 'first'); });
test('the same sentence three times', () => { let t = 1e6; const a = new Again(() => t), l = () => [1, 2, 3, 4].map(() => (t += 5000, a.heard('Show me the blue file.'))); assert.deepEqual(l(), [false, false, true, false]); assert.ok(![1, 2, 3, 4].some(() => a.heard('turn it up a bit'))); });
test('old answers are not said again', () => { const old = ['I cannot move between the screens myself. It has to be done by hand.', 'I looked at your day tomorrow, sir.']; assert.equal(fresh('I am well. I cannot move between the screens myself. / It has to be done by hand. I looked at your day tomorrow, sir.', old), 'I am well.'); assert.equal(fresh('I looked at your day tomorrow, sir.', old), 'I looked at your day tomorrow, sir.'); const x = old.join(' '); assert.equal(fresh(x, old, 'what did you say earlier'), x); });
test('misheard names of jobs are still found', () => { for (const t of ["Okay, let's remove the by three egg boxes", 'remove buy free egg boxes', 'delete by three egg boxes from my to-do list', 'take the egg boxes off my list']) { const k = make(); assert.match(k.hear(t).say, /^Off your list/, t); assert.equal(left(k).length, 1); k.hear('undo'); assert.equal(left(k).length, 2); } });
test('he never guesses which job goes', () => { for (const t of ['please remove something from my to-do list', 'remove something from my to-do list', 'can you remove a job from my list', 'delete one of my tasks from the list', 'take a thing off my to-do list']) { const k = make(), r = k.hear(t); assert.match(r.say, /Which one/, t); assert.equal(left(k).length, 2, t); assert.match(k.hear('the first').say, /egg boxes/); } const o = make(['Paint something blue']); assert.match(o.hear('remove something from my list').say, /only one.*Shall I/); assert.match(o.hear('no').say, /It stays/); assert.equal(left(o).length, 1); });
test('is it on my list', () => { const k = make(); for (const t of ['Can you see the buy free egg boxes on my list?', 'is buy three egg boxes on my list']) assert.match(k.hear(t).say, /^Yes, .*Buy 3 egg boxes/, t); assert.match(k.hear('is the milk on my list').say, /^No, /); assert.match(k.hear('on the to-do list').say, /^Two things/); });
test('who he is, what happened, which files, and the name of the team', () => { const k = make(); assert.match(k.hear('Tell me about yourself').say, /^I am Alfred/); assert.match(k.hear('Summarize what happened').say, /today/); for (const t of ['Alfred, do you have the ability to read PDF files?', 'can you read pdf files', 'are you able to read word documents']) assert.match(k.hear(t).say, /^Yes, \w+\.$/, t); for (const t of ['Instead of saying AI team, please say online team', 'say online team instead of AI team', 'call them the online team']) assert.match(k.hear(t).say, /I shall say: online team/, t); assert.equal(k.hear('ask the online team why the sky is blue').act, 'team'); });
test('a job that is ticked off can still go off the list', () => { for (const t of ['can you remove 3 egg boxes from to do list?', 'remove buy three egg boxes', 'remove the finished jobs from my list', 'delete all the done tasks from my to-do list']) { const k = make(); k.todo.finish(1); const r = k.hear(t); assert.match(r.say, /[Oo]ff your list/, t); assert.equal(k.todo.d.items.length, 1, t); k.hear('undo'); assert.equal(k.todo.d.items.length, 2, t); } const k = make(); k.todo.finish(1); assert.match(k.hear('is buy three egg boxes on my list').say, /ticked off/); });
test('remove completely deletes ticked and open items instead of claiming empty', () => {
  const k = make(['Buy apples']);
  assert.match(k.hear('tick off buy apples').say, /Well done/);
  assert.equal(k.todo.open.length, 0); assert.equal(k.todo.d.items.length, 1);
  const ask = k.hear('can you remove items from to do list?');
  assert.match(ask.say, /only one finished job.*Buy apples.*Shall I remove it/i);
  assert.match(k.hear('yes').say, /^Off your list/);
  assert.equal(k.todo.d.items.length, 0);
  k.hear('undo'); assert.equal(k.todo.d.items.length, 1);
  // 1-word ticked item removal
  assert.match(k.hear('remove apples from my to-do list').say, /^Off your list/);
  assert.equal(k.todo.d.items.length, 0);
  // clear my to-do list removes both open and ticked items
  const k2 = make(['Buy pears', 'Wash the mug']);
  k2.todo.finish(1);
  assert.match(k2.hear('clear my to-do list').say, /2 jobs.*Shall I remove them all/i);
  assert.match(k2.hear('yes').say, /empty now/i);
  assert.equal(k2.todo.d.items.length, 0);
  k2.hear('undo'); assert.equal(k2.todo.d.items.length, 2);
});
test('a question that may stay without an answer is not asked again', () => { const { Questions } = require('../core/questions'); let t = 0; const q = new Questions(() => t); q.ask('Restart?', () => 'x', true); assert.equal(q.tick().text, 'Restart?'); t = 4e5; assert.equal(q.tick().end, true); assert.equal(q.open, false); });
