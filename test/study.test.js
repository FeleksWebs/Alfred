'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { Study, KINDS, meant, idea } = require('../core/study');

const DAY = 24 * 60 * 60 * 1000;

function makeStore(initial = {}) {
  const mem = {};
  if (Object.keys(initial).length) mem.study = structuredClone(initial);
  let saves = 0;
  return {
    load(name, fallback) {
      return Object.prototype.hasOwnProperty.call(mem, name)
        ? structuredClone(mem[name])
        : fallback;
    },
    save(name, value) {
      saves++;
      mem[name] = structuredClone(value);
    },
    saved() {
      return mem.study;
    },
    saves() {
      return saves;
    },
  };
}

function makeClock(start = Date.UTC(2026, 5, 1, 9, 0, 0)) {
  let t = start;
  const now = () => t;
  now.advance = (ms) => {
    t += ms;
  };
  return now;
}

describe('KINDS and persistence', () => {
  it('exports all five study kinds with ring labels', () => {
    assert.deepEqual(KINDS, {
      misheard: 'Thinking about a mistake',
      talks: 'Reading back our talks',
      korean: 'Sorting Korean words',
      self: 'Testing myself',
      ideas: 'Looking for ideas',
    });
  });

  it('loads defaults and restores saved data from store', () => {
    const store = makeStore();
    const s1 = new Study(store);
    assert.deepEqual(s1.d, {
      learned: {},
      asked: {},
      done: {},
      last: '',
      ideas: [],
      days: [],
    });

    s1.learn('turn it up a bit', 'volume up');
    assert.ok(store.saves() >= 1);

    const s2 = new Study(store);
    assert.equal(s2.find('turn it up a bit'), 'volume up');
  });
});

describe('Study.next and daily limits', () => {
  it('returns null when nothing is available', () => {
    const s = new Study(makeStore(), { now: makeClock(), rnd: () => 0 });
    assert.equal(s.next({ misheard: 0, talks: 0, korean: 0, self: 0, ideas: 0 }), null);
    assert.equal(s.next({}), null);
    assert.equal(s.next(), null);
  });

  it('skips zero counts and disabled kinds from on(kind)', () => {
    const s = new Study(makeStore(), {
      now: makeClock(),
      rnd: () => 0,
      on: (k) => k === 'korean',
    });
    const pick = s.next({ misheard: 5, talks: 5, korean: 3, self: 5, ideas: 5 });
    assert.equal(pick, 'korean');

    const none = s.next({ misheard: 5, talks: 5, korean: 0, self: 5, ideas: 5 });
    assert.equal(none, null);
  });

  it('never picks the same kind twice in a row when another is possible', () => {
    const s = new Study(makeStore(), { now: makeClock(), rnd: () => 0 });
    const have = { misheard: 2, talks: 2, korean: 0, self: 0, ideas: 0 };
    const seen = [];
    for (let i = 0; i < 6; i++) seen.push(s.next(have));

    for (let i = 1; i < seen.length; i++) {
      assert.notEqual(seen[i], seen[i - 1]);
    }
  });

  it('caps each kind at 6 times a day and resets the next day', () => {
    const now = makeClock();
    const s = new Study(makeStore(), { now, rnd: () => 0 });
    const have = { misheard: 0, talks: 0, korean: 0, self: 10, ideas: 0 };

    for (let i = 0; i < 6; i++) {
      assert.equal(s.next(have), 'self');
    }
    assert.equal(s.next(have), null);

    now.advance(DAY);
    assert.equal(s.next(have), 'self');
  });

  it('keeps at most the last 14 days in d.days', () => {
    const now = makeClock();
    const s = new Study(makeStore(), { now, rnd: () => 0 });
    for (let d = 0; d < 20; d++) {
      s.next({ self: 1 });
      now.advance(DAY);
    }
    assert.equal(s.d.days.length, 14);
    assert.equal(s.d.days[0].day, '2026-06-07');
    assert.equal(s.d.days[13].day, '2026-06-20');
  });
});

