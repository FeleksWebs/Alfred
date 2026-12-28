'use strict';
// Found by Gemini's review on 28 December 2026
const test = require('node:test');
test('memories about the user stay', () => {
const assert = require('assert');
const { taskForAI } = require('../core/asked');

for (const s of [
  'I buy coffee for the team on Fridays',
  'I lead the budget for my team',
  'I do freelance work for AI startups',
  'My friend works for the builders down the road',
  'I want you to keep answers short',
  'Remember that you should stretch after choir',
  'Fix the ring on my key chain',
  'Look into mortgage options',
  'Update your passport before June',
  'Fix the button on my coat',
  'Update the project timeline'
]) assert.strictEqual(taskForAI(s), false, 'false positive: ' + s);

for (const s of [
  'I want Alfred to support dark mode',
  'You should be able to summarise PDFs',
  'For later updates: read PDFs',
  'Tell the AI team to fix the chat box',
  'For the builders: add dark mode',
  'Fix your ring flicker',
  'Redesign the UI'
]) assert.strictEqual(taskForAI(s), true, 'false negative: ' + s);
});
test('his own lists stay his', () => {
const assert = require('assert');
const { forBuilders, wrongList } = require('../core/asked');

for (const s of [
  'Add new headphones to my wish list',
  'Add camping trip to my ideas list',
  'Put the Q3 numbers in the update',
  'Give the keys to the builders',
  'Send the contract to Claude'
]) {
  assert.strictEqual(forBuilders(s), null, 'forBuilders false positive: ' + s);
  assert.strictEqual(wrongList(s), null, 'wrongList false positive: ' + s);
}

assert.strictEqual(forBuilders('Add summarise files to the later updates'), 'summarise files');
assert.strictEqual(forBuilders('Put this on the AI list: read PDFs'), 'read PDFs');
assert.strictEqual(forBuilders('Add dark mode to your wish list'), 'dark mode');
assert.deepStrictEqual(wrongList('Move that job to the AI list'), { which: '' });
assert.deepStrictEqual(wrongList("That's for the builders, not my to-do list"), { which: '' });
assert.deepStrictEqual(wrongList('Move buy milk from my to-do list to the AI list'), { which: 'buy milk' });
});
