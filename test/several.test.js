'use strict';
const test = require('node:test'), assert = require('node:assert'), { split } = require('../core/several');
const known = n => /^(?:firefox|discord|steam|notepad)$/i.test(n);
test('several wishes in one sentence', () => {
  for (const [t, n] of [['open Firefox, pause the music and add bread to my shopping list', 3], ['first pause the music, second open Notepad, and third set a timer for 3 minutes', 3], ['what time is it, any new emails, and what\'s on my list', 3], ['close Discord. Open Steam. And set the volume to 40', 3],
    ['add bread, cheese and apples to my shopping list and open YouTube', 2], ['play some jazz, put Discord on the middle monitor and remind me at 9 to stretch', 3], ['could you open Firefox as well as Discord and turn it up a bit', 2], ['remind me at 8 to feed the cat and open YouTube', 2]]) { const l = split(t, known); assert.equal(l?.length, n, `${t} -> ${l}`); }
});
test('one wish stays one', () => {
  for (const t of ['remind me to buy bread and milk at 6', 'remind me to call the plumber and move the box to the left', 'add buy paint and call the bank to my to-do list', 'open Firefox and Discord', 'take a note: the key is under the pot, and the door sticks', 'remind me later to wash the car, put it on the list', 'I like tea and coffee', 'what is the difference between open and close', 'if it rains, open Notepad and pause the music', 'put Firefox and Discord side by side', 'remind me to open the window and pay the rent'])
    assert.equal(split(t, known), null, `${t} -> ${split(t, known)}`);
});
