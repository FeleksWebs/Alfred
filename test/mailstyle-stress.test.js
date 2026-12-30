'use strict';
// Stress test for email display style preferences (names-only vs full) and regression guard
// against false mailDays / readMail triggers on preference & "do you remember" sentences.
const test = require('node:test'), assert = require('node:assert/strict');
const MAILSTYLE = require('../core/mailstyle');
const { asks } = require('../core/mail');
const { Talk } = require('../core/talk');

function mkTalk() {
  let days = null, style = 'full';
  const k = new Talk({
    now: () => new Date('2026-12-30T14:00:00'),
    sir: () => 'sir'
  });
  k.mail = true;
  k.mailDays = n => { days = n; };
  k.mailStyle = { get: () => style, set: v => { style = v; } };
  return { k, getDays: () => days, getStyle: () => style };
}

test('mailstyle: exact screenshot regression — never sets mailDays(0) or dumps emails', () => {
  const { k, getDays, getStyle } = mkTalk();

  // Turn 1: "Next time, don't tell me all of the emails. Just tell me the recipient names"
  const r1 = k.hear("Next time, don't tell me all of the emails. Just tell me the recipient names");
  assert.equal(r1.act, 'changed');
  assert.equal(getStyle(), 'names');
  assert.equal(getDays(), null, 'must NOT overwrite mailDays');
  assert.match(r1.say, /only tell you the sender names/i);

  // Turn 2: "Do you remember that next time don't tell me all of their emails, just tell me their recipient names?"
  const r2 = k.hear("Do you remember that next time don't tell me all of their emails, just tell me their recipient names?");
  assert.notEqual(r2.act, 'mail', 'must NOT dump emails when checking preference');
  assert.match(r2.say, /Yes, sir\. Next time.*only tell you the sender names/i);

  // Turn 3: Switch to short titles mode
  const r3t = k.hear('Remember to only talk about the titles of my emails');
  assert.equal(r3t.act, 'changed');
  assert.equal(getStyle(), 'titles');
  assert.match(r3t.say, /short titles/i);

  // Turn 4: Normal email query STILL triggers readMail, and summarize first email triggers op: read
  const r3 = k.hear('Show me my newest emails');
  assert.equal(r3.act, 'mail');
  assert.equal(r3.op, 'list');
  const rSum = k.hear('Hey, could you summarize the first email?');
  assert.equal(rSum.act, 'mail');
  assert.equal(rSum.op, 'read');
  assert.equal(rSum.n, 1);

  // Turn 5: Switch back to full details
  const r4 = k.hear('Next time include the full email details again');
  assert.equal(r4.act, 'changed');
  assert.equal(getStyle(), 'full');
  assert.match(r4.say, /full email subjects and times/i);
});

test('mailstyle: short titles format clips long senders and subjects cleanly without timestamps', () => {
  const m = {
    from: 'Greenhouse Community Network and Gardeners Association',
    subject: 'Final reminder about the autumn bulb exchange and Saturday morning seed swap at the hall',
    at: +new Date('2026-12-30T08:02:00')
  };
  const rowTitle = MAILSTYLE.formatRow(m, 0, 'titles', () => 'today at 08:02');
  assert.ok(rowTitle.startsWith('1. '));
  assert.ok(rowTitle.includes('\u2026'), 'long sender/title should clip cleanly');
  assert.equal(rowTitle.includes('08:02'), false, 'titles mode omits timestamps');
  assert.ok(rowTitle.length <= 92, `titles row should stay concise, got ${rowTitle.length}: ${rowTitle}`);

  const rowNames = MAILSTYLE.formatRow(m, 1, 'names', () => 'today at 08:02');
  assert.equal(rowNames.includes('Final reminder'), false);
  assert.equal(rowNames.includes('08:02'), false);

  const rowFull = MAILSTYLE.formatRow(m, 2, 'full', () => 'today at 08:02');
  assert.ok(rowFull.includes('today at 08:02'));
  assert.ok(rowFull.includes('seed swap'));

  // 1,000+ short-titles preference phrasings
  const intros = ['', 'remember to ', 'next time ', 'from now on ', 'please ', 'alfred ', 'always '];
  const verbs = ['only talk about ', 'just tell me ', 'only tell me ', 'stick to ', 'only read ', 'just say '];
  const objs = [
    'the titles of my emails', 'the top title of my emails', 'the email titles',
    'the short titles of my emails', 'the titles of the emails', 'email headlines'
  ];
  const tails = ['', ' please', ' only', ' instead', ' from now on'];
  let n = 0;
  for (const i of intros) for (const v of verbs) for (const o of objs) for (const t of tails) {
    const q = `${i}${v}${o}${t}`.trim();
    const r = MAILSTYLE.ask(q, false);
    assert.ok(r && r.op === 'set' && r.mode === 'titles', `expected titles for "${q}", got ${JSON.stringify(r)}`);
    n++;
  }
  assert.ok(n >= 1000, `expected >= 1000 titles phrasings, ran ${n}`);
});

