'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), os = require('os'), path = require('path');
const { Mail } = require('../core/mail');
const { sort, tell, due, ask } = require('../core/evening');

const NOW = new Date(2026, 11, 28, 20, 0); // Monday 28 December 2026, 20:00 local time
const at = (d, h, m = 0) => new Date(2026, 11, d, h, m);

function mbox(messages) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'evening-'));
  const box = path.join(root, 'prof1', 'ImapMail', 'acct1');
  fs.mkdirSync(box, { recursive: true });
  const raw = messages.map((m, i) => [
    `From - ${m.date.toUTCString()}`,
    `From: ${m.from}`,
    `Subject: ${m.subject}`,
    `Date: ${m.date.toUTCString()}`,
    `Message-ID: <msg${i}@test.example>`,
    ...(m.headers || []),
    '',
    m.body || 'Hello.'
  ].join('\n')).join('\n\n') + '\n';
  fs.writeFileSync(path.join(box, 'Inbox'), raw, 'latin1');
  return { root, mail: new Mail([root]), clean: () => fs.rmSync(root, { recursive: true, force: true }) };
}

function fakeMail({ from = 'Sender', mail = 'sender\u0040example.com', subject = 'Hello', date = at(28, 10), headers = [], body = 'Hello.', raw } = {}) {
  const r = raw ?? [`From: ${from} <${mail}>`, `Subject: ${subject}`, `Date: ${date.toUTCString()}`, ...headers, '', body].join('\r\n');
  return { from, mail, subject, at: +date, seen: false, bulk: false, raw: r };
}

test('sort reads real Thunderbird mbox in temp folder and keeps only today', async () => {
  const env = mbox([
    { from: 'Alice <alice\u0040example.com>', subject: 'Contract ready', date: at(28, 11, 15), body: 'Please review.' },
    { from: 'Old Sender <old\u0040example.com>', subject: 'Yesterday note', date: at(27, 23, 50), body: 'From yesterday.' },
    { from: 'Shop <news\u0040shop.example>', subject: 'Weekly picks', date: at(28, 14, 0), headers: ['List-Unsubscribe: <mailto:unsub\u0040shop.example>'], body: 'Look inside.' }
  ]);
  try {
    const mails = await env.mail.latest();
    const s = sort(mails, { now: NOW });
    assert.equal(s.today.length, 2);
    assert.equal(s.rest.length, 1);
    assert.equal(s.rest[0].from, 'Alice');
    assert.equal(s.adverts.length, 1);
    assert.equal(s.suspicious.length, 0);
  } finally { env.clean(); }
});

test('sort detects adverts by header and no-reply sale rules without flagging receipts', () => {
  const s = sort([
    fakeMail({ from: 'Deals', mail: 'hi\u0040shop.example', subject: 'Hello', headers: ['List-Unsubscribe: <https://shop.example/u>'] }),
    fakeMail({ from: 'Digest', mail: 'hi\u0040news.example', subject: 'Daily digest', headers: ['Precedence: bulk'] }),
    fakeMail({ from: 'Store', mail: 'no-reply\u0040store.example', subject: 'Winter sale: 40% off today' }),
    fakeMail({ from: 'Store', mail: 'noreply\u0040store.example', subject: 'Your order #123 has shipped', body: 'Delivery is tomorrow.' }),
    fakeMail({ from: 'Friend', mail: 'sam\u0040example.com', subject: 'Garage sale on Saturday', body: 'Pop by at ten.' })
  ], { now: NOW });
  assert.equal(s.adverts.length, 3);
  assert.equal(s.rest.length, 2);
});

test('sort flags brand impersonation and ignores real domains and shop parcel updates', () => {
  const s = sort([
    fakeMail({ from: 'Barclays Security', mail: 'alert\u0040barclays-check.xyz', subject: 'Account locked' }),
    fakeMail({ from: 'Royal Mail', mail: 'fee\u0040parcel-pay.top', subject: 'Unpaid parcel fee' }),
    fakeMail({ from: 'Support', mail: 'help\u0040gmail.com', subject: 'HMRC: tax refund waiting' }),
    fakeMail({ from: 'PayPal', mail: 'service\u0040paypal.com', subject: 'Receipt for your payment' }),
    fakeMail({ from: 'HMRC', mail: 'noreply\u0040notifications.service.gov.uk', subject: 'Self Assessment reminder' }),
    fakeMail({ from: 'Bookshop', mail: 'orders\u0040bookshop.example', subject: 'Your Royal Mail parcel is on its way' }),
    fakeMail({ from: 'Mum', mail: 'mum\u0040gmail.com', subject: 'Royal Mail', body: 'Did the parcel turn up?' })
  ], { now: NOW });
  assert.equal(s.suspicious.length, 3);
  assert.match(s.suspicious[0].reason, /Barclays.*barclays-check\.xyz/);
  assert.match(s.suspicious[1].reason, /Royal Mail.*parcel-pay\.top/);
  assert.match(s.suspicious[2].reason, /HMRC.*gmail\.com/);
  assert.equal(s.rest.length, 4);
});

