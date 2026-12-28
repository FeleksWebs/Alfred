'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { pageAsk, match, speak } = require('../core/tabs');

test('pageAsk: recognises explicit tab/page and known web-only sites', () => {
  assert.deepEqual(pageAsk('close YouTube'), { name: 'youtube' });
  assert.deepEqual(pageAsk('close the YouTube tab'), { name: 'youtube' });
  assert.deepEqual(pageAsk('close that page about cooking'), { name: 'cooking' });
  assert.deepEqual(pageAsk('shut the Gmail page'), { name: 'gmail' });
  assert.deepEqual(pageAsk('close this tab'), { name: null, current: true });
  assert.deepEqual(pageAsk('close the current tab'), { name: null, current: true });
  assert.deepEqual(pageAsk('shut this page'), { name: null, current: true });
  assert.deepEqual(pageAsk('close the active tab'), { name: null, current: true });
  assert.deepEqual(pageAsk('Um, Alfred, could you please close the you tube tab for me?'), { name: 'youtube' });
  assert.deepEqual(pageAsk('close you tube'), { name: 'youtube' });
  assert.deepEqual(pageAsk('close github.com'), { name: 'github' });
  assert.deepEqual(pageAsk('close the YouTube tab about cats'), { name: 'cats youtube' });
});

test('pageAsk: dual desktop-app names require tab/page; rejects browser, chat and windows', () => {
  assert.equal(pageAsk('close Spotify'), null);
  assert.deepEqual(pageAsk('close the Spotify tab'), { name: 'spotify' });
  assert.deepEqual(pageAsk('close the Spotify page'), { name: 'spotify' });
  assert.equal(pageAsk('close Discord'), null);
  assert.deepEqual(pageAsk('close the Discord tab'), { name: 'discord' });
  assert.equal(pageAsk('close WhatsApp'), null);
  assert.deepEqual(pageAsk('close the WhatsApp page'), { name: 'whatsapp' });

  for (const s of [
    'close the browser',
    'close Firefox',
    'close Chrome',
    'close the chat',
    'close the window',
    'close this window',
    'close Notepad',
    'close VS Code',
    'close all tabs',
    'close all YouTube tabs',
    'shut down the computer',
    'open YouTube',
  ]) {
    assert.equal(pageAsk(s), null, `expected null for: ${s}`);
  }
});

test('pageAsk: tolerates small speech mistakes on web-only sites', () => {
  assert.deepEqual(pageAsk('close youtub'), { name: 'youtube' });
  assert.deepEqual(pageAsk('close netflx'), { name: 'netflix' });
  assert.deepEqual(pageAsk('close wikipdia'), { name: 'wikipedia' });
});

test('match: prefers exact site name at the end over a word in the middle of a title', () => {
  const tabs = [
    { id: '1|1|How YouTube works - Wikipedia', browser: 'firefox', window: '1', title: 'How YouTube works - Wikipedia', active: false },
    { id: '1|2|Cats - YouTube', browser: 'firefox', window: '1', title: 'Cats - YouTube', active: false },
    { id: '1|3|Inbox (3) - me@example.com - Gmail', browser: 'firefox', window: '1', title: 'Inbox (3) - me@example.com - Gmail', active: false },
    { id: '1|4|Gmail tips and tricks - Blog', browser: 'firefox', window: '1', title: 'Gmail tips and tricks - Blog', active: false },
  ];

  assert.equal(match('youtube', tabs)?.one?.id, '1|2|Cats - YouTube');
  assert.equal(match('you tube', tabs)?.one?.id, '1|2|Cats - YouTube');
  assert.equal(match('gmail', tabs)?.one?.id, '1|3|Inbox (3) - me@example.com - Gmail');
});

test('match: returns many only for top-tier ties, active tab first', () => {
  const tabs = [
    { id: '1|1|How YouTube works - Wikipedia', title: 'How YouTube works - Wikipedia', active: false },
    { id: '1|2|Cats - YouTube', title: 'Cats - YouTube', active: false },
    { id: '1|3|Dogs - YouTube', title: 'Dogs - YouTube', active: true },
  ];

  const r = match('youtube', tabs);
  assert.ok(r?.many);
  assert.deepEqual(r.many.map(t => t.id), ['1|3|Dogs - YouTube', '1|2|Cats - YouTube']);

  // Narrowing by topic + site picks the single matching tab.
  assert.equal(match('cats youtube', tabs)?.one?.id, '1|2|Cats - YouTube');
});