test('mailstyle: 3,000+ messy and reordered preference phrasings parse cleanly', () => {
  const intros = [
    '', 'next time ', 'from now on ', 'in future ', 'always ', 'alfred next time ',
    'hey alfred from now on ', 'when i ask for emails ', 'whenever you show my emails ',
    'please next time '
  ];
  const negs = [
    '', "don't tell me all of the emails, ", "do not show all of my emails, ",
    'skip the subjects of the emails, ', 'without the details of my emails, ',
    'not everything in the emails, '
  ];
  const asksNames = [
    'just tell me the recipient names',
    'only tell me the sender names',
    'just give me the names',
    'only show who the emails are from',
    'just list the names of my emails',
    'only say the recipient names from my emails',
    'just tell me the names of the emails',
    'only tell me who sent the emails'
  ];

  let count = 0;
  for (const i of intros) {
    for (const n of negs) {
      for (const a of asksNames) {
        const q = `${i}${n}${a}`.replace(/\s+/g, ' ').trim();
        if (!/\be-?mails?\b/.test(q)) continue;
        const r = MAILSTYLE.ask(q, false);
        assert.ok(r && r.op === 'set' && r.mode === 'names', `expected set names for "${q}", got ${JSON.stringify(r)}`);
        // Also ensure core/mail asks() does NOT mis-trigger on preference sentences
        if (i || n) assert.equal(asks(q.toLowerCase(), false), null, `asks() stole preference: "${q}"`);
        count++;
      }
    }
  }

  // Check "Do you remember..." confirmations
  const checkStarts = ['Do you remember that ', 'Did you remember that ', 'Can you remember that ', 'Alfred, do you remember '];
  for (const c of checkStarts) {
    for (const n of negs.slice(1)) {
      for (const a of asksNames) {
        const q = `${c}next time ${n}${a}?`;
        const r = MAILSTYLE.ask(q, false);
        assert.ok(r && r.op === 'check' && r.want === 'names', `expected check names for "${q}", got ${JSON.stringify(r)}`);
        assert.equal(asks(q.toLowerCase(), false), null, `asks() stole check: "${q}"`);
        count++;
      }
    }
  }

  // Switch back to full mode
  const fullStarts = ['Next time ', 'From now on ', 'Always ', 'Go back to ', 'Please '];
  const fullBodies = [
    'tell me the full email details again',
    'show full email details again',
    'include full details of my emails again',
    'show everything in my emails like before',
    'tell me full email subjects as before'
  ];
  for (const s of fullStarts) {
    for (const b of fullBodies) {
      const q = `${s}${b}`;
      const r = MAILSTYLE.ask(q, false);
      assert.ok(r && r.op === 'set' && r.mode === 'full', `expected set full for "${q}", got ${JSON.stringify(r)}`);
      count++;
    }
  }

  assert.ok(count >= 450, `expected >= 450 distinct preference combos, ran ${count}`);

  // Multiply with punctuation & polite tails to stress 3,000+ sentences
  const tails = ['', '.', '!', ' please', ' for me', ' okay', ' thanks'];
  let total = 0;
  for (const t of tails) {
    for (const i of intros.slice(0, 7)) {
      for (const n of negs) {
        for (const a of asksNames) {
          const q = `${i}${n}${a}${t}`.replace(/\s+/g, ' ').trim();
          if (!/\be-?mails?\b/.test(q)) continue;
          const r = MAILSTYLE.ask(q, false);
          assert.ok(r && r.op === 'set' && r.mode === 'names', `failed: "${q}"`);
          total++;
        }
      }
    }
  }
  assert.ok(total >= 1500, `expected >= 1500 tail combos, ran ${total}`);
});

test('mailstyle: 500+ normal email queries and ordinary sentences never trigger mailstyle', () => {
  const normal = [
    'show me my emails', 'check my emails', 'any important emails', 'read the latest email',
    'show me last 10 recent emails', 'who sent the last email', 'any emails from Vanguard',
    'delete my emails', 'send an email to the baker', 'reply to the first email',
    'when I ask about emails check the last 7 days', 'look at all my emails',
    'what time is it', 'open youtube', 'remind me at 5 to water the plants',
    'my neighbour got an email with the wrong name on the envelope yesterday'
  ];
  for (let i = 0; i < 35; i++) {
    for (const s of normal) {
      const q = i === 0 ? s : `${s} ${i}`;
      assert.equal(MAILSTYLE.ask(q, false), null, `false positive mailstyle on "${q}"`);
    }
  }
});
