'use strict';
// Many ways to say one thing (core/ways.js). Invented examples only.
process.env.TZ = 'Europe/London';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), os = require('os'), path = require('path');
const { Talk } = require('../core/talk'), { Store } = require('../core/store'), { Calendar } = require('../core/calendar'), OPEN = require('../core/open'), HANDY = require('../core/handy'), WAYS = require('../core/ways');
const NOW = new Date(2026, 11, 28, 17, 0), E = (u, t, a, b) => `BEGIN:VEVENT\r\nUID:${u}\r\nSUMMARY:${t}\r\nDTSTART:${a}\r\nDTEND:${b}\r\nEND:VEVENT\r\n`;
function mk(windows = []) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'alf-ways-')), S = new Store(d + '/s'), R = n => new (require('../core/' + n)[n[0].toUpperCase() + n.slice(1)])(S), log = [], o = { apps: ['Spotify', 'Steam', 'Calculator'].map(name => ({ name, id: name })), places: {} };
  fs.writeFileSync(d + '/calendar.ics', 'BEGIN:VCALENDAR\r\nVERSION:2.0\r\n' + E('1', 'Dentist appointment', '20261229T100000', '20261229T104500') + 'END:VCALENDAR\r\n');
  const act = w => n => { const r = OPEN.look(n, o); if (!r?.one) return null; log.push(w + r.one.name); return { say: w }; };
  const k = new Talk({ wishes: R('wishes'), memory: R('memory'), todo: R('todo'), reminders: R('reminders'), jobs: { view: () => [] }, calendar: new Calendar([d]), opens: act('open '), keys: w => log.push('key ' + w), lastSay: () => 'The train leaves at noon.', lastMe: () => 'Hello', now: () => new Date(NOW) });
  Object.assign(k, { dayPop: () => windows.includes('day'), myWindows: () => windows, notes: new HANDY.Notes(S), shop: new (require('../core/shopping').Shopping)(S, () => new Date(NOW)), thing: n => { const r = OPEN.look(n, o); return r?.one && !r.guess ? r.one : null; }, known: n => !!OPEN.look(n, o)?.one, running: n => !!OPEN.look(n, o)?.one, saveEvent: () => ({ say: 'Saved' }), editEvent: op => (log.push(op), { say: 'ok', undo() {} }), closes: act('close '), closePage() {}, team: true, mail: true, finds: true, screenNames: () => ['tv'] });
  for (const x of ['Water the plants', 'Call the bank', 'Fix the bike']) k.todo.add(x); return { k, log };
}
const all = (l, f, w) => { for (const p of l) { const z = mk(w), r = z.k.hear(p); f(r, z, p); } };
test('his windows open and close in many words', () => {
  all(['Pull up my day', "I'd like to see my day please", 'Open the day box', "How's my day looking"], (r, z, p) => assert.equal(r.act, 'daypop', p));
  all(['Show me what you know about me', 'Memories please', "What's in your memory"], (r, z, p) => assert.equal(r.act, 'memories', p));
  all(['Put the memories away', "I don't need the day any more", "Could you close everything you've opened, please", 'Close all this stuff', 'Get those windows out of my way'], (r, z, p) => assert.equal(r.act, 'shutmine', p), ['day', 'memories']);
});
test('a job goes off the list, and undo brings it back to the same place', () => {
  all(['Take the bank off my list', 'Remove call the bank from my to-do list', "I don't need to call the bank any more", 'Delete number two from my list'], (r, z, p) => { assert.match(r.say, /Off your list.*Call the bank/, p); assert.equal(z.k.todo.open.length, 2); z.k.hear('undo'); assert.deepEqual(z.k.todo.open.map(i => i.text), ['Water the plants', 'Call the bank', 'Fix the bike']); });
});
test('the whole list only goes after a yes', () => { let z = mk(); assert.match(z.k.hear('Clear my to-do list').say, /Shall I/); assert.equal(z.k.todo.open.length, 3); z.k.hear('no'); assert.equal(z.k.todo.open.length, 3); z.k.hear('Delete all my tasks'); z.k.hear('yes'); assert.equal(z.k.todo.open.length, 0); z.k.hear('undo'); assert.equal(z.k.todo.open.length, 3); });
test('telling him about it ticks the right job, and nothing else does', () => {
  all(['I watered the plants', 'Tick water the plants off my list', 'I did the first one', 'Plants are watered'], (r, z, p) => assert.deepEqual(z.k.todo.open.map(i => i.text), ['Call the bank', 'Fix the bike'], p));
  all(["I haven't called the bank yet", 'Should I call the bank', 'I went to the bank and it was closed', 'I called my mum', 'The bank is closed', 'I like my bike', 'How do I fix a bike'], (r, z, p) => assert.equal(z.k.todo.open.length, 3, p));
});
test('reminders, timers and the calendar', () => {
  all(['Nudge me at 8 to feed the cat', 'Reminder at 8, feed the cat', 'Tell me to feed the cat at 8'], (r, z, p) => { assert.match(r.say, /remind you today at 20:00/, p); assert.match(z.k.reminders.list()[0].text, /feed the cat/i, p); });
  all(['Countdown 5 minutes', 'I need a five minute timer', 'Time me for 5 minutes', 'Put on a timer for five minutes'], (r, z, p) => assert.match(r.say, /ends at 17:05/, p));
  all(['The dentist is cancelled', 'Get the dentist off my calendar'], (r, z, p) => { assert.match(r.say, /Shall I delete it/, p); assert.deepEqual(z.log, []); });
  all(['Push the dentist back an hour', 'Move the dentist an hour later', 'The dentist is at 11 now'], (r, z, p) => { assert.match(r.say, /Shall I move it to .*11:00/, p); assert.deepEqual(z.log, []); });
  all(["I've got a haircut on Friday at 5, put it in the calendar", 'Haircut on Friday at 5 pm, put it in my calendar'], (r, z, p) => { assert.match(r.say, /Haircut/i, p); assert.equal(z.k.reminders.list().length, 0); });
});
test('programs, music, screens', () => {
  all(['Get Spotify open', "Let's open Spotify", 'I need Spotify', 'Put Spotify on'], (r, z, p) => assert.deepEqual(z.log, ['open Spotify'], p));
  all(['Turn Steam off', 'Kill Steam', 'Get rid of Steam', "I'm done with Steam, close it"], (r, z, p) => assert.deepEqual(z.log, ['close Steam'], p));
  all(['Skip that one', "It's too loud", 'A bit louder', 'Volume 50'], (r, z, p) => assert.ok(z.log.length, p));
  all(['Come over here', 'Come where my mouse is'], (r, z, p) => assert.equal(r.to, 'mouse', p)); assert.equal(mk().k.hear('Which screen are you on?').op, 'where');
});
test('ordinary talk stays ordinary talk', () => {
  all(['We need a plan for the weekend', "I don't need help", 'I want to see a film', 'What is the best way to learn maths', 'My neighbour is too loud', 'What was that film with the shark', 'Write down three reasons to exercise', 'Give me a list of films', 'What jobs are in demand', 'I got the job', 'Save our planet', 'You should know better', 'Where did the dinosaurs go', 'Tell me in 5 minutes what happened in Rome', 'Open a bank account', 'Is the shop open', 'Get some sleep', 'What should I wear tomorrow', 'I changed my mind about the colour, what do you think', 'Close your eyes', 'I need Spotify to be cheaper'], (r, z, p) => { assert.ok(r.unknown, p + ' -> ' + r.say); assert.deepEqual(z.log, [], p); assert.equal(z.k.todo.open.length, 3); }, ['day', 'memories']);
});
test('only things from a shop go on the shopping list by themselves', () => { for (const x of ['bread', 'bread and butter', 'some oat milk', 'toilet paper']) assert.ok(WAYS.food(x), x); for (const x of ['a plan', 'help', 'bread for the toast', 'a new car']) assert.ok(!WAYS.food(x), x); });
test('polite starts and reasons after the request', () => {
  all(["Alfred dear, would you mind opening Steam please", "Open Steam, I'm bored", 'Please to open Steam now', 'Would you be so kind as to open Steam, thank you'], (r, z, p) => assert.deepEqual(z.log, ['open Steam'], p));
  all(["Close Steam, it's eating my memory", 'Turn off Steam, hurry'], (r, z, p) => assert.deepEqual(z.log, ['close Steam'], p));
});
test("don't is never read as do", () => all(["Don't close your windows", 'Do not delete the dentist', "Don't take the bank off my list", "Don't clear my list", "Don't close Steam"], (r, z, p) => { assert.doesNotMatch(r.say || '', /Shall I|Off your/, p); assert.notEqual(r.act, 'shutmine', p); assert.deepEqual(z.log, [], p); assert.equal(z.k.todo.open.length, 3); }, ['day', 'memories']));
test('remind me who, what and how is a question, not a reminder', () => { all(['Remind me who wrote Hamlet', 'Remind me how to boil an egg', 'Open a discussion on trains', 'Note the difference between a and b'], (r, z, p) => assert.ok(r.unknown, p + ' ' + r.say)); });
test('a sentence that means nothing special is quick', () => { const z = mk(), t0 = Date.now(); for (let i = 0; i < 40; i++) z.k.hear('The river bank flooded after heavy rain and the plants were gone'); assert.ok(Date.now() - t0 < 2000, String(Date.now() - t0)); });
test('one wrong letter in a job is no problem, one wrong word is', () => { for (const p of ['Water the plans is done', 'Tick off water the plans', 'Take water the plans off my list']) { const z = mk(); z.k.hear(p); assert.deepEqual(z.k.todo.open.map(i => i.text), ['Call the bank', 'Fix the bike'], p); } for (const p of ['I watered the garden', 'I like the plans', 'I called the shop']) { const z = mk(); z.k.hear(p); assert.equal(z.k.todo.open.length, 3, p); } });