test('match: handles topics, speech mistakes, Chromium suffixes, domains and homepage titles', () => {
  const tabs = [
    { id: '1|1|Easy pasta cooking guide - BBC Good Food', title: 'Easy pasta cooking guide - BBC Good Food', active: false },
    { id: '1|2|Lofi Beats - YouTube - Audio playing', title: 'Lofi Beats - YouTube - Audio playing', active: true },
    { id: '1|3|Headphones : Amazon.co.uk', title: 'Headphones : Amazon.co.uk', active: false },
    { id: '1|4|Home / X', title: 'Home / X', active: false },
    { id: '1|5|Reddit - Dive into anything', title: 'Reddit - Dive into anything', active: false },
    { id: '1|6|Reddit - Wikipedia', title: 'Reddit - Wikipedia', active: false },
  ];

  assert.equal(match('cooking', tabs)?.one?.id, '1|1|Easy pasta cooking guide - BBC Good Food');
  assert.equal(match('coocking', tabs)?.one?.id, '1|1|Easy pasta cooking guide - BBC Good Food');
  assert.equal(match('youtub', tabs)?.one?.id, '1|2|Lofi Beats - YouTube - Audio playing');
  assert.equal(match('amazon', tabs)?.one?.id, '1|3|Headphones : Amazon.co.uk');
  assert.equal(match('twitter', tabs)?.one?.id, '1|4|Home / X');
  assert.equal(match('reddit', tabs)?.one?.id, '1|5|Reddit - Dive into anything');
  assert.equal(match('wikipedia', tabs)?.one?.id, '1|6|Reddit - Wikipedia');
  assert.equal(match('netflix', tabs), null);
  assert.equal(match('', tabs), null);
  assert.equal(match('youtube', []), null);
});

test('speak: cleans noise, drops email segments and caps length at 60 characters', () => {
  assert.equal(speak('(3) Cats - YouTube - Audio playing'), 'Cats - YouTube');
  assert.equal(speak('Inbox (14) - user@example.com - Gmail — Mozilla Firefox'), 'Inbox - Gmail');
  assert.equal(speak('▶ Lofi Hip Hop - YouTube - Google Chrome'), 'Lofi Hip Hop - YouTube');
  assert.equal(speak(''), '');
  assert.equal(speak(null), '');

  const long = 'A Very Long Guide To Baking Sourdough Bread At Home Step By Step For Complete Beginners - YouTube';
  const out = speak(long);
  assert.ok(out.length <= 60, `expected <= 60 chars, got ${out.length}: ${out}`);
  assert.ok(out.endsWith(' - YouTube'), `expected site kept: ${out}`);

  const noSpaces = 'a'.repeat(90);
  const cut = speak(noSpaces);
  assert.equal(cut.length, 60);
});

test('choose & current named tab: handles spoken numbers and "current YouTube tab"', () => {
  const { pageAsk, choose } = require('../core/tabs');
  assert.deepEqual(pageAsk('Can you close the current YouTube tab?'), { name: 'youtube', current: true });

  const tabs = [
    { id: '1|1|Two Steps From Hell - YouTube', title: 'Two Steps From Hell - YouTube', active: true },
    { id: '1|2|Cats - YouTube', title: 'Cats - YouTube', active: false },
  ];
  const names = ['1. Two Steps From Hell - YouTube', '2. Cats - YouTube'];

  assert.equal(choose('Number one', tabs, names)?.id, tabs[0].id);
  assert.equal(choose('Number two', tabs, names)?.id, tabs[1].id);
  assert.equal(choose('the second one', tabs, names)?.id, tabs[1].id);
  assert.equal(choose('the last one', tabs, names)?.id, tabs[1].id);
  assert.equal(choose('Two Steps From Hell', tabs, names)?.id, tabs[0].id);
  assert.equal(choose('Number five', tabs, names), null);
});