describe('meant validation', () => {
  const alwaysKnows = () => true;

  it('accepts valid commands including preserved numbers and names', () => {
    assert.equal(meant('volume up', 'make it louder', alwaysKnows), 'volume up');
    assert.equal(
      meant('Volume up', 'make it louder', alwaysKnows),
      'Volume up'
    );
    assert.equal(
      meant('remind me to call Mom at 5 pm', 'tell me to ring mom at 5pm', alwaysKnows),
      'remind me to call Mom at 5 pm'
    );
    assert.equal(
      meant('ask the online team for the weather in London', 'rain in london?', alwaysKnows),
      'ask the online team for the weather in London'
    );
  });

  it('rejects empty, NONE, non-string, and multi-line answers', () => {
    assert.equal(meant('', 'make it louder', alwaysKnows), null);
    assert.equal(meant('   ', 'make it louder', alwaysKnows), null);
    assert.equal(meant(null, 'make it louder', alwaysKnows), null);
    assert.equal(meant('NONE', 'make it louder', alwaysKnows), null);
    assert.equal(meant('none.', 'make it louder', alwaysKnows), null);
    assert.equal(meant('volume up\nbecause you asked', 'make it louder', alwaysKnows), null);
  });

  it('enforces the 14-word ceiling', () => {
    const fourteen = 'set a timer for ten minutes now and tell me when it is done';
    const fifteen = fourteen + ' please';
    assert.equal(meant(fourteen, 'timer ten', alwaysKnows), fourteen);
    assert.equal(meant(fifteen, 'timer ten', alwaysKnows), null);
  });

  it('rejects answers that match said or fail knows()', () => {
    assert.equal(meant('volume up', 'Volume up!', alwaysKnows), null);
    assert.equal(meant('volume up', 'make it louder', () => false), null);
    assert.equal(
      meant('volume up', 'make it louder', () => {
        throw new Error('boom');
      }),
      null
    );
  });

  it('rejects invented numbers and invented names', () => {
    assert.equal(
      meant('set a timer for 5 minutes', 'set a quick timer', alwaysKnows),
      null
    );
    assert.equal(
      meant('set a timer for 5 minutes', 'timer for 15 minutes', alwaysKnows),
      null
    );
    assert.equal(
      meant('remind me to call Alice', 'remind me to call my friend', alwaysKnows),
      null
    );
    assert.equal(
      meant('ask the online team for the weather in Paris', 'weather outside', alwaysKnows),
      null
    );
  });
});

