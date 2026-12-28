'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), os = require('os'), path = require('path');
const { Brain, findHistory } = require('../core/brain'), { Talk } = require('../core/talk'), { Reminders } = require('../core/reminders'), { Todo } = require('../core/todo'), { Store } = require('../core/store'), { asks } = require('../core/mail');

const enc = new TextEncoder(), stream = text => (async function* () { yield enc.encode(JSON.stringify({ message: { role: 'assistant', content: text } }) + '\n'); })();
const fakeBrain = answers => {
  const sent = [];
  const b = new Brain({
    start: false,
    get: async (u, q) => {
      if (u.endsWith('/api/tags')) return { ok: true, json: async () => ({ models: [{ name: 'qwen3.5:9b' }] }) };
      if (u.endsWith('/api/version')) return { ok: true };
      sent.push(JSON.parse(q.body));
      return { ok: true, body: stream(answers.shift() || 'Yes, sir.') };
    }
  });
  return { b, sent };
};

test('plain-code and email turns stay in local AI memory for follow-ups', async () => {
  const { b, sent } = fakeBrain(['You were looking at the email from Zoe about Thursday, sir.']);
  await b.ready();
  b.note('user', 'Any important emails?');
  b.note('assistant', '[Email list, info only] One looks important, sir.\n1. Zoe: Meeting plan, today at 09:00');
  b.note('user', '(something private, not kept)');
  b.note('user', 'Add milk to my list');
  b.note('assistant', 'Added to your list, sir.');
  await b.ask('What was that email about?', { name: 'sir' });
  const msgs = sent[0].messages;
  assert.ok(msgs.some(m => m.role === 'user' && m.content === 'Any important emails?'));
  assert.ok(msgs.some(m => m.role === 'assistant' && m.content.includes('Zoe: Meeting plan')));
  assert.ok(msgs.some(m => m.role === 'assistant' && m.content === 'Added to your list, sir.'));
  assert.ok(msgs.every(m => !m.content.includes('something private')));
});

test('brain.seed restores recent conversation after a restart', () => {
  const b = new Brain({ start: false });
  b.seed([
    ['Good morning, sir.', 0],
    ['Add bread to my list', 1],
    ['Added to your list, sir.', 0],
    ['(something private, not kept)', 1],
    ['I shall not keep passwords, sir.', 0],
    ['What time is it?', 1],
    ['It is 13:05, sir.', 0],
    ['Trailing unanswered line', 1],
  ]);
  assert.equal(b.talk[0].role, 'user');
  assert.equal(b.talk[0].content, 'Add bread to my list');
  assert.equal(b.talk.at(-1).role, 'assistant');
  assert.equal(b.talk.at(-1).content, 'It is 13:05, sir.');
  assert.ok(b.talk.every(m => !m.content.includes('something private')));
});

test('instant repeat of the last reply, while topic-specific recalls go to the AI', () => {
  let last = 'One looks important, sir. 1. Zoe: Meeting plan, today at 09:00.';
  const k = new Talk({ lastSay: () => last });
  for (const q of [
    'Can you tell me again what you said?',
    'Tell me again what you said',
    'What did you just say?',
    'Say that again',
    'Repeat that',
    'Repeat what you just said',
    'Come again?',
  ]) {
    const r = k.hear(q);
    assert.equal(r.act, 'repeat', q);
    assert.equal(r.say, last, q);
  }
  // Topic-specific follow-up should NOT blindly repeat the last unrelated line
  assert.equal(k.hear('Can you tell me again what you said about the boiler?').unknown, true);
  assert.equal(k.hear('Do you remember in this previous conversation we talked about the boiler?').unknown, true);
  last = '';
  assert.match(k.hear('Say that again').say, /not said anything yet/);
});

test('older chat history is recalled when asked, without triggering reminder/fact saving', async () => {
  const log = [
    ['My boiler pressure keeps dropping to 0.5 bar', 1],
    ['Low boiler pressure often means a small leak or bleeding a radiator, sir.', 0],
    ['(something private, not kept)', 1],
    ['I will not store passwords, sir.', 0],
  ];
  for (let i = 0; i < 16; i++) {
    log.push([`Unrelated question ${i}`, 1], [`Unrelated answer ${i}`, 0]);
  }
  const hit = findHistory(log, 'Do you remember in this previous conversation we talked about the boiler?', { skip: 12 });
  assert.equal(hit.length, 1);
  assert.match(hit[0], /boiler pressure/i);
  assert.doesNotMatch(hit.join(' '), /something private/);

  // General recall without a specific topic pulls recent older turns
  const general = findHistory(log, 'What did we talk about earlier?', { skip: 12 });
  assert.ok(general.length >= 2);
  // Non-recall prompt returns nothing so normal chats stay lean
  assert.deepEqual(findHistory(log, 'How do I boil an egg?', { skip: 12 }), []);

  // Asking "Do you remember we talked about..." must NOT invoke the reminder/fact sorter
  const { b, sent } = fakeBrain(['Yes, sir, we discussed your boiler pressure dropping to 0.5 bar.']);
  await b.ready();
  const r = await b.ask('Do you remember in this previous conversation we talked about the boiler?', { name: 'sir', history: hit });
  assert.equal(sent.length, 1, 'must go straight to chat, not SORTER');
  assert.match(sent[0].messages.at(-1).content, /From earlier in this conversation.*boiler pressure/i);
  assert.match(r.text, /boiler/i);
});

