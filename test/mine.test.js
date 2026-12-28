'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { closeMine } = require('../core/mine'), { screenTalk } = require('../core/screens'), { Talk } = require('../core/talk');
const all = ['memories', 'settings', 'day'], two = ['day', 'memories'];
const which = (l, q) => closeMine(q, l)?.which;
test('closing his own windows by name', () => {
  for (const q of ['Close the settings', 'close your settings', "Hide Alfred's settings", 'Shut the settings tab', 'Quit the settings window please']) assert.deepEqual(which(all, q), ['settings'], q);
  for (const q of ['Close my memories', 'Hide the memory page', 'Close the memories tab']) assert.deepEqual(which(all, q), ['memories'], q);
  for (const q of ['Close my day', 'Hide the calendar', 'Close the day tab', 'Close today']) assert.deepEqual(which(all, q), ['day'], q);
  assert.deepEqual(which(two, 'Close my day and my memories'), two);
});
test('all of them, said in many ways', () => {
  for (const q of ['Close your tabs', 'Close all your tabs', 'Can you close your own tabs?', 'Close all the tabs', 'Close everything you opened', 'Close all of that', 'Close them both', 'Get rid of these windows', 'Clear my screen', 'Tidy up your windows', 'I want you to close your windows', 'Take the windows away', 'Make them go away', 'Clothes your windows', 'Close or your windows', 'Close all you windows', 'Close what you opened', 'Close the popups']) assert.deepEqual(which(two, q), two, q);
});
test('one of them: the newest', () => { for (const q of ['Close it', 'Okay, close it', 'Close that window', "I'm done with this, close it", 'You can close that now', 'Dismiss']) assert.deepEqual(which(two, q), ['memories'], q); });
test('nothing open', () => { assert.match(closeMine('Close all your tabs', []).say, /None/); for (const q of ['Close all the tabs', 'Close it', 'Close the settings', 'Close everything']) assert.equal(closeMine(q, []), null, q); });
test('other things are left alone', () => { for (const q of ['Close YouTube', 'Close the YouTube tab', 'Close this tab', 'Close all browser tabs', 'Close Firefox', 'Close all programs', 'Close the to-do list', 'Close the music', 'Close the door', 'Clear my calendar', 'Remove the memories', 'Clear my memory', 'Delete my memories', 'Turn it off', 'Remove it from the list', 'Clear it', 'Take it off my list', 'Hide your ring', 'Close', 'Hide', 'Make it louder']) assert.equal(closeMine(q, all), null, q); });
test('through his ears', () => { const k = new Talk({}); k.myWindows = () => two; for (const q of ['Alfred, close your tabs please', 'Okay close it', 'Could you close all of your tabs for me?']) assert.equal(k.hear(q).act, 'shutmine', q); assert.equal(k.hear('Can you open your settings?').act, 'settings'); });
test('more ways to talk about screens', () => {
  for (const q of ['Show me monitor numbers again', 'Alfred, show you the monitor numbers again', 'Show the screen numbers again please']) assert.equal(screenTalk(q)?.op, 'show', q);
  assert.deepEqual(screenTalk('And you move to the monitor in between'), { op: 'move', of: 'middle' }); assert.deepEqual(screenTalk('You set number two as your main monitor'), { op: 'main', of: 2 });
  assert.equal(screenTalk('You are on the right one'), null);
});