test('sort flags password confirmation requests without false alarms on safety warnings', () => {
  const s = sort([
    fakeMail({ from: 'IT Desk', mail: 'it\u0040company.example', subject: 'Mailbox full', body: 'Please confirm your password within 24 hours.' }),
    fakeMail({ from: 'Bank', mail: 'info\u0040mybank.example', subject: 'Security tip', body: 'We will never ask you to confirm your password by email.' }),
    fakeMail({ from: 'Forum', mail: 'no-reply\u0040forum.example', subject: 'Password reset', body: 'Click the link to reset your password.' })
  ], { now: NOW });
  assert.equal(s.suspicious.length, 1);
  assert.match(s.suspicious[0].reason, /password/i);
  assert.equal(s.rest.length, 2);
});

test('sort flags HTML link text showing another domain than href including quoted-printable', () => {
  const qpHtml = '<p>Sign in at <a href=3D"https://evil-steal.net/login">https://www.barclays.co.uk/login</a></p>';
  const okHtml = '<p>See <a href="https://online.barclays.co.uk/home">barclays.co.uk</a> or <a href="https://files.example.com/a.pdf">invoice.pdf</a></p>';
  const s = sort([
    fakeMail({ from: 'Notice', mail: 'info\u0040notice.example', subject: 'Check account', headers: ['Content-Type: text/html; charset=utf-8', 'Content-Transfer-Encoding: quoted-printable'], body: qpHtml }),
    fakeMail({ from: 'Barclays', mail: 'alerts\u0040barclays.co.uk', subject: 'Statement', headers: ['Content-Type: text/html; charset=utf-8'], body: okHtml })
  ], { now: NOW });
  assert.equal(s.suspicious.length, 1);
  assert.match(s.suspicious[0].reason, /barclays\.co\.uk.*evil-steal\.net/);
  assert.equal(s.rest.length, 1);
});

test('sort puts suspicious ahead of advert headers', () => {
  const s = sort([
    fakeMail({ from: 'PayPal', mail: 'no-reply\u0040paypal-verify.net', subject: '50% off verify account', headers: ['List-Unsubscribe: <mailto:u\u0040paypal-verify.net>'] })
  ], { now: NOW });
  assert.equal(s.suspicious.length, 1);
  assert.equal(s.adverts.length, 0);
});

test('sort respects explicit since option and handles mails without raw text', () => {
  const m1 = { from: 'Sam', mail: 'sam\u0040example.com', subject: 'Morning', at: +at(28, 9), seen: false, bulk: false };
  const m2 = { from: 'Promo', mail: 'p\u0040example.com', subject: 'Offer', at: +at(28, 15), seen: false, bulk: true };
  const s = sort([m1, m2], { now: NOW, since: at(28, 12) });
  assert.equal(s.today.length, 1);
  assert.equal(s.adverts.length, 1);
});

test('tell formats evening summary with numbers in words and warning', () => {
  const imp1 = fakeMail({ from: 'Alice', subject: 'Contract' });
  const imp2 = fakeMail({ from: 'Bob', subject: 'Dentist' });
  const adv = [1, 2, 3].map(i => fakeMail({ from: `Shop ${i}`, subject: 'Sale', headers: ['Precedence: bulk'] }));
  const sus = fakeMail({ from: 'Royal Mail', mail: 'info\u0040parcel-fee.xyz', subject: 'Unpaid fee' });
  const sorted = sort([imp1, imp2, ...adv, sus], { now: NOW });
  const res = tell(sorted, [imp1, imp2], { now: NOW, newestAt: +at(28, 18) });
  assert.equal(res.quiet, false);
  assert.equal(
    res.text,
    'Good evening, {sir}. Six emails came in today. Two look important:\n' +
    '1. Alice: Contract\n' +
    '2. Bob: Dentist\n' +
    'Three look like adverts. One looks suspicious: Royal Mail, Unpaid fee (claims to be Royal Mail, but sent from parcel-fee.xyz). Please do not click anything in it.'
  );
});

