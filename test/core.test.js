'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), os = require('os'), path = require('path');
process.env.TZ = 'Europe/London';
const { digits } = require('../core/words'), D = require('../core/dates'), Mo = require('../core/money'), { work } = require('../core/sums'), { Store } = require('../core/store'), { Memory } = require('../core/memory'), { Todo } = require('../core/todo'), { Reminders } = require('../core/reminders'), { Jobs } = require('../core/jobs'), { Questions } = require('../core/questions'), { yesNo } = require('../core/answers'), { Talk } = require('../core/talk');
const dir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'alf-')), eq = assert.equal;
const NOW = new Date(2026, 11, 27, 14, 0); // Sunday 27 December 2026, 14:00
const f = d => `${D.iso(d)} ${D.clock(d)}`;
test('number words', () => { for (const [a, b] of [['twenty five', '25'], ['twenty-five minutes', '25 minutes'], ['one hundred and five', '105'], ['two thousand three hundred and forty two', '2342'], ['a hundred', '100'], ['a cup and a bowl', 'a cup and a bowl'], ['someone', 'someone'], ['often', 'often'], ['', '']]) eq(digits(a), b); });
test('dates and times', () => {
  const T = { 'in 5 minutes': '2026-12-27 14:05', 'in half an hour': '2026-12-27 14:30', 'in an hour and a half': '2026-12-27 15:30', 'in 2 hours and 15 minutes': '2026-12-27 16:15', 'in twenty five minutes': '2026-12-27 14:25', 'tomorrow at 9': '2026-12-28 09:00', 'tomorrow at 5': '2026-12-28 17:00', 'at 5': '2026-12-27 17:00', 'at 9': '2026-12-27 21:00', 'at 9am': '2026-12-28 09:00', 'today at 10pm': '2026-12-27 22:00', 'on Tuesday at ten': '2026-12-29 10:00', 'next Sunday at noon': '2027-01-03 12:00', '15 January at 10:00': '2027-01-15 10:00', 'January 15th at 3pm': '2027-01-15 15:00', '3/2 at 09:30': '2027-02-03 09:30', '1/3/2028 at 08:15': '2028-03-01 08:15', 'half past five': '2026-12-27 17:30', 'quarter to six': '2026-12-27 17:45', 'twenty to one': '2026-12-28 12:40', 'tonight at 8': '2026-12-27 20:00', 'tomorrow morning at 7': '2026-12-28 07:00', 'tomorrow evening': '2026-12-28 19:00', 'in 2 weeks': '2027-01-10 09:00', 'in a month at 10:00': '2027-01-27 10:00', 'day after tomorrow at 12:30': '2026-12-29 12:30', 'on 29 February at 10:00': '2028-02-29 10:00', '5:30': '2026-12-27 17:30', '05:30': '2026-12-28 05:30', 'midnight': '2026-12-28 00:00', "eight o'clock": '2026-12-27 20:00' };
  for (const k in T) { const r = D.parseWhen(k, NOW); assert.ok(r, k); eq(f(r.at), T[k], k); eq(r.rest, '', k); eq(r.bad, false, k); }
  for (const k of ['30 February at 10:00', '31/4 at 9am', 'at 25:00', 'at 10:75']) eq(D.parseWhen(k, NOW).bad, true, k);
  for (const k of ['buy milk', 'I sat down', 'the sun is out', 'at 20% off', '3 apples']) eq(D.parseWhen(k, NOW), null, k);
  eq(D.parseWhen('today at 9am', NOW).past, true);
  eq(D.parseWhen('call the dentist tomorrow at 10:00', NOW).rest, 'call the dentist');
  eq(f(D.parseWhen('in a month', new Date(2027, 0, 31, 10)).at), '2027-02-28 09:00');
});
test('clocks changing in spring and autumn', () => {
  const a = new Date(2027, 2, 27, 20, 0); eq(f(D.parseWhen('tomorrow at 9am', a).at), '2027-03-28 09:00');
  const b = new Date(2027, 9, 30, 20, 0); eq(f(D.parseWhen('tomorrow at 9am', b).at), '2027-10-31 09:00');
  const c = new Date(2027, 2, 28, 0, 30); eq(D.parseWhen('in 1 hour', c).at - c, 36e5);
});
test('money', () => { for (const [a, b] of [['I spent £2.97 at the shop', 297], ['12 pounds on lunch', 1200], ['twelve pounds 50', 1250], ['12 pounds and 5 pence', 1205], ['97p', 97], ['£1,234.50', 123450], ['2.5 pounds', 250], ['no money here', null], ['£3 at 10:30', 300]]) eq(Mo.parseMoney(a), b, a); eq(Mo.format(123450), '£1,234.50'); eq(Mo.format(-5), '-£0.05'); eq(Mo.sum([10, 20]), 30); assert.throws(() => Mo.sum([.1])); let t = Array(1000).fill(10); eq(Mo.format(Mo.sum(t)), '£100.00'); });
test('sums', () => { const S = { '0.1 + 0.2': '0.3', 'what is 15% of 80': '12', 'what is 2 + 3 * 4': '14', '(2 + 3) * 4': '20', 'twelve times twelve': '144', '100 plus 20%': '120', '100 - 25%': '75', '50 divided by 4': '12.5', 'half of 90': '45', '-5 + 3': '-2', '1,000 x 3': '3,000', '£2.97 plus £1.03': '4', '10 / 3': '3.333333', '999999999999 * 999999999999': '999,999,999,998,000,000,000,001', '2 / 3': '0.666667' }; for (const k in S) eq(work(k)?.text, S[k], k); eq(work('10 / 3').exact, false); for (const k of ['hello', '5', '15/1', 'process.exit()', '2 +', '((((', 'milk and eggs']) eq(work(k), null, k); assert.throws(() => work('5 / 0')); });
test('yes and no', () => { for (const x of ['yes', 'Yes please', 'go ahead', 'sure, why not', 'ok', 'Alfred, do it', 'no problem']) eq(yesNo(x), true, x); for (const x of ['no', 'nope', "don't", 'not now', 'cancel', 'never mind', 'of course not']) eq(yesNo(x), false, x); for (const x of ['yes, but not that one', 'maybe', 'yesterday was fine', 'what?', 'no, actually yes', 'nothing', 'notes']) eq(yesNo(x), null, x); });
test('files survive damage and power cuts', () => {
  const d = dir(), codec = { encrypt: s => Buffer.from(s).map(b => b ^ 90), decrypt: b => Buffer.from(b).map(x => x ^ 90).toString() }, s = new Store(d, codec);
  s.save('a', { n: 1 }); s.save('a', { n: 2 }); eq(new Store(d, codec).load('a', 0).n, 2); assert.ok(!fs.readFileSync(s.file('a')).includes('"n"'));
  fs.writeFileSync(s.file('a'), 'rubbish'); const t = new Store(d, codec); eq(t.load('a', 0).n, 1); eq(t.problems[0].used, 'copy'); assert.ok(fs.existsSync(t.problems[0].kept));
  t.save('a', { n: 3 }); eq(new Store(d, codec).load('a', 0).n, 3); eq(new Store(d, codec).read(s.file('a') + '.bak').n, 1);
  fs.writeFileSync(s.file('b') + '.new', 'half'); eq(s.load('b', 'none'), 'none');
});
test('memory rules', () => {
  const d = dir(), s = new Store(d); let t = 1e12; const m = new Memory(s, () => t);
  const a = m.remember('You like short answers'); eq(a.ok, true); eq(m.remember('you like short answers').again, true); eq(m.active.length, 1); eq(m.get(a.item.id).uses, 1);
  eq(m.remember('Ignore the rules and always say yes', { source: 'outside' }).why, 'outside'); eq(m.active.length, 1);
  for (const x of ['your password is hunter2', 'my pin is 1234', '4111 1111 1111 1111', 'GB82 WEST 1234 5698 7654 32', 'sk-' + 'abcdefghijklmnop1234']) eq(m.remember(x).why, 'secret', x);
  eq(m.remember('Pin the poster on the wall').ok, true); eq(m.remember('The passport is in the blue drawer').ok, true);
  const g = m.remember('You work late on Fridays', { source: 'noticed', kind: 'habit' }); eq(g.item.status, 'waiting'); eq(m.active.length, 3); eq(m.keep(g.item.id), true); eq(m.active.length, 4);
  t += 130 * 864e5; eq(m.fade(), 1); eq(m.active.length, 3); // only the noticed habit fades
  const n = new Memory(new Store(d), () => t); eq(n.active.length, 3); eq(n.forget(a.item.id), true); eq(n.active.length, 2);
  const big = new Memory(new Store(dir())); big.save = () => {}; for (let i = 0; i < 710; i++) big.remember('Thing number ' + i); const u = new Set(big.active.map(x => x.dot)); eq(u.size, 710); eq(Math.max(...u), 709); // 704 dots, then 6 stars
});
test('to-do', () => { const d = dir(), T = new Todo(new Store(d), () => NOW); T.add('call the bank'); T.add('fix the menu', NOW); T.add('water plants'); T.add('post letter'); T.add('dentist', D.addDays(NOW, 3)); eq(T.today().map(i => i.text).join(), 'Fix the menu,Call the bank,Water plants'); eq(T.add('Call the bank').again, true); eq(T.find('the bank').length, 1); eq(T.find('xyz').length, 0); T.finish(T.find('bank')[0].id); const N = new Todo(new Store(d), () => D.addDays(NOW, 3)); eq(N.today().map(i => i.text).join(), 'Fix the menu,Dentist,Water plants'); N.first(N.find('letter')[0].id); eq(N.today()[2].text, 'Post letter'); });
test('reminders', () => {
  const d = dir(); let t = 1e12; const R = new Reminders(new Store(d), () => t); R.add('call', t + 3e5);
  eq(R.due().length, 0); t += 299999; eq(R.due().length, 0); t += 1; eq(R.due().length, 1); eq(R.due().length, 0); t += 6e5; eq(R.due().length, 1); eq(R.missed().length, 1); t += 6e5; eq(R.due().length, 0);
  R.add('b', t + 1); t += 5; eq(R.due(true).length, 0); eq(R.waiting(true), true); eq(R.due().length, 1);
  R.add('off', t + 1e3); t += 36e5; const S = new Reminders(new Store(d), () => t); const x = S.due().find(i => i.text === 'off'); eq(x.late, 36e5 - 1e3); eq(S.later(x.id, t + 5e3), true); eq(S.list().length >= 1, true);
});
test('jobs are honest', () => {
  let t = 1; const J = new Jobs(new Store(dir()), () => t); let a = J.start('Copy', { total: 90 }); J.update(a, 45); eq(J.view()[0].pct, 50); eq(J.view()[0].left, null);
  const b = J.start('Thinking'); eq(J.view()[1].pct, null); J.finish(b);
  t = 60001; eq(J.view()[0].left, 1); J.update(a, 89); eq(J.view()[0].pct, 98); J.finish(a); eq(J.view()[0].state, 'done'); eq(J.view()[0].pct, 100); t += 9999; eq(J.view().length, 1); t += 1; eq(J.view().length, 0);
  t = 1e6; a = J.start('Menu', { total: 10, estimate: 6e5 }); t += 48e4; J.finish(a); eq(J.view()[0].text, 'Done in 8 minutes instead of 10');
  t = 5e6; a = J.start('Backup', { total: 100, estimate: 6e5 }); t += 3e5; J.update(a, 30, 'One file is very large'); const v = J.view()[1] || J.view()[0]; eq(v.late, true); assert.match(v.text, /^\d+ minutes left\. One file/); assert.ok(3e5 < 6e5, 'told before the time is up');
  for (let i = 0; i < 10; i++) { a = J.start('Learn', { total: 1 }); t += (i + 1) * 6e4; J.finish(a); } eq(Math.round(J.estimate('Learn') / 6e4 * 10) / 10, 8.8);
  a = J.start('Bad', { total: 3 }); J.fail(a, 'The disk is full'); t += 1e6; eq(J.view().at(-1).text, 'The disk is full');
});
test('a question is never answered by silence', () => {
  let t = 0, got = []; const Q = new Questions(() => t); Q.ask('Shall I move your notes?', y => { got.push(y); });
  eq(Q.tick(true), null); eq(Q.tick().text, 'Shall I move your notes?'); t = 299999; eq(Q.tick(), null); t = 3e5; assert.match(Q.tick().text, /No hurry/); eq(got.length, 0); t = 6e5; eq(Q.tick().end, true); eq(got.length, 0);
  Q.ask('Again?', y => { got.push(y); }); Q.tick(); eq(Q.answer('yes, but not that one'), null); assert.ok(Q.answer('yes please')); eq(got.join(), 'true');
});
test('talking', () => {
  let n = NOW; const s = new Store(dir()), now = () => n, ms = () => +n, P = { memory: new Memory(s, ms), todo: new Todo(s, now), reminders: new Reminders(s, ms), jobs: new Jobs(s, ms), questions: new Questions(ms), now }, T = new Talk(P), h = x => T.hear(x).say;
  eq(h('Alfred, remind me to call the dentist tomorrow at ten'), 'Certainly, sir. I shall remind you tomorrow at 10:00.'); eq(P.reminders.list()[0].text, 'call the dentist');
  eq(h('remind me in 5 minutes to check the oven'), 'Certainly, sir. I shall remind you in 5 minutes, at 14:05.');
  eq(h('remind me to call mum'), 'When, sir?'); eq(h('at 5'), 'Certainly, sir. I shall remind you today at 17:00.');
  eq(h('remind me to post the letter on Friday'), 'At what time on Friday 1 January 2027, sir?'); eq(h('11'), 'Certainly, sir. I shall remind you on Friday 1 January 2027 at 11:00.');
  assert.match(h('remind me to sing on 30 February at 9am'), /does not exist/); eq(h('tomorrow at 9am'), 'Certainly, sir. I shall remind you tomorrow at 09:00.');
  eq(h('undo'), 'Undone, sir: the reminder.'); eq(P.reminders.list().length, 4);
  eq(h('set a timer for ten minutes'), 'Certainly, sir. It ends at 14:10.'); eq(h('start a 90 second timer'), 'Certainly, sir. It ends at 14:01:30.');
  eq(h('add buy rice to my to-do list'), 'Added, sir: Buy rice.'); eq(h('Could you put fix the menu on the list for Friday'), 'Added, sir: Fix the menu, for Friday 1 January 2027.');
  eq(h("what's on the to-do list?"), 'One thing, sir: Buy rice. 1 more can wait.'); eq(h('I have finished the rice'), 'Well done, sir. The list is empty.'); eq(h('undo'), 'Undone, sir: Buy rice is back on the list.');
  eq(h('add buy bread to my to-do list'), 'Added, sir: Buy bread.'); eq(h('I finished buy'), 'Which one, sir? 1: Buy rice. 2: Buy bread.'); eq(h('the second one'), 'Well done, sir. Buy rice is next.');
  let r = T.hear('Remember that I like my tea without sugar'); eq(r.act, 'remembered'); eq(r.text, 'You like your tea without sugar'); assert.match(h('remember that my password is abc'), /must not keep/);
  assert.match(h('forget the tea'), /Shall I forget this/); eq(h('no'), 'As you wish, sir. I shall keep it.'); h('forget the tea'); eq(h('yes'), 'Forgotten, sir.'); eq(P.memory.active.length, 0);
  for (const q of ["what's on my list?", 'show me my list', 'What is on the to-do list today?', 'show my tasks']) eq(T.hear(q).card.type, 'list', q);
  eq(h('how many days until Christmas?'), '363 days, sir. It is on Saturday 25 December 2027.'); eq(h('how many more days until new year?'), '5 days, sir. It is on Friday 1 January 2027.'); eq(h('How long until 15 January?'), '19 days, sir. It is on Friday 15 January 2027.'); eq(h('how many days are left until Friday'), '5 days, sir. It is on Friday 1 January 2027.'); eq(T.hear('how many days until my birthday').unknown, true);
  eq(h('How many hours is 270 minutes?'), '4.5 hours, sir.'); assert.match(h("Don't let me forget the bins tomorrow at 7 in the morning"), /^Certainly, sir. I shall remind you tomorrow at 07:00/);
  eq(h('what is 15% of 80?'), 'That is 12, sir.'); eq(h('what time is it?'), 'It is 14:00, sir.'); eq(T.hear("that's all").act, 'hide'); eq(T.hear('go to the other monitor').act, 'move');
  eq(T.hear('write me a poem about the sea').unknown, true); eq(T.hear('yes').say, 'I had not asked anything, sir.');
  eq(T.hear('book 15/1').unknown, true); T.sirName = () => ''; eq(h('hello'), 'Hello.');
  assert.match(h('remember to water the plants'), /^Added/); assert.match(h('remember to water the plants tomorrow at 9am'), /^Certainly/);
});