describe('Study.misheard with fake AI', () => {
  it('picks the newest unasked item and sends examples to once()', async () => {
    const now = makeClock();
    const s = new Study(makeStore(), { now });
    let gotSystem = '';
    let gotText = '';

    const once = async (system, text) => {
      gotSystem = system;
      gotText = text;
      return 'volume up';
    };

    const list = [
      { said: 'older mistake', answer: 'Sorry' },
      { said: 'make the sound louder', answer: 'Sorry' },
    ];
    const res = await s.misheard(list, once, (cmd) => cmd === 'volume up');

    assert.deepEqual(res, { said: 'make the sound louder', means: 'volume up' });
    assert.ok(gotSystem.includes('NONE'));
    assert.ok(gotSystem.includes('reminders'));
    assert.equal(gotText, 'make the sound louder');

    // Second call moves to the older unasked item.
    const res2 = await s.misheard(list, async () => 'NONE', () => true);
    assert.equal(res2, null);

    // Third call sees everything already asked and skips the AI.
    let called = false;
    const res3 = await s.misheard(
      list,
      async () => {
        called = true;
        return 'volume up';
      },
      () => true
    );
    assert.equal(res3, null);
    assert.equal(called, false);
  });

  it('handles bad, empty, long, lying, and throwing AI safely', async () => {
    const now = makeClock();
    const s = new Study(makeStore(), { now });

    const cases = [
      { said: 'phrase one', reply: async () => '' },
      { said: 'phrase two', reply: async () => 'one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen' },
      { said: 'phrase three', reply: async () => 'remind me to call Alice at 9 pm' },
      { said: 'phrase four', reply: async () => 'volume up\nwith extra talk' },
      { said: 'phrase five', reply: async () => { throw new Error('ai crashed'); } },
    ];

    for (const c of cases) {
      const res = await s.misheard([{ said: c.said, answer: 'Sorry' }], c.reply, () => true);
      assert.equal(res, null);
    }

    // All five must be recorded in d.asked even when AI failed.
    assert.equal(Object.keys(s.d.asked).length, 5);
  });

  it('keeps only the last 200 asked sentences', async () => {
    const now = makeClock();
    const s = new Study(makeStore(), { now });

    for (let i = 0; i < 210; i++) {
      now.advance(1000);
      await s.misheard([{ said: 'unknown phrase ' + i, answer: 'Sorry' }], async () => 'NONE', () => true);
    }

    const keys = Object.keys(s.d.asked);
    assert.equal(keys.length, 200);
    assert.equal(Object.prototype.hasOwnProperty.call(s.d.asked, 'unknown phrase 0'), false);
    assert.equal(Object.prototype.hasOwnProperty.call(s.d.asked, 'unknown phrase 209'), true);
  });
});

describe('learn, find, forget, and all', () => {
  it('normalizes keys and strips polite leading phrases', () => {
    const s = new Study(makeStore());
    s.learn('Alfred, please could you make it louder?!', 'volume up');

    assert.equal(s.find('make it louder'), 'volume up');
    assert.equal(s.find('Can you MAKE IT LOUDER.'), 'volume up');
    assert.equal(s.find('Alfred, can you please make it louder'), 'volume up');
    assert.equal(s.find('something else'), null);
    assert.equal(s.find('toString'), null);

    // Does not strip words that only start with "alfred".
    s.learn('alfredo recipe', 'show my notes');
    assert.equal(s.find('alfredo recipe'), 'show my notes');
    assert.equal(s.find('recipe'), null);
  });

  it('lists and forgets learned items', () => {
    const s = new Study(makeStore());
    s.learn('louder please', 'volume up');
    s.learn('quieter please', 'volume down');

    assert.deepEqual(s.all(), [
      { said: 'louder', means: 'volume up' },
      { said: 'quieter', means: 'volume down' },
    ]);

    assert.equal(s.forget('Alfred, louder please!'), true);
    assert.equal(s.forget('louder please'), false);
    assert.equal(s.find('louder please'), null);
  });

  it('keeps at most 200 learned sentences and evicts the oldest', () => {
    const s = new Study(makeStore());
    for (let i = 0; i < 205; i++) {
      s.learn('command ' + i, 'volume up');
    }
    assert.equal(s.all().length, 200);
    assert.equal(s.find('command 0'), null);
    assert.equal(s.find('command 4'), null);
    assert.equal(s.find('command 5'), 'volume up');
    assert.equal(s.find('command 204'), 'volume up');
  });
});

