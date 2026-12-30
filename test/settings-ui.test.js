'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');

test('settings UI has category sidebar/tabs, search box, and strictly plain DOM rendering', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'ui', 'settings.html'), 'utf8');
  const js = fs.readFileSync(path.join(__dirname, '..', 'ui', 'settings.js'), 'utf8');
  assert.ok(html.includes('id="tabs"') && html.includes('role="tablist"'));
  assert.ok(html.includes('id="q"') && html.includes('aria-label="Search settings"'));
  assert.ok(html.includes('@media(max-width:620px)'), 'collapses sidebar to top pill bar on narrow screens');
  assert.doesNotMatch(js, /innerHTML|insertAdjacentHTML|document\.write/);
  assert.ok(js.includes('activeGroup') && js.includes('drawTabs') && js.includes("setAttribute('aria-selected'"));
});
