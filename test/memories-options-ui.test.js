'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');

test('Memories window Option 1 has split ring, category tabs, search, plain DOM, and "mentioned" wording', () => {
  const html = fs.readFileSync(path.join(root, 'ui', 'memory.html'), 'utf8');
  const js = fs.readFileSync(path.join(root, 'ui', 'memory.js'), 'utf8');
  const mainJs = fs.readFileSync(path.join(root, 'main.js'), 'utf8');

  assert.equal(/innerHTML|outerHTML|insertAdjacentHTML/.test(js), false, 'memory.js must not use innerHTML');
  assert.match(html, /id="c"/);
  assert.match(html, /id="stats"/);
  assert.match(html, /id="cats"/);
  assert.match(html, /id="q"/);
  assert.match(js, /'Preferences', 'Rules', 'Habits'/);
  assert.match(mainJs, /mentioned \$\{m\.uses === 1 \? 'once' : m\.uses \+ ' times'\}/);
  assert.equal(/used \$\{m\.uses === 1/.test(mainJs), false, 'must say mentioned instead of used');
});

test('Chat header replaces "All buttons" with cog-wheel "Options" button and Option 3 clean list without emojis', () => {
  const chatHtml = fs.readFileSync(path.join(root, 'ui', 'chat.html'), 'utf8');
  const mainJs = fs.readFileSync(path.join(root, 'main.js'), 'utf8');

  assert.match(chatHtml, /id="mb" aria-expanded="false" aria-label="Options" title="Options"/);
  assert.equal(/All buttons/.test(chatHtml), false, 'old "All buttons" label must be replaced with Options');
  assert.match(chatHtml, /<nav id="mn" aria-label="Options" hidden>/);
  assert.match(chatHtml, /data-k="team"/);
  assert.match(chatHtml, /data-k="settings"/);
  assert.match(chatHtml, /data-k="memories"/);

  // Extract #mn section and verify zero emoji characters
  const mnMatch = chatHtml.match(/<nav id="mn"[\s\S]*?<\/nav>/);
  assert.ok(mnMatch);
  assert.equal(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(mnMatch[0]), false, 'Options drawer must not contain emojis');

  // Verify slimmed tray menu has core essentials and no Show me / Private folders clutter
  const menuMatch = mainJs.match(/function menu\(\) \{[\s\S]*?\n\}/);
  assert.ok(menuMatch);
  assert.match(menuMatch[0], /Open chat/);
  assert.match(menuMatch[0], /Settings/);
  assert.match(menuMatch[0], /Quit Alfred/);
  assert.equal(/Show me/.test(menuMatch[0]), false, 'Show me should be moved out of right-click tray menu');
  assert.equal(/Private folders/.test(menuMatch[0]), false, 'Private folders should be moved out of right-click tray menu');
});

test('all visible Alfred windows use frameless dark Alfred header bars (no default OS titlebars)', () => {
  const mainJs = fs.readFileSync(path.join(root, 'main.js'), 'utf8');
  const memHtml = fs.readFileSync(path.join(root, 'ui', 'memory.html'), 'utf8');
  const setHtml = fs.readFileSync(path.join(root, 'ui', 'settings.html'), 'utf8');

  // Every visible BrowserWindow (excluding the hidden arrange test probe) must use opts(...)
  const rawWins = [...mainJs.matchAll(/new BrowserWindow\(\{[^)]*\}/g)].map(m => m[0]);
  for (const w of rawWins) {
    assert.match(w, /Alfred tests moving/, `Found visible BrowserWindow without frameless opts(): ${w}`);
  }
  assert.match(memHtml, /-webkit-app-region:drag/);
  assert.match(memHtml, /id="x"/);
  assert.match(setHtml, /-webkit-app-region:drag/);
  assert.match(setHtml, /id="x"/);
});

test('Memories window provides Most mentioned / Least mentioned sort filter', () => {
  const html = fs.readFileSync(path.join(root, 'ui', 'memory.html'), 'utf8');
  const js = fs.readFileSync(path.join(root, 'ui', 'memory.js'), 'utf8');
  const mainJs = fs.readFileSync(path.join(root, 'main.js'), 'utf8');

  assert.match(html, /id="msort"/);
  assert.match(html, /value="most"/);
  assert.match(html, /value="least"/);
  assert.match(html, /Most mentioned/);
  assert.match(html, /Least mentioned/);
  assert.match(js, /sortBy === 'most'/);
  assert.match(js, /sortBy === 'least'/);
  assert.match(mainJs, /uses: m\.uses \|\| 0/);
});
