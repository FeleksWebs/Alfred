'use strict';
// Stress test for mid-sentence speech-to-text restarts ("...") and TV/monitor questions.
// All sentences here are invented examples.
const test = require('node:test');
const assert = require('node:assert/strict');
const LISTEN = require('../core/listen');
const MISSED = require('../core/missed');
const { Talk } = require('../core/talk');

const makeTalk = (tvAt = null) => {
  const k = new Talk({
    lastSay: () => '',
    lastMe: () => '',
    todo: { open: [], d: { items: [] } },
    reminders: { list: () => [], d: { items: [] } }
  });
  k.screens = true;
  k.whereIs = key => (key === 'sides' ? ['left', 'middle', 'right'] : tvAt);
  return k;
};

test('cutRestart strips abandoned half-sentences before ellipses across varied phrasing', () => {
  const heads = [
    'Could you move to my',
    'Can you open the',
    'Please put it on',
    'Move to the left',
    'Switch over to screen two',
    'Slide to the',
    'Jump to my',
    'Check the calendar for',
    'Go back to the',
    'Bring up my'
  ];
  const corrs = ['', 'actually, ', 'sorry, ', 'wait, ', 'no, ', 'i mean, ', 'wait no, '];
  const tails = [
    'do you know which of my monitors is the TV?',
    'which monitor is the television?',
    'can you tell me where my TV is?',
    'where is the telly?',
    'do you know which display is my TV?'
  ];
  let checked = 0;
  for (const h of heads) {
    for (const c of corrs) {
      for (const t of tails) {
        const sep = checked % 3 === 0 ? '\u2026 ' : '... ';
        const q = `${h}${sep}${c}${t}`;
        const cut = LISTEN.cutRestart(q);
        if (c || /^(?:do you know|can you)/i.test(t) || /\b(?:my|the|on|for)$/.test(h)) {
          assert.ok(!cut.toLowerCase().startsWith(h.toLowerCase().slice(0, 10)) || h.toLowerCase() === 'check the calendar for' && !cut.includes('...'), q + ' -> ' + cut);
          assert.equal(MISSED.kind(q), 'where', `expected where for: ${q} (cut=${cut})`);
        }
        checked++;
      }
    }
  }
  assert.ok(checked >= 350);
});

test('cutRestart keeps pause continuations, quotes, reported speech, and negations safe', () => {
  const keep = [
    'Remind me... to buy apples',
    'Open... Firefox',
    'Can you open... Blender',
    'I think... maybe we should go for a walk',
    'Remind me... when the bus arrives',
    'Show me... what is on my schedule',
    'Tell me... who rang earlier',
    'Can you check... where the receipt went',
    'Remember to ring the... bakery at noon',
    'My neighbour said... could you move the bench?',
    'She asked... can you tell me the time?',
    'He wrote... which monitor is the TV?',
    '"Could you move to the... which monitor is the TV?"',
    "Don't move to the left... maybe later",
    'Never delete the... old notes folder',
    "Don't open the... browser yet"
  ];
  for (const s of keep) {
    assert.equal(LISTEN.cutRestart(s), s, `should stay intact: ${s}`);
  }
});

test('ordinary chat with ellipses causes zero false monitor actions or TV prompts', () => {
  const k = makeTalk(null);
  const chat = [
    'I was reading... what a lovely chapter',
    'Well... maybe tomorrow will be sunny',
    'Do you think... cats prefer warm chairs?',
    'I wonder... what is on TV tonight?',
    'Honestly... which television show should I watch?',
    'My cousin asked... can you pass the salt?',
    'She told me... do you know which monitor is the TV?',
    'I ticked the box... no, wait, I mean on the paper form',
    'It is raining... where is my umbrella?',
    'Hmm... how many spoons of flour do I need?'
  ];
  for (const q of chat) {
    const r = k.hear(q);
    assert.notEqual(r.act, 'move', `false move on: ${q}`);
    assert.notEqual(r.act, 'desk', `false desk on: ${q}`);
    assert.doesNotMatch(r.say || '', /which one is your TV/i, `false TV prompt on: ${q}`);
  }
});

test('Talk handles interrupted restart to TV question without executing abandoned move', () => {
  const k = makeTalk(null);
  const r1 = k.hear('Could you move to the left... actually, which monitor is my TV?');
  assert.notEqual(r1.act, 'move');
  assert.match(r1.say, /which one is your TV/i);

  const k2 = makeTalk('on the right');
  const r2 = k2.hear('Could you move to my... Do you know which of my monitors is the TV?');
  assert.match(r2.say, /Your TV is on the right/i);

  const k3 = makeTalk('on the middle');
  const r3 = k3.hear('Go to the left... sorry, tell me where my telly is');
  assert.match(r3.say, /Your TV is on the middle/i);

  const k4 = makeTalk(null);
  const r4 = k4.hear('Open the browser... wait, go back to the television');
  assert.match(r4.say, /which one is your TV/i);

  const k5 = makeTalk(null);
  const r5 = k5.hear('Move to the left... actually no, which monitor is my TV?');
  assert.notEqual(r5.act, 'move');
  assert.match(r5.say, /which one is your TV/i);
});

test('cutRestart handles adversarial repeated dots in linear time', () => {
  const longDots = 'Move to ' + '... '.repeat(80) + 'which monitor is the TV?';
  const t0 = Date.now();
  const out = LISTEN.cutRestart(longDots);
  assert.ok(Date.now() - t0 < 200);
  assert.equal(out, 'which monitor is the TV?');
  assert.equal(LISTEN.cutRestart('a'.repeat(450) + '... do you know which monitor is the TV?').length > 400, true);
});