describe('idea validation and Study.ideas', () => {
  it('accepts safe verb-led ideas of 3 to 14 words', () => {
    assert.equal(idea('Count clipboard words', []), 'Count clipboard words');
    assert.equal(idea('Pin a note to the screen', []), 'Pin a note to the screen');
    const fourteen = 'Track how many glasses of water I drink each day on the screen now';
    assert.equal(idea(fourteen, []), fourteen);
  });

  it('rejects bad length, non-verbs, names, forbidden topics, and duplicates', () => {
    assert.equal(idea('', []), null);
    assert.equal(idea('NONE', []), null);
    assert.equal(idea('Count words', []), null);
    assert.equal(
      idea('Track one two three four five six seven eight nine ten eleven twelve thirteen fourteen', []),
      null
    );
    assert.equal(idea('A tool to count clipboard words', []), null);
    assert.equal(idea('Alfred could count clipboard words', []), null);
    assert.equal(idea('Remind Sarah to drink water', []), null);
    assert.equal(idea('Track monthly credit card bills', []), null);
    assert.equal(idea('Pay my electricity bill automatically', []), null);
    assert.equal(idea('Convert $50 into local cash', []), null);
    assert.equal(idea('Send an email with my notes', []), null);
    assert.equal(idea('Email my daily summary notes', []), null);
    assert.equal(idea('Store website passwords on disk', []), null);
    assert.equal(idea('Save login credentials for apps', []), null);
    assert.equal(idea('Delete old downloads every week', []), null);
    assert.equal(idea('Remove duplicate files from desktop', []), null);
    assert.equal(idea('Wipe temporary folders at night', []), null);
    assert.equal(
      idea('Remind me to drink water often', ['Remind me to drink water']),
      null
    );
    assert.equal(
      idea('Count words in the file', ['Count words on a page']),
      null
    );
    assert.equal(
      idea('Show battery level on screen', ['Show the chat']),
      'Show battery level on screen'
    );
  });

  it('keeps at most one new idea per day and handles AI failures', async () => {
    const now = makeClock();
    const s = new Study(makeStore(), { now });
    const lines = ['how many words are in this text', 'count my words'];

    // Throwing or bad AI does not use up the daily idea slot.
    assert.equal(
      await s.ideas(lines, async () => { throw new Error('offline'); }, []),
      null
    );
    assert.equal(
      await s.ideas(lines, async () => 'Delete old files automatically', []),
      null
    );

    // Good AI answer is kept.
    const first = await s.ideas(lines, async () => 'Count words in the clipboard', []);
    assert.equal(first, 'Count words in the clipboard');
    assert.equal(s.d.ideas.length, 1);

    // Second call on the same day returns null without calling AI.
    let called = false;
    const second = await s.ideas(
      lines,
      async () => {
        called = true;
        return 'Convert local temperatures quickly';
      },
      []
    );
    assert.equal(second, null);
    assert.equal(called, false);

    // Next day: duplicate of yesterday is rejected, fresh idea is accepted.
    now.advance(DAY);
    assert.equal(
      await s.ideas(lines, async () => 'Count words from the clipboard', []),
      null
    );
    const nextDay = await s.ideas(lines, async () => 'Convert metric units offline', []);
    assert.equal(nextDay, 'Convert metric units offline');
    assert.equal(s.d.ideas.length, 2);
  });
});

describe('Study.self', () => {
  it('runs all cases when fewer than 40 and catches throws from hear()', () => {
    const now = makeClock();
    const s = new Study(makeStore(), { now });
    const cases = [
      { say: 'volume up', ok: (r) => r === 'vol+' },
      { say: 'hide', ok: (r) => r === 'hide' },
      { say: 'broken', ok: (r) => r === 'ok' },
    ];

    const res = s.self(cases, (say) => {
      if (say === 'volume up') return 'vol+';
      if (say === 'broken') throw new Error('bad parse');
      return 'wrong';
    });

    assert.deepEqual(res, { tried: 3, missed: ['hide', 'broken'] });
    assert.deepEqual(s.d.done.self, { at: now(), tried: 3, missed: 2 });
  });

  it('tries exactly 40 unique random cases when more than 40 are given', () => {
    let seed = 1;
    const rnd = () => {
      seed = (seed * 48271) % 2147483647;
      return seed / 2147483647;
    };
    const s = new Study(makeStore(), { now: makeClock(), rnd });

    const cases = [];
    for (let i = 0; i < 65; i++) {
      cases.push({ say: 'case ' + i, ok: (r) => r === 'case ' + i });
    }

    const heard = new Set();
    const res = s.self(cases, (say) => {
      assert.equal(heard.has(say), false);
      heard.add(say);
      return say;
    });

    assert.equal(res.tried, 40);
    assert.equal(heard.size, 40);
    assert.deepEqual(res.missed, []);
    assert.equal(s.d.done.self.tried, 40);
    assert.equal(s.d.done.self.missed, 0);
  });
});