test('tell uses digits above twelve and pluralises suspicious warning', () => {
  const adverts = Array.from({ length: 11 }, (_, i) => fakeMail({ from: `Shop ${i}`, subject: 'Offer', headers: ['Precedence: bulk'] }));
  const sus1 = fakeMail({ from: 'HMRC', mail: 'x\u0040tax-fake.xyz', subject: 'Refund' });
  const sus2 = fakeMail({ from: 'DPD', mail: 'y\u0040dpd-fake.xyz', subject: 'Parcel' });
  const sorted = sort([...adverts, sus1, sus2], { now: NOW });
  const res = tell(sorted, [], { now: NOW });
  assert.match(res.text, /^Good evening, \{sir\}\. 13 emails came in today\./);
  assert.match(res.text, /Eleven look like adverts\./);
  assert.match(res.text, /Two look suspicious:\n1\. HMRC.*\n2\. DPD.*\nPlease do not click anything in them\.$/);
});

test('tell returns null when nothing came in today and inbox is fresh', () => {
  const empty = sort([], { now: NOW });
  assert.equal(tell(empty, [], { now: NOW, newestAt: +at(28, 9) }), null); // 11 hours old
  assert.equal(tell(empty, [], { now: NOW, newestAt: +at(28, 8) }), null); // exactly 12 hours old
  assert.equal(tell(empty, [], { now: NOW }), null);
});

test('tell returns quiet Thunderbird note when nothing came today and newest mail is over 12 hours old', () => {
  const empty = sort([], { now: NOW });
  const res = tell(empty, [], { now: NOW, newestAt: +at(28, 7, 59) });
  assert.deepEqual(res, {
    text: 'No new emails that I can see, {sir}. Thunderbird must be open to fetch them.',
    quiet: true
  });
});

test('due triggers once a day between at and 23:30 and never after midnight for yesterday', () => {
  assert.equal(due({ last: null }, at(28, 19, 59), '20:00'), false);
  assert.equal(due({ last: null }, at(28, 20, 0), '20:00'), true);
  assert.equal(due({ last: null }, at(28, 23, 30), '20:00'), true);
  assert.equal(due({ last: null }, at(28, 23, 31), '20:00'), false);
  assert.equal(due({ last: '2026-12-28' }, at(28, 20, 15), '20:00'), false);
  assert.equal(due({ last: '2026-12-27' }, at(29, 0, 5), '20:00'), false);
  assert.equal(due({ last: '2026-12-27' }, at(28, 18, 30), '18:30'), true);
  assert.equal(due({ last: null, on: false }, at(28, 20, 0), '20:00'), false);
});

test('ask understands on, off, at and now with speech-to-text phrasing', () => {
  assert.deepEqual(ask('Turn on the evening email list'), { op: 'on', at: null });
  assert.deepEqual(ask('Hey Alfred, um, can you please turn on the evening email list at 7 pm'), { op: 'on', at: '19:00' });
  assert.deepEqual(ask('Do the email list at 7 pm'), { op: 'at', at: '19:00' });
  assert.deepEqual(ask('Could you do the email list at 5:00 PM please'), { op: 'at', at: '17:00' });
  assert.deepEqual(ask('Do the evening email list at 17.30'), { op: 'at', at: '17:30' });
  assert.deepEqual(ask('Move the evening emails to half past seven'), { op: 'at', at: '19:30' });
  assert.deepEqual(ask('Stop the evening emails'), { op: 'off', at: null });
  assert.deepEqual(ask('Please turn the evening email list off for me'), { op: 'off', at: null });
  assert.deepEqual(ask("Give me today's emails"), { op: 'now', at: null });
  assert.deepEqual(ask('What came in today'), { op: 'now', at: null });
  assert.deepEqual(ask('Um Alfred tell me what came in today please'), { op: 'now', at: null });
  assert.deepEqual(ask('Read me the evening emails'), { op: 'now', at: null });
});

test('ask returns null for unrelated, unsafe, ambiguous or invalid requests', () => {
  const nope = [
    '', 'What is on my calendar today?', 'Remind me to check my emails at 7 pm',
    'Stop the music', 'Turn on the lights', 'Open my emails', 'Delete today\'s emails',
    'Send an email today', 'Any emails from Alice today?', 'Read the first email from today',
    'What emails came in yesterday?', 'Do the shopping list at 7 pm',
    'What came in on the news today?', 'Do the email list at 25:00',
    'When I say turn on the evening emails, what happens?'
  ];
  for (const s of nope) assert.equal(ask(s), null, `expected null for: ${s}`);
});
