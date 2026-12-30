"use strict";

const test = require('node:test');
const assert = require('node:assert/strict');
const { ask } = require('../core/arrange');
const { say } = require('../core/arrangesay');

const SHOULD_WORK = [
  ['Uh throw Excel over to the left display', ['window']],
  ['Shove Discord onto the side display for me', ['window']],
  ['Put my notes app in the left monitor', ['window']],
  ['Take this window and move it to right screen', ['window']],
  ['Send the chat window over to the left display', ['window']],
  ['Make VS Code take the left side', ['size']],
  ['Put the browser into the left half of this screen', ['size']],
  ['Half screen on the right for the terminal', ['size']],
  ['Blow up Excel to full screen', ['size']],
  ['Expand VS Code to fill the whole screen', ['size']],
  ['Full screen the PDF reader', ['size']],
  ['Make full size the PowerPoint window', ['size']],
  ['Stretch Outlook across the entire monitor', ['size']],
  ['Put Slack away for now', ['size']],
  ['Tuck Discord out of the way', ['size']],
  ['Minimize this window right now', ['size']],
  ['Get Teams off my screen, just minimize it', ['size']],
  ['Put away Notepad, I do not need it right now', ['size']],
  ['Put Word together with Excel in split view', ['pair']],
  ['Put mail on one side and calendar app on the other side', ['pair']],
  ['Side by side Chrome and Discord please', ['pair']],
  ['Can you pair the spreadsheet with the browser on this screen', ['pair']],
  ['Put these two windows next to each other, browser left and notes right', ['pair']],
  ['Split monitor one between Word and the PDF viewer', ['pair']],
  ['Put Edge and File Explorer side by side', ['pair']],
  ['Make Chrome and Notepad share the screen half and half', ['pair']],
  ['Open File Explorer on the left screen', ['open']],
  ['Open Settings on the primary monitor', ['open']],
  ['Run some rock music on the extra monitor', ['music']],
  ['Move audio output back to the monitor speakers', ['sound']],
  ['Use the USB headset for sound output', ['sound']],
  ['Change output device to the studio headphones', ['sound']],
  ['Flip the audio from speakers to headset', ['sound']],
  ['Switch sound back to the wired headphones', ['sound']],
  ['Make the desktop speakers the audio output', ['sound']],
  ['Route all PC sound to the monitor audio', ['sound']],
  ['Move Outlook to the side monitor and split the main screen between Excel and Notepad', ['window', 'pair']],
  ['Push Discord to the left screen and pair VS Code with the terminal', ['window', 'pair']],
  ['Minimize everything and flip audio back to the desk speakers', ['size', 'sound']],
  ['Pair Teams and Excel together and route sound to the USB headset', ['pair', 'sound']],
  ['Pair VS Code with the terminal, start ambient music on monitor two, and change audio output to speakers', ['pair', 'music', 'sound']],
  ['Start Outlook on the side monitor, pair Firefox with Notes on the main screen, and put audio on the speakers', ['open', 'pair', 'sound']],
  ['Send Outlook to screen two, pair terminal with the code editor, and change sound to my speakers', ['window', 'pair', 'sound']]
];

const MUST_STAY_NULL = [
  'put the milk on the left side of the fridge',
  'use less sound in the bedroom',
  'tuck the shirt in',
  'put mail on the list',
  'full screen or window, what is better',
  'change the audio book to the next chapter',
  'move my dentist appointment to next Tuesday',
  'put the team meeting on my calendar',
  'open my calendar for tomorrow morning',
  'move the budget file to the documents folder',
  'put the downloaded pdf in the work folder',
  'open the tax file in the downloads folder',
  'put milk and bread on the shopping list',
  'take a note about the meeting tomorrow',
  'shove the couch onto the moving truck',
  'put the sofa on one side and the table on the other side',
  'put away the dishes, I do not need them right now',
  'take this box and move it to the living room',
  'tuck the chairs out of the way',
  'pair the red wine with the cheese',
  'turn the volume up on the desk speakers',
  'pair my bluetooth headphones with the phone',
  'Alfred, move over to the left',
  'open your settings and check your voice',
  'which monitor is VS Code on right now?'
];

test('rewrites clumsy spoken requests into valid arrange steps', () => {
  for (const [line, expectedKinds] of SHOULD_WORK) {
    const rewritten = say(line);
    const res = ask(rewritten);
    assert.ok(res, `expected steps for: "${line}" (rewritten: "${rewritten}")`);
    assert.equal(res.steps.length, expectedKinds.length, `wrong step count for: "${line}"`);
    assert.deepEqual(
      res.steps.map((s) => s.do),
      expectedKinds,
      `wrong step kinds for: "${line}" (rewritten: "${rewritten}")`
    );
  }
});

test('never turns questions or unrelated sentences into arrange commands', () => {
  assert.equal(MUST_STAY_NULL.length, 25);
  for (const line of MUST_STAY_NULL) {
    const rewritten = say(line);
    const res = ask(rewritten);
    assert.equal(res, null, `expected null for: "${line}" (rewritten: "${rewritten}")`);
  }
});

test('returns unmatched or non-string input unchanged', () => {
  assert.equal(say(null), null);
  assert.equal(say(''), '');
  assert.equal(say('Good morning Alfred'), 'Good morning Alfred');
});

const { wide } = require('../core/arrangesay');
test('the whole desk in one go', () => {
  const steps = t => { const z = wide(t), r = ask(z) || ask(say(z)); return r && r.steps.map(s => `${s.do} ${s.what?.name || ''}>${s.to || s.how}`); }, want = ['music >tv', 'window discord>middle', 'window garden project>right'];
  for (const t of ['Can you put music on my main screen, the TV screen? Put my discord on my second monitor, on the middle, and put my garden project on the right side', 'put some music on the TV, my discord in the middle and my garden project on the right']) assert.deepStrictEqual(steps(t), want, t);
  assert.deepStrictEqual(steps('put discord on the right and notes on the left'), ['size discord>right', 'size notes>left']);
  for (const t of ['put milk on the list, eggs too and bread', 'my desk stands in the middle, on the right side is a window']) assert.equal(steps(t), null, t);
});
