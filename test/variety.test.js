'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { Variety, GROUPS } = require('../core/variety'), { yesNo } = require('../core/answers');
const at = h => () => new Date(2027, 2, 3, h, 0), mk = o => new Variety({ now: at(10), ...o });
test('never the same opening twice in a row, and all of them come by', () => {
  const v = mk(), seen = new Set(); let was = ''; for (let i = 0; i < 400; i++) { const s = v.vary('Certainly, sir.'); assert.notEqual(s, was); was = s; seen.add(s); } assert.equal(seen.size, 8);
});
test('two different groups do not give the same words one after the other', () => { const v = mk(); let was = ''; for (let i = 0; i < 400; i++) { const s = v.vary(i % 2 ? 'Certainly, sir.' : 'Done, sir.'); assert.notEqual(s, was); was = s; } });
test('what comes after the opening stays exactly as it was', () => {
  const v = mk(); for (let i = 0; i < 60; i++) { const s = v.vary('Certainly, sir. I shall remind you tomorrow at 9:00.'); assert.match(s, / I shall remind you tomorrow at 9:00\.$/); assert.doesNotMatch(s, /At once|Consider it done/); assert.match(v.vary('Added, sir: Water the ferns, for Friday 5 March.'), /, sir: Water the ferns, for Friday 5 March\.$/); }
});
test('answers with facts are never touched', () => { const v = mk(); for (const s of ['It is 10:00, sir.', 'Undone, sir: the timer.', 'Noted, sir: buy stamps.', 'Hello, sir. Nine emails came in.', 'Certainly not, sir.', 'Stopped, sir.', '']) assert.equal(v.vary(s), s); assert.equal(v.vary(null), null); });
test('another name, no name, and signs in a name', () => {
  for (let i = 0; i < 30; i++) { assert.match(mk({ sir: () => 'madam' }).vary('Certainly, madam.'), /, madam\.$/); assert.doesNotMatch(mk({ sir: () => '' }).vary('Certainly. When?'), /sir|\{|, \./); assert.match(mk({ sir: () => '$& Co' }).vary('Certainly, $& Co.'), /, \$& Co\.$/); }
  assert.equal(mk({ sir: () => 'madam' }).vary('Certainly, sir.'), 'Certainly, sir.');
});
test('the greeting fits the time of day', () => { const all = h => { const v = mk({ now: at(h) }); return new Set(Array.from({ length: 60 }, () => v.vary('Hello, sir.'))); }; assert.ok(all(9).has('Good morning, sir.')); assert.ok(all(15).has('Good afternoon, sir.')); assert.ok(all(21).has('Good evening, sir.')); assert.ok(!all(9).has('Good evening, sir.')); });
test('a chance of exactly one does not fall off the end', () => { const v = mk({ rnd: () => 1 }); for (let i = 0; i < 9; i++) assert.match(v.vary('Done, sir.'), /sir\.$/); });
test('a refusal never sounds like a yes to a job', () => { for (const g of GROUPS) if (g.first[0].startsWith('As you wish')) for (const x of g.more) assert.doesNotMatch(x, /done|at once|certainly|of course/i); assert.equal(yesNo('no'), false); });
