'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), os = require('os'), path = require('path'), { Store } = require('../core/store'), { Wishes, missed, honest } = require('../core/wishes'), { Talk } = require('../core/talk'), { Memory } = require('../core/memory'), { Todo } = require('../core/todo'), { Reminders } = require('../core/reminders'), { Jobs } = require('../core/jobs'), { Questions } = require('../core/questions');
test('the list for his builders', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'wish-')), s = new Store(d), f = path.join(d, 'notes', 'list.md'), W = new Wishes(s, f), T = new Talk({ wishes: W, memory: new Memory(s), todo: new Todo(s), reminders: new Reminders(s), jobs: new Jobs(s), questions: new Questions() }), h = x => T.hear(x);
  assert.equal(h('I have an idea: a button that plays my cardio show').act, 'wished'); assert.match(fs.readFileSync(f, 'utf8'), /A button that plays my cardio show/);
  assert.match(h('I have an idea').say, /all ears/); assert.equal(h('make the ring blue on Mondays').act, 'wished'); assert.equal(h('ask Claude to add a shopping list').text, 'Add a shopping list'); assert.equal(h('I wish you could open Spotify').act, 'wished'); assert.equal(W.open.length, 4);
  assert.match(h('undo').say, /off the list/); assert.equal(W.open.length, 3); assert.equal(h('add dark mode to my wish list').act, 'wished');
  W.add('Read emails aloud', 'cannot'); assert.equal(W.add('read emails aloud', 'cannot').again, true); assert.match(fs.readFileSync(f, 'utf8'), /- 2 times, last on .*Read emails aloud/); assert.match(h('show my ideas').say, /Read emails aloud \(2 times\)/);
  assert.match(h('idea: my password is hunter2').say, /must not write down/); assert.equal(fs.readFileSync(f, 'utf8').includes('hunter2'), false);
  const X = new Wishes(new Store(d), f); assert.equal(X.open.length, 5); X.finish(X.open[0].id); assert.match(fs.readFileSync(f, 'utf8'), /## Built/); assert.equal(X.open.length, 4);
  assert.equal(h('add idea box to my list').act, 'todo'); assert.equal(h('ideally we go tomorrow').unknown, true);
});
test('writes down what he could not do, and offers only what he can', () => {
  const no = "I'm afraid I can't open Spotify for you. I don't have the ability to do that.";
  assert.equal(missed('Could you open Spotify for me?', no), 'open Spotify'); assert.equal(missed('Good evening Alfred, can you please read my emails', 'I cannot do that yet, sir.'), 'read my emails'); assert.equal(missed('play some music', 'I am unable to play music.'), 'play some music');
  assert.equal(missed('Could you open Spotify for me?', 'Certainly, sir.'), null); assert.equal(missed('Why can I not sleep?', 'You cannot sleep because of coffee, perhaps.'), null); assert.equal(missed('can you explain why water is wet?', "I can't say it better than this."), null);
  assert.equal(missed('how does my calendar look?', 'I cannot see your calendar.'), 'how does my calendar look'); assert.equal(missed('what is a calendar?', 'A calendar shows days.'), null);
  assert.equal(honest('Power it off first. Would you like me to look up the exact steps for your model?'), 'Power it off first.'); assert.equal(honest('Shall I set a reminder?'), 'Shall I set a reminder?'); assert.equal(honest('Which model is it, sir?'), 'Which model is it, sir?'); assert.equal(honest('I can open the door of wisdom.').length > 0, true);
});
