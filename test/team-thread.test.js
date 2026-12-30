'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { TeamLog, SEVERITIES, guessSeverity } = require('../core/teamlog');

function makeStore() {
  const mem = {};
  return { load: (k, d) => (k in mem ? JSON.parse(JSON.stringify(mem[k])) : d), save: (k, v) => { mem[k] = JSON.parse(JSON.stringify(v)); } };
}

test('TeamLog supports multi-turn follow-up threads, contextPrompt, reload persistence, and safe delete', () => {
  const store = makeStore();
  let t = 1700000000000;
  const log = new TeamLog(store, () => (t += 15000));

  const id1 = log.sent('no time, but a note for each day', 'ask');
  assert.equal(log.got(id1, { text: 'Use all-day events or a daily notes app.', who: 'Gemini' }), true);

  // Follow up inside the same thread
  assert.equal(log.followUp(id1, 'I meant inside Alfred calendar specifically.'), true);
  assert.equal(log.get(id1).state, 'wait');
  // Cannot delete while waiting for reply
  assert.equal(log.remove(id1), false);

  const prompt = log.contextPrompt(id1);
  assert.match(prompt, /no time, but a note for each day/);
  assert.match(prompt, /Use all-day events/);
  assert.match(prompt, /I meant inside Alfred calendar specifically/);

  // AI answers the follow-up
  assert.equal(log.got(id1, { text: 'You can add an all-day note on any date in Alfred.', who: 'Gemini' }), true);
  assert.equal(log.get(id1).state, 'ok');
  assert.equal(log.get(id1).thread.length, 2);

  // Reload from store preserves the full thread
  const reloaded = new TeamLog(store, () => t);
  const view = reloaded.view('online team', id1);
  assert.equal(view.items.length, 1);
  assert.equal(view.items[0].thread.length, 2);
  assert.equal(view.items[0].thread[0].role, 'user');
  assert.equal(view.items[0].thread[1].role, 'ai');
  assert.equal(view.items[0].thread[1].who, 'Gemini');

  // Safe delete removes the thread once no longer waiting
  assert.equal(reloaded.remove(id1), true);
  assert.equal(reloaded.items.length, 0);
  assert.equal(reloaded.remove(id1), false);
});

test('ui/team.html and ui/team.js provide reply chat box and 2-step delete confirmation using plain DOM', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'ui', 'team.html'), 'utf8');
  const js = fs.readFileSync(path.join(__dirname, '..', 'ui', 'team.js'), 'utf8');
  assert.equal(/innerHTML|outerHTML|insertAdjacentHTML/.test(js), false, 'team.js must use strictly plain DOM');
  assert.match(html, /id="reply"/);
  assert.match(html, /id="msg"/);
  assert.match(html, /id="send"/);
  assert.match(js, /Delete this chat\?/);
  assert.match(js, /op: 'delete'/);
  assert.match(js, /op: 'reply'/);
});

test('TeamLog tracks severity (low/normal/severe), mention count, view().meta, and buildSpec', () => {
  assert.deepEqual(SEVERITIES, ['low', 'normal', 'severe']);
  assert.equal(guessSeverity('Alfred freezes and crashes on startup'), 'severe');
  assert.equal(guessSeverity('Tiny cosmetic spacing polish idea for later', 'ask'), 'low');
  assert.equal(guessSeverity('Tiny cosmetic spacing polish', 'report'), 'normal');
  assert.equal(guessSeverity('Add a reminder for tomorrow'), 'normal');

  const store = makeStore();
  let t = 1700000000000;
  const log = new TeamLog(store, () => (t += 10000));

  const idSevere = log.sent('Alfred crashed with black screen when clicking settings', 'report');
  const idLow = log.sent('Someday polish button spacing color tweak', 'ask');
  assert.equal(log.got(idSevere, { text: 'Looking into the crash.', who: 'Gemini' }), true);
  assert.equal(log.got(idLow, { text: 'Noted for later.', who: 'Gemini' }), true);

  // Follow-ups increment mentions count
  assert.equal(log.followUp(idSevere, 'Happens on monitor 2 as well.'), true);
  assert.equal(log.got(idSevere, { text: 'Got it, checking monitor 2 bounds.', who: 'Gemini' }), true);
  assert.equal(log.get(idSevere).mentions, 2);
  assert.equal(log.get(idLow).mentions, 1);

  // Manual severity update persists across reload
  assert.equal(log.setSeverity(idLow, 'normal'), true);
  assert.equal(log.setSeverity(idLow, 'invalid'), false);

  const reloaded = new TeamLog(store, () => t);
  const v = reloaded.view('online team', idSevere);
  assert.equal(v.meta[idSevere].sev, 'severe');
  assert.equal(v.meta[idSevere].mentions, 2);
  assert.equal(v.meta[idLow].sev, 'normal');
  assert.equal(v.meta[idLow].mentions, 1);

  const spec = reloaded.buildSpec(idSevere);
  assert.match(spec, /Issue \(severe\):/);
  assert.match(spec, /Happens on monitor 2/);
});

test('Online team UI exposes severity filters, mentions sort, and Developer-Mode Build & Test trigger', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'ui', 'team.html'), 'utf8');
  const js = fs.readFileSync(path.join(__dirname, '..', 'ui', 'team.js'), 'utf8');
  const mainJs = fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8');

  assert.match(html, /id="bar"/);
  assert.match(html, /id="sevs"/);
  assert.match(html, /id="sort"/);
  assert.match(html, /Most mentioned/);
  assert.match(html, /Least mentioned/);
  assert.match(js, /Build & Test/);
  assert.match(js, /Confirm Build\?/);
  assert.match(js, /op: 'severity'/);
  assert.match(js, /op: 'build'/);
  assert.match(mainJs, /function buildFromThread/);
  assert.match(mainJs, /v\.op === 'severity'/);
  assert.match(mainJs, /v\.op === 'build'/);
});
