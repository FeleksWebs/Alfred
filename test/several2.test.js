'use strict';
// Tests for core/several.js: 60 multi-wish sentences and 40 single-wish sentences that must stay whole.
const test = require('node:test');
const assert = require('node:assert/strict');
const { split, clear } = require('../core/several');

const known = n => /^(?:firefox|chrome|edge|spotify|steam|discord|notepad|calculator|word|excel|powerpoint|vlc|paint|vs code|slack|outlook)$/i.test(n);

const CUT = [
  ['Next song please, plus turn the volume up a bit.', 2],
  ['First open Spotify, then play my workout playlist.', 2],
  ['Mute the sound. Close Discord.', 2],
  ['Set a timer for five minutes after that remind me to check the laundry.', 2],
  ['Pause music turn volume down.', 2],
  ['What is forty five plus seventy eight, and tell me the time.', 2],
  ['Take a note that the meeting moved to Tuesday, also check if I have any new emails.', 2],
  ['Hop over to monitor two. Open File Explorer.', 2],
  ['Close Steam open Notepad.', 2],
  ['Is it going to rain today, oh and do I have any meetings this afternoon?', 2],
  ['Please to open Calculator and tell me how much is twelve times fourteen.', 2],
  ['Turn down the volume little bit, also skip to next track.', 2],
  ['Can you make timer for eight minutes then tell me one funny joke.', 2],
  ['What is weather today outside and what day is today?', 2],
  ['Check my email if Sam wrote me, plus add buy battery to to-do list.', 2],
  ['First you pause the music then you mute the computer.', 2],
  ['Write note that Tom brings the charger, oh and set timer fifteen minutes.', 2],
  ['Open Word move Word to second screen.', 2],
  ['Unmute the sound, then play the next song.', 2],
  ['Go to the main screen, oh and read my latest email.', 2],
  ['Play some jazz set a timer for twenty minutes.', 2],
  ['Lower the volume to twenty percent and open Discord.', 2],
  ['What is twenty five times four, what is the date today, and tell me a joke.', 3],
  ['Close Steam close Discord mute the sound.', 3],
  ['Next song, turn the volume up, after that add apples to my shopping list.', 3],
  ['First pause the music, then turn volume more quiet, then check if I got email from Anna.', 3],
  ['Skip the song turn up volume check my calendar tomorrow.', 3],
  ['How much is eighty plus ninety, also what day is today, after that remind me to call Dad.', 3],
  ['Check unread emails, move Outlook to screen two, then tell me when my next meeting is.', 3],
  ["Tell me a dad joke, calculate seventy two divided by nine, plus tell me today's date.", 3],
  ['Jump to the second monitor open Settings turn the volume up.', 3],
  ['Can you, uh, open Calculator, tell me what is fourteen times twelve, and also check the weather?', 3],
  ['Set a timer for four minutes tell me a joke what is the time.', 3],
  ['Remind me at noon to eat lunch open Chrome move it to the right monitor.', 3],
  ['Next track please turn down the volume remind me to check the oven in ten minutes.', 3],
  ['Am I free Thursday morning, what is the date next Monday, and read my to-do list?', 3],
  ['Open Notepad, take a note that Alex called, and after that close Calculator.', 3],
  ['Open browser, put bread on shopping list, and tell me what time is it.', 3],
  ['Move Chrome to left monitor, come yourself to right monitor, open Calculator.', 3],
  ['Add fix bike to my to-do list, remind me to take out the bins at seven, and check my calendar for Wednesday.', 3],
  ['Close Steam. Close Discord. Mute the sound. Jump over to the left screen.', 4],
  ['Open Calculator, tell me what is fifty times twelve, add pay water bill to my to-do list, oh and tell me a joke.', 4],
  ['Play some jazz set volume to thirty percent move Spotify to monitor two remind me to stretch at six.', 4],
  ['Take a note that the blue bag is in the closet, check if Claire emailed me, open Word, and close Excel.', 4],
  ['Pause music mute volume close Notepad open Calculator.', 4],
  ['How much is ninety plus forty five, what is weather outside, do I have meetings tomorrow, and read my latest email?', 4],
  ['Unmute the sound, set volume to sixty percent, tell me a dad joke, after that tell me what day it is today.', 4],
  ['Open Task Manager, close Steam, lower the volume, and move yourself to the right monitor.', 4],
  ['Next song turn up volume open Discord remind me at five to feed the dog.', 4],
  ['Open Spotify, play music, turn volume to forty, and also tell me one joke.', 4],
  ['Close Firefox, open Chrome, set a timer for twenty five minutes, then play my study playlist.', 4],
  ['First pause the music, then mute the sound, after that close Steam, plus close Discord, oh and jump to the left screen.', 5],
  ['Open Notepad open Calculator close Paint next song turn up the volume.', 5],
  ['Check if Olivia sent me an email, check if I am free tomorrow, open Outlook, move Outlook to screen two, then remind me to reply at noon.', 5],
  ['Unmute volume, skip this track, tell me a dad joke, tell me if it will rain today, plus open File Explorer.', 5],
  ['Move yourself to monitor two. Open VS Code. Move VS Code to monitor one. Set a timer for twenty minutes. Pause the music.', 5],
  ['Close Notepad close Calculator close Paint mute the volume remind me to take a break at four.', 5],
  ['Hop over to the main monitor, open Discord, move Discord to the left screen, cancel my timer, plus tell me a joke.', 5],
  ['Move Excel to the right monitor, come over to the left monitor, set a timer for fifteen minutes, read my latest email, and what is twenty four times five.', 5],
  ['Open Spotify, play next song, make volume fifty percent, put bread on shopping list, tell me what is weather today.', 5]
];

