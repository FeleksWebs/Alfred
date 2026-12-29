'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const { groupOf, groups, tell, ask, NAMES } = require('../core/groups'), { Talk } = require('../core/talk');
const m = (subject, mail = 'hello@firm.example', x = {}) => ({ from: mail.split('@')[0], mail, subject, at: 1, ...x }), pal = 'zoe.smith' + '@' + 'gmail.com', bot = 'no-reply@shop.example';
test('ways to ask for it', () => {
  for (const q of ['Organize my emails', 'organise my e-mails', 'Can you sort my emails into groups?', 'sort out my inbox', 'Group my emails by topic', 'Put my emails into groups, please', 'show me my emails in groups', 'Sort my emails into folders', 'categorize the emails', 'tidy up my inbox', 'show my email groups']) assert.equal(ask(q)?.op, 'groups', q);
  assert.equal(ask("Organize today's emails").days, 1); assert.equal(ask('Sort my emails of this week into groups').days, 7); assert.equal(ask('Show my emails in groups for today').days, 1); assert.equal(ask('Organize my emails from the last 3 days').days, 3); assert.equal(ask("Organise yesterday's emails").days, 2); assert.equal(ask('sort my emails from'), null);
  for (const q of ['Organize my files', 'Sort my to-do list', 'Delete my emails', 'Move my emails to the bin', 'Any important emails?', "Don't organize my emails", 'How do I organize my emails?', 'Remind me to sort my emails', 'Organize my desk', 'show me the bills', 'work', 'Send my emails to the group']) assert.equal(ask(q), null, q);
});
test('one group, only just after the list', () => {
  for (const [q, n] of [['Bills and money', 'Bills and money'], ['show me the bills', 'Bills and money'], ["what's in work?", 'Work'], ['open the newsletters', 'Newsletters and offers'], ['show the suspicious ones', 'Suspicious'], ['What about work?', 'Work'], ['show the other emails', 'Everything else'], ['Family and friends', 'Family and friends'], ['Appointments', 'Appointments']]) { assert.deepEqual(ask(q, true), { op: 'group', name: n }, q); assert.equal(ask(q, false), null, q); }
  for (const n of NAMES) assert.equal(ask(n, true).name, n); assert.deepEqual(ask('Show the groups', true), { op: 'groups', days: null, back: true });
  for (const q of ['show my appointments', 'open Spotify', 'what is on my list', 'pay the bills tomorrow', 'show me the rest', 'read the other one', 'What is phishing?', 'Go to work', 'Show appointments', 'Tell me about coding', 'I am at work', 'open my work folder']) assert.equal(ask(q, true), null, q);
});
test('each email in its group', () => {
  for (const [s, a, g, x] of [['Your invoice for November', bot, 'Bills and money'], ['Your boarding pass to Rome', bot, 'Travel'], ['Your order has been dispatched', bot, 'Shopping and deliveries', { bulk: true }], ['50% off your next order', bot, 'Newsletters and offers', { bulk: true }], ['Dentist: see you on Monday', bot, 'Appointments'], ['Meeting about the budget', 'tom@firm.example', 'Work'], ['Fancy a walk?', pal, 'Family and friends'], ["Bill's birthday", pal, 'Family and friends'], ['[me/app] Build failed', 'notifications' + '@' + 'github.com', 'Projects and coding', { bulk: true }], ['The weekly letter', bot, 'Newsletters and offers', { bulk: true }], ['Flights from \u00a319', bot, 'Newsletters and offers', { bulk: true }], ['Hello', 'someone@firm.example', 'Everything else'], ['Save up to 50% on flights', bot, 'Newsletters and offers', { bulk: true }], ['Try Premium for a month', bot, 'Newsletters and offers', { bulk: true }], ['Potwierdzenie p\u0142atno\u015bci', bot, 'Bills and money'], ['Invoice 1234', 'billing' + '@' + 'cloudflare.com', 'Bills and money'], ['25% off our editor', 'marketing' + '@' + 'jetbrains.com', 'Newsletters and offers', { bulk: true }], ['[me/app] Fix the invoice page', 'notifications' + '@' + 'github.com', 'Projects and coding', { bulk: true }], ['', '', 'Everything else'], ['Payment reminder', 'x' + '@' + 'notgithub.com', 'Bills and money']]) assert.equal(groupOf(m(s, a, x)), g, s);
});
test('nothing is lost, counted twice or changed', () => {
  const l = [m('Your invoice', bot, { at: 3 }), m('Fancy a walk?', pal, { at: 5 }), m('Your invoice again', bot, { at: 9 }), m('Barclays: account locked', 'x@odd.example', { from: 'Barclays', at: 4 }), m('Sale', bot, { bulk: true, at: 2 })], old = JSON.stringify(l), gs = groups(l);
  assert.deepEqual(gs.map(g => [g.name, g.list.length]), [['Suspicious', 1], ['Bills and money', 2], ['Family and friends', 1], ['Newsletters and offers', 1]]); assert.equal(gs[1].list[0].at, 9); assert.equal(JSON.stringify(l), old);
  assert.match(tell(gs, 7), /^5 emails of the last 7 days, in 4 groups, \{sir\}\. I only made a list, nothing was moved\.\nSuspicious, 1: Barclays\n/); assert.match(tell(groups([l[0]]), 1), /^One email of today, in one group/); assert.deepEqual(groups([]), []);
  assert.match(tell(groups(['a', 'b', 'c', 'd', 'e'].map(f => m('Hi', f + '@firm.example'))), null), /a, b, c and 2 more/);
});
test('Alfred hands it on, and the calendar stays the calendar', () => {
  const now = new Date(2026, 5, 1, 12), k = new Talk({ jobs: { view: () => [] }, now: () => now }); k.mail = true;
  assert.deepEqual(k.hear('Alfred, can you organize my emails, please?'), { say: '', act: 'mail', op: 'groups', days: null }); assert.notEqual(k.hear('Bills and money').act, 'mail');
  k.groupsAt = k.mailAt = +now; assert.equal(k.hear('Show me the bills').name, 'Bills and money'); assert.equal(k.hear('Read the first one').op, 'read'); assert.equal(k.hear('Delete my emails').say, 'I only read your emails, sir. I never delete, move or mark them.');
  k.groupsAt = +now - 7e5; assert.notEqual(k.hear('Show me the bills').op, 'group');
});
test('there is no code that could change an email', () => assert.doesNotMatch(fs.readFileSync(path.join(__dirname, '../core/groups.js'), 'utf8'), /require\('fs'\)|writeFile|unlink|child_process|https?:/));
test('long text stays quick', () => { const t = Date.now(); for (const q of ['organize my ' + 'emails of the '.repeat(3000), 'show me the '.repeat(3000)]) ask(q, true); groupOf(m('your order '.repeat(5000), bot)); assert.ok(Date.now() - t < 500); });
