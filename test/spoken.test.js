'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

process.env.TZ = 'Europe/London';

const { Talk } = require('../core/talk');
const { Store } = require('../core/store');
const { Memory } = require('../core/memory');
const { Todo } = require('../core/todo');
const { Reminders } = require('../core/reminders');
const { Jobs } = require('../core/jobs');
const { Questions } = require('../core/questions');
const { Wishes } = require('../core/wishes');
const { look, clean } = require('../core/open');

// Fixed clock: Monday 28 December 2026, 11:05
const NOW = new Date(2026, 11, 28, 11, 5);
const APPS = [
  { name: 'Spotify', id: 'Spotify' },
  { name: 'Firefox', id: 'Firefox' },
];
const EVENTS = [
  {
    title: 'Dentist',
    start: new Date(2027, 0, 5, 10, 0),
    end: new Date(2027, 0, 5, 11, 0),
    day: false,
  },
];

function makeEnv(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'alfred-spoken-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const store = new Store(dir);
  const now = () => NOW;
  const ms = () => +NOW;
  const pressed = [];
  const opened = [];

  const memory = new Memory(store, ms);
  const todo = new Todo(store, now);
  const reminders = new Reminders(store, ms);
  const jobs = new Jobs(store, ms);
  const questions = new Questions(ms);
  const wishes = new Wishes(store, path.join(dir, 'wishes.md'), ms);
  const calendar = {
    there: true,
    between: (from, to) => EVENTS.filter(e => e.start >= from && e.start < to),
  };
  const opens = (what, sure = true) => {
    if (typeof what === 'object') {
      opened.push(what.site || what.url);
      return { say: `Looking for ${what.q}, {sir}.`, act: 'opened' };
    }
    const hit = look(what, { apps: APPS, places: {} });
    if (hit?.one) {
      opened.push(hit.one.name);
      return { say: `Opening ${hit.one.name}, {sir}.`, act: 'opened' };
    }
    if (!sure) return null;
    const name = clean(what);
    return name ? { say: `I do not know "${name}" yet, {sir}. What is it?`, learn: name } : null;
  };

  const talk = new Talk({
    wishes,
    memory,
    todo,
    reminders,
    jobs,
    questions,
    calendar,
    opens,
    keys: (w, n) => pressed.push([w, n]),
    lastSay: () => '',
    lastMe: () => '',
    now,
  });
  talk.mail = true;
  talk.finds = true;
  talk.team = true;
  talk.saveEvent = () => ({ say: 'Saved, {sir}.' });
  talk.running = () => false;

  return { talk, memory, todo, reminders, wishes, pressed, opened };
}

