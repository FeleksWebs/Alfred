'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const worked = require('../core/worked');
const { Questions } = require('../core/questions');

test('worked.card builds structured update card with FIX / NEW / UI tags and collapsible details', () => {
  const c = worked.card(
    '- Fixed deleting reminders shown in your calendar pop-up: supports confirmation and undo\n' +
    '- Added automatic voice speed fallback: steps down to faster model when sluggish\n' +
    '- Replaced white Windows titlebars on Memories and Settings with dark frameless header bar',
    '0.59.32'
  );
  assert.equal(c.type, 'update');
  assert.equal(c.version, 'v0.59.32');
  assert.equal(c.items.length, 3);
  assert.equal(c.items[0].tag, 'FIX');
  assert.equal(c.items[0].title, 'Fixed deleting reminders shown in your calendar pop-up');
  assert.equal(c.items[0].detail, 'supports confirmation and undo');
  assert.equal(c.items[1].tag, 'NEW');
  assert.equal(c.items[2].tag, 'UI');

  const empty = worked.card('', '');
  assert.equal(empty.type, 'update');
  assert.equal(empty.items.length, 1);
});

test('Questions passes optional card and custom choices through tick() without changing answer flow', () => {
  const q = new Questions(() => 1000);
  let answered = null;
  const ucard = worked.card('- Fixed voice speed', '0.59.32');
  q.ask('Update ready.', y => { answered = y; return y ? 'Restarting.' : 'Later.'; }, true, { card: ucard, choices: [] });
  const shown = q.tick(false);
  assert.equal(shown.text, 'Update ready.');
  assert.deepEqual(shown.card, ucard);
  assert.deepEqual(shown.choices, []);

  const res = q.answer('Yes');
  assert.equal(answered, true);
  assert.equal(res.say, 'Restarting.');
});

test('ui/chat.js renders update release card safely with plain DOM and Restart now / Later buttons', () => {
  const js = fs.readFileSync(path.join(__dirname, '..', 'ui', 'chat.js'), 'utf8');
  const html = fs.readFileSync(path.join(__dirname, '..', 'ui', 'chat.html'), 'utf8');
  assert.match(js, /if \(c\.type === 'update'\)/);
  assert.match(js, /Restart now/);
  assert.match(js, /Show details/);
  assert.match(html, /\.uc\{/);
  assert.match(html, /\.uct\.FIX/);
});