describe('Study.korean', () => {
  it('picks up to five items: most missed first, then lowest-level new ones', () => {
    const now = makeClock();
    const s = new Study(makeStore(), { now });
    const items = [
      { ko: '물', ro: 'mul', en: ['water'], level: 1 },
      { ko: '책', ro: 'chaek', en: ['book'], level: 2 },
      { ko: '집', ro: 'jip', en: ['house'], level: 3 },
      { ko: '불', ro: 'bul', en: ['fire'], level: 1 },
      { ko: '산', ro: 'san', en: ['mountain'], level: 2 },
      { ko: '강', ro: 'gang', en: ['river'], level: 3 },
      { ko: '별', ro: 'byeol', en: ['star'], level: 4 },
    ];
    const box = {
      '물': { n: 5, miss: 0 },
      '책': { n: 1, miss: 4 },
      '집': { n: 2, miss: 2 },
    };

    const picked = s.korean(items, box);
    assert.deepEqual(
      picked.map((x) => x.ko),
      ['책', '집', '불', '산', '강']
    );
    assert.deepEqual(s.d.words, { at: now(), list: ['책', '집', '불', '산', '강'] });
  });

  it('works with an empty box and skips mastered words', () => {
    const s = new Study(makeStore(), { now: makeClock() });
    const items = [
      { ko: '하늘', ro: 'haneul', en: ['sky'], level: 3 },
      { ko: '눈', ro: 'nun', en: ['snow'], level: 1 },
      { ko: '비', ro: 'bi', en: ['rain'], level: 2 },
    ];

    const picked = s.korean(items, {});
    assert.deepEqual(picked.map((x) => x.ko), ['눈', '비', '하늘']);

    const none = s.korean(items, {
      '하늘': { n: 2, miss: 0 },
      '눈': { n: 1, miss: 0 },
      '비': { n: 3, miss: 0 },
    });
    assert.deepEqual(none, []);
  });
});

describe('Study.report', () => {
  it('formats polite sentences with {sir} and returns null when nothing to tell', () => {
    const s = new Study(makeStore());

    assert.equal(
      s.report('self', { tried: 40, missed: ['a', 'b'] }),
      'I tried 40 practice sentences and missed 2, {sir}.'
    );
    assert.equal(s.report('self', { tried: 40, missed: [] }), null);

    assert.equal(
      s.report('misheard', { said: 'make it louder', means: 'volume up' }),
      'You said \u201cmake it louder\u201d, {sir}, and I did not understand. Did you mean: volume up?'
    );
    assert.equal(s.report('misheard', null), null);

    const ideaLine = s.report('ideas', 'Count words in the clipboard');
    assert.ok(ideaLine.includes('{sir}'));
    assert.ok(ideaLine.includes('Count words in the clipboard'));
    assert.equal(s.report('ideas', ''), null);

    assert.equal(
      s.report('korean', [{ ko: '물' }]),
      'I picked 1 Korean word for us to practice, {sir}.'
    );
    assert.equal(
      s.report('korean', [{ ko: '물' }, { ko: '불' }]),
      'I picked 2 Korean words for us to practice, {sir}.'
    );
    assert.equal(s.report('korean', []), null);

    assert.equal(
      s.report('talks', { count: 2 }),
      'I read back our talks and noted 2 things, {sir}.'
    );
    assert.equal(s.report('talks', { count: 0 }), null);
    assert.equal(s.report('unknown', { ok: true }), null);
  });
});