test('12 natural spoken sentences are understood and trigger the right action', (t) => {
  // 1. Screen moving
  {
    const { talk } = makeEnv(t);
    const r = talk.hear('Move to the screen on the left');
    assert.equal(r.act, 'move');
    assert.equal(r.to, 'left');
  }

  // 2. Volume
  {
    const { talk, pressed } = makeEnv(t);
    const r = talk.hear('Turn down the volume a little bit');
    assert.equal(r.say, 'A little quieter, sir.');
    assert.deepEqual(pressed, [['down', 3]]);
  }

  // 3. Pause and next song
  {
    const { talk, pressed } = makeEnv(t);
    const r = talk.hear('Can you pause?');
    assert.equal(r.say, 'Paused, sir.');
    assert.deepEqual(pressed, [['play', 1]]);
  }

  // 4. Reminders
  {
    const { talk, reminders } = makeEnv(t);
    const r = talk.hear('In 10 minutes remind me to check the oven');
    assert.equal(r.act, 'changed');
    assert.equal(r.say, 'Certainly, sir. I shall remind you in 10 minutes, at 11:15.');
    assert.equal(reminders.list().length, 1);
    assert.equal(reminders.list()[0].text, 'check the oven');
    assert.equal(reminders.list()[0].at, +new Date(2026, 11, 28, 11, 15));
  }

  // 5. Timers
  {
    const { talk, reminders } = makeEnv(t);
    const r = talk.hear('Put a timer for 5 minutes');
    assert.equal(r.act, 'changed');
    assert.equal(r.say, 'Certainly, sir. It ends at 11:10.');
    assert.equal(reminders.list().length, 1);
    assert.equal(reminders.list()[0].kind, 'timer');
    assert.equal(reminders.list()[0].at, +new Date(2026, 11, 28, 11, 10));
  }

  // 6. To-do list
  {
    const { talk, todo } = makeEnv(t);
    const r = talk.hear('Add to my to-do list buy bread');
    assert.equal(r.act, 'todo');
    assert.equal(r.say, 'Added, sir: Buy bread.');
    assert.deepEqual(todo.open.map(i => i.text), ['Buy bread']);
  }

  // 7. Calendar
  {
    const { talk } = makeEnv(t);
    const r = talk.hear('What is on my calendar on January 5th?');
    assert.equal(r.unknown, undefined);
    assert.equal(r.say, 'On Tuesday 5 January 2027: Dentist at 10:00, sir.');
  }

  // 8. Emails
  {
    const { talk } = makeEnv(t);
    const r = talk.hear('Find emails from Amazon');
    assert.deepEqual(r, { say: '', act: 'mail', op: 'list', who: 'amazon', days: null });
  }

  // 9. Finding files
  {
    const { talk } = makeEnv(t);
    const r = talk.hear('I am looking for my invoice from March');
    assert.equal(r.act, 'find');
    assert.deepEqual(r.ask.words, ['invoice']);
    assert.equal(r.ask.types, null);
    assert.deepEqual(r.ask.from, new Date(2026, 2, 1));
    assert.deepEqual(r.ask.to, new Date(2026, 3, 1));
  }

  // 10. Opening programs
  {
    const { talk, opened } = makeEnv(t);
    const r = talk.hear('Turn on Spotify');
    assert.equal(r.act, 'opened');
    assert.equal(r.say, 'Opening Spotify, sir.');
    assert.deepEqual(opened, ['Spotify']);
  }

  // 11. Memories
  {
    const { talk, memory } = makeEnv(t);
    const r = talk.hear('Write down that I like green tea');
    assert.equal(r.act, 'remembered');
    assert.equal(r.text, 'You like green tea');
    assert.deepEqual(memory.active.map(m => m.text), ['You like green tea']);
  }

  // 12. Undo
  {
    const { talk, todo } = makeEnv(t);
    talk.hear('Add buy milk to my to-do list');
    assert.equal(todo.open.length, 1);
    const r = talk.hear('Undo please');
    assert.equal(r.act, 'changed');
    assert.equal(r.say, 'Undone, sir: Buy milk is off the list.');
    assert.equal(todo.open.length, 0);
  }
});

test('12 near sentences must NOT trigger any command or side effect', (t) => {
  const near = [
    'Move the window to the screen on the left', // 1. screen moving
    'Turn down the brightness a little bit',     // 2. volume
    'Pause the download',                        // 3. pause/media
    'Did you remind me to check the oven?',      // 4. reminders
    'Put a timer on the kitchen wall',           // 5. timers
    'Add to my shopping list buy bread',         // 6. to-do list
    'What happened on January 5th?',             // 7. calendar
    'How do I find old emails?',                 // 8. emails
    'I am looking for a hotel in March',         // 9. finding files
    'Turn on the kitchen lights',                // 10. opening programs
    'Write down a poem about green tea',         // 11. memories
    'How do I undo that?',                       // 12. undo
  ];

  for (const sentence of near) {
    const { talk, memory, todo, reminders, wishes, pressed, opened } = makeEnv(t);
    // Seed one undoable item so the undo near-miss proves the undo stack is untouched.
    talk.hear('Add buy milk to my to-do list');
    const r = talk.hear(sentence);
    assert.deepEqual(r, { unknown: true, say: null }, `must not trigger: ${sentence}`);
    assert.equal(pressed.length, 0, `no media keys for: ${sentence}`);
    assert.equal(opened.length, 0, `nothing opened for: ${sentence}`);
    assert.equal(reminders.list().length, 0, `no reminders/timers for: ${sentence}`);
    assert.equal(memory.active.length, 0, `no memory saved for: ${sentence}`);
    assert.equal(wishes.open.length, 0, `no wish saved for: ${sentence}`);
    assert.deepEqual(todo.open.map(i => i.text), ['Buy milk'], `to-do unchanged for: ${sentence}`);
  }
});
