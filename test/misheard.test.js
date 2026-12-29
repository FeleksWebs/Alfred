'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), M = require('../core/misheard'), L = require('../core/looks'), S = require('../core/summary'), K = require('../core/korean'), H = require('../core/habits');
const now = new Date(2026, 9, 1, 12), fix = (t, f) => [t, ...M.tries(t)].map(f).find(Boolean);
test('misheard orders are put right', () => {
  assert.equal(M.days('another way to this appear'), 'another way to disappear'); for (const [t, k] of [['do the win one when you finish', 'out'], ['change your in trance to a different one', 'in'], ['switch the pop app to sight by sight layout', 'pop'], ['can you turn the top up of for today', 'pop']]) assert.equal(fix(t, x => L.ask(x))?.kind, k, t);
  for (const t of ['read and sum arise the latest fails in my work older', 'summer eyes the con track pee dee eff', 'can you summer eyes the piles on my desk top']) assert.equal(fix(t, x => S.ask(x, now))?.op, 'find', t);
  for (const t of ['give me a quick career in lesson', 'quiz me on some new career in vocab berry']) assert.equal(fix(t, x => K.ask(x))?.op, 'go', t); assert.equal(fix('what rabbits have you no test about me lately', x => H.talk(x))?.op, 'tell');
});
test('repeats and corrections in the middle', () => { assert.equal(M.straight('show me show me the ducks'), 'show me the ducks'); assert.equal(M.straight('try the fade one no wait the sand one'), 'try the sand one'); assert.equal(M.straight('put it on the table'), 'put it on the table'); });
test('days', () => { assert.equal(M.days('put choir on choose day at ten'), 'put choir on Tuesday at ten'); assert.equal(M.days('see you on thirst day'), 'see you on Thursday'); assert.equal(M.days('a dry day'), 'a dry day'); });
test('chat with odd words stays chat', () => { for (const t of ['i saw two wild rabbits eating lettuce near the fence', 'why do the stairs look brighter', 'the old tell a vision is heavy to carry down', 'i got beach send inside my shoes', 'my career in music did not go well', 'the goats ate my hat']) for (const x of [t, ...M.tries(t)]) for (const f of [L.ask, K.ask, H.talk, y => S.ask(y, now)]) assert.equal(f(x), null, x); });
