'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), { Talk } = require('../core/talk');
const mk = (extra = {}) => {
  const saved = [];
  const k = new Talk({
    jobs: { view: () => [] },
    wishes: { open: [], add: (text, kind) => { const item = { id: saved.length + 1, text, kind }; saved.push(item); return { item, again: false }; }, remove: () => {} },
    keys: (w, n) => { k.pressed = (k.pressed || '') + w + n; },
    opens: x => ({ say: 'Opening ' + x }),
    lastSay: () => 'A long previous answer from Alfred.',
    ...extra,
  });
  k.team = true; k.mail = true; k.finds = true; k.saved = saved;
  k.closes = x => { k.closed = x; return { say: 'Closing ' + x }; };
  return k;
};

test('summarize it rewords last answer without stealing mail or file requests', () => {
  for (const q of ['Summarize it', 'Summarise that', 'Sum it up', 'Sum up that', 'Summarize your last answer']) assert.equal(mk().hear(q).act, 'reword', q);
  for (const q of ['Summarize my emails', 'Summarize this PDF', 'Summarize the meeting tomorrow']) assert.notEqual(mk().hear(q).act, 'reword', q);
  const k = mk(); k.mailAt = Date.now();
  assert.equal(k.hear('Summarize the first one').act, 'mail');
  assert.equal(k.hear('Summarize the last one').act, 'mail');
});

test('volume accepts spoken numbers and keeps media follow-ups intact', () => {
  let k = mk(); assert.equal(k.hear('Decrease the volume by three percent').say, 'A little quieter, sir.'); assert.equal(k.pressed, 'down2');
  k = mk(); assert.equal(k.hear('Set the volume to fifty percent').say, 'The volume is at about 50 percent, sir.'); assert.equal(k.pressed, 'down20down20down10up20up5');
  k = mk(); assert.equal(k.hear('Skip this one').say, 'The next one, sir.'); assert.equal(k.pressed, 'next1');
  for (const q of ['Decrease the price by three percent', 'Decrease the volume by two hundred percent']) { const t = mk(); assert.equal(t.hear(q).unknown, true, q); assert.equal(t.pressed, undefined, q); }
});

test('tell the online AIs saves an idea while ask the online AIs queries team', () => {
  const r = mk().hear("Tell the online AI's that when somebody says, for example, go to another screen, it means Alfred should fly from one screen to the next. So more ways of asking Alfred to move");
  assert.equal(r.act, 'wished');
  assert.equal(mk().hear("Ask the online AI's what the capital of Portugal is").act, 'team');
  assert.equal(mk().hear('Tell the AI team what time it is in Tokyo').act, 'team');
  for (const q of ['Tell me about AI', 'Tell the online shop my parcel is late']) assert.notEqual(mk().hear(q).act, 'wished', q);
});

test('screen move handles misheard vocative after comma and biggest/smallest screen', () => {
  for (const q of ['Go to another screen, Bramble', 'Switch to another screen now, Fred', 'Move to another screen']) { const r = mk().hear(q); assert.equal(r.act, 'move', q); assert.equal(r.to, null, q); }
  for (const [q, to] of [['Move to the biggest screen', 'biggest'], ['Go to the largest monitor', 'biggest'], ['Switch to the smaller display', 'smallest']]) { const r = mk().hear(q); assert.equal(r.act, 'move', q); assert.equal(r.to, to, q); }
  for (const q of ['Go to another screen, no', 'Go to another screen, stop', 'Go to another screen, wait', 'Move to another house, Bramble', 'Move Chrome to the biggest screen', 'Put the game on the biggest monitor']) assert.notEqual(mk().hear(q).act, 'move', q);
});

test('see file in known folder triggers local find without false positives', () => {
  const r1 = mk().hear('See the travel budget on the downloads web folder? On the downloads file explorer');
  assert.equal(r1.act, 'find'); assert.equal(r1.where, 'download'); assert.ok(!r1.ask.words.includes('explorer'));
  const r2 = mk().hear('See travel budget in the downloads folder');
  assert.equal(r2.act, 'find'); assert.equal(r2.where, 'download'); assert.deepEqual(r2.ask.words, ['travel', 'budget']);
  for (const q of ['See you tomorrow', 'See that photo on the wall', 'See the downloads folder on my screen', 'See you on Desktop', 'See my emails']) assert.notEqual(mk().hear(q).act, 'find', q);
});

test('garbled fragments stay unknown and never guess actions', () => {
  for (const q of ['Check my last 4-2', 'Ask about']) { const k = mk(); const r = k.hear(q); assert.equal(r.unknown, true, q); assert.equal(k.closed, undefined, q); }
});