const WHOLE = [
  'Remind me at six to take out the trash and lock the back door.',
  'Set a reminder for tomorrow morning to call Sam and send the report.',
  'Remind me in twenty minutes to turn off the oven and let the dog out.',
  'Can you remind me tonight to pack my bag, charge my phone, and set my alarm?',
  'Remind me when I get home to close the windows and turn off the porch light.',
  'Please to remind me tomorrow that I must buy bread and wash the dishes.',
  'Remind me at seven to start the washer and then hang the clothes up.',
  'Set a reminder to check the tire pressure, top up the coolant, and clean the windshield.',
  'Can you remind me at four to stop working and go pick up the parcel?',
  'Set a reminder at five thirty to save my files and shut down the laptop.',
  'Please make reminder at ten to check the gate and turn off the heater.',
  'Set a reminder for three to take a break and walk around for five minutes.',
  'Take a note that the blue folder is on the top shelf and the spare key is in the drawer.',
  'Write down that Tom likes black coffee, Lisa drinks tea, and Ben wants cold water.',
  'Save a note that we met at nine, talked about the budget, and moved the deadline to Friday.',
  'Take a note: turn the main valve left, wait ten seconds, then press the green button.',
  'Write down that the dentist is on the second floor, near the stairs, and closes at five.',
  'Make note please that my shoe size is nine and my jacket size is medium.',
  'Take a note: mix two cups of flour, add warm water, and let the dough rest an hour.',
  'Take a note that we paused the project, fixed the leak, then started testing again.',
  'Add peanut butter and jelly to my shopping list.',
  'Put cheese and crackers on my shopping list please.',
  'Put check oil and tire pressure on my to-do list.',
  'Put sand and paint the wooden chair on my to-do list.',
  'Put read the manual and test the new mic on my to-do list.',
  'Add sort the mail, pay the bills, and shred the junk to my to-do list.',
  'Play some rock and roll music.',
  'Play a playlist called Chill and Focus.',
  'Play the song Come and Get Your Love.',
  'Play my Rise and Shine morning playlist.',
  'Put on the track Stand Up and Dance.',
  'Search for how to bake bread and make butter at home.',
  'Look up why dough rises and then falls in the oven.',
  'Open the file called budget and notes.',
  'Turn the volume up, wait no, turn it down.',
  'Play some jazz, no forget that, play classical music.',
  'Check emails from David, no sorry, check emails from Dan.',
  'Set a timer for twenty minutes so I know when to flip the pancakes and check the soup.',
  'Open MysteryApp and pause the music.',
  'If it rains today, remind me to take an umbrella and close the windows.'
];

test('cuts 60 multi-wish sentences into the right number of wishes', () => {
  assert.equal(CUT.length, 60);
  for (const [text, want] of CUT) {
    const got = split(text, known);
    assert.ok(Array.isArray(got), `expected split for: ${text}`);
    // "open Word, move Word to the second screen" is one thing
    const one = got.filter(x => /^open .+ on /i.test(x) && !text.toLowerCase().includes(x.toLowerCase())).length;
    assert.equal(got.length + one, want, `expected ${want} parts for: ${text} -> got ${JSON.stringify(got)}`);
  }
});

test('keeps 40 single-wish sentences whole', () => {
  assert.equal(WHOLE.length, 40);
  for (const text of WHOLE) {
    const got = split(text, known);
    assert.equal(got, null, `expected null for: ${text} -> got ${JSON.stringify(got)}`);
  }
});

test('clear checks known apps and built-in names only', () => {
  assert.equal(clear('open File Explorer', known), true);
  assert.equal(clear('open Snipping Tool', known), true);
  assert.equal(clear('close Task Manager', known), true);
  assert.equal(clear('open Terminal', known), true);
  assert.equal(clear('open Settings', known), true);
  assert.equal(clear('open browser', known), true);
  assert.equal(clear('open UnknownThing', known), false);
});

test('stays fast on 500-letter inputs', () => {
  const inputs = [
    'a'.repeat(500),
    'open '.repeat(100),
    'what is ' + 'one '.repeat(120),
    'remind me '.repeat(50)
  ];
  const t0 = Date.now();
  for (const s of inputs) split(s, known);
  assert.ok(Date.now() - t0 < 200);
});

test('opened and moved is one thing, and other words for the same', () => {
  const { plain } = require('../core/several');
  assert.deepEqual(split('open discord, move it to the second monitor', known), ['open discord on the second monitor']);
  assert.equal(plain('tell me something funny'), 'tell me a joke'); assert.equal(plain('how much is six plus eight'), 'what is six plus eight'); for (const t of ['how much milk is there', 'how much is left on the drive']) assert.equal(plain(t), t);
});