test('email follow-ups after viewing emails work even when Whisper hears "red" for "read"', () => {
  const now = new Date(2026, 11, 28, 13, 8);
  const s = new Store(fs.mkdtempSync(path.join(os.tmpdir(), 'hist-')));
  const rem = new Reminders(s, () => +now);
  const k = new Talk({ reminders: rem, todo: new Todo(s), now: () => now });
  k.mail = true;
  k.mailAt = +now - 20_000; // checked emails 20s ago

  for (const q of [
    'Mark both of them as red',
    "No, I mean, I have read... Can you mark them as red, that I've read through them?",
    'Mark them as unread',
    'Archive both of them',
  ]) {
    const r = k.hear(q);
    assert.match(r.say, /only read your emails/i, q);
    assert.match(r.say, /never delete, move or mark/i, q);
  }
  for (const q of ['Reply to the first one', 'Forward them']) {
    assert.match(k.hear(q).say, /never send emails/i, q);
  }
  // Outside recent email context, "mark it as red" should not be hijacked as mail
  assert.equal(asks('mark both of them as red', false), null);
  // Deleting a reminder right after checking emails must still target reminders
  k.hear('Remind me to call Tom at 15:00');
  assert.match(k.hear('Delete the first one').say, /Removed, sir: call Tom/i);
});

test('meta-questions and formatting instructions about emails never dump the inbox, while summarize/expand and Okay stop work', async () => {
  const now = new Date(2026, 11, 28, 13, 21);
  let prevMe = 'Mostly the email answers. If I say to summarize, make it short. If I tell you to expand, expand it with bullet points';
  const k = new Talk({ now: () => now, lastMe: () => prevMe });
  k.mail = true;
  k.mailAt = +now - 10_000;

  // Must NOT trigger email listing
  assert.equal(k.hear('Mostly the email answers. If I say to summarize, make it short. If I tell you to expand, expand it with bullet points').unknown, true);
  assert.equal(k.hear('What did I tell you about the emails?').unknown, true);

  // Instant exact recall of the user's previous message
  const rMe = k.hear('What was the last thing I said?');
  assert.equal(rMe.act, 'repeat');
  assert.match(rMe.say, /Mostly the email answers/);

  // Short summarize vs bullet-point expand on emails
  assert.deepEqual(k.hear('Summarize the first email'), { say: '', act: 'mail', op: 'read', n: 1, who: null, style: 'short' });
  assert.deepEqual(k.hear('Summarize the first'), { say: '', act: 'mail', op: 'read', n: 1, style: 'short' });
  assert.deepEqual(k.hear('Expand it'), { say: '', act: 'mail', op: 'read', n: 0, style: 'expand' });
  assert.deepEqual(k.hear('Expand on that'), { say: '', act: 'mail', op: 'read', n: 0, style: 'expand' });
  assert.deepEqual(k.hear('Expand the second email'), { say: '', act: 'mail', op: 'read', n: 2, who: null, style: 'expand' });

  // "Okay, stop" must actually stop, not say "Very good, sir."
  const rStop = k.hear('Okay, stop');
  assert.equal(rStop.act, 'stop');
  assert.equal(rStop.say, 'Stopped, sir.');

  // digest() switches system instructions between short summary and bullet-point expand
  const { b, sent } = fakeBrain(['Short one-sentence summary.', '- Point one\n- Point two']);
  await b.ready();
  await b.digest({ from: 'Bob', mail: 'bob' + '@' + 'x.example', subject: 'Plan' }, 'Full body text', { style: 'short' });
  await b.digest({ from: 'Bob', mail: 'bob' + '@' + 'x.example', subject: 'Plan' }, 'Full body text', { style: 'expand' });
  assert.match(sent[0].messages[0].content, /one or two short sentences/i);
  assert.match(sent[1].messages[0].content, /bullet points/i);
});

