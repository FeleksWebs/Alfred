'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const SETUP = require('../core/setup');
const { rows, check } = require('../core/settings');

test('detectEnvironment adapts cleanly when Thunderbird is missing vs installed and hardware varies', () => {
  const fresh = SETUP.detectEnvironment({
    pcSpecs: { gpus: [{ name: 'RTX 4070', gb: 12 }], ram: 32 },
    mailThere: false,
    models: [],
    detectedAIs: ['claude'],
    set: {}
  });
  assert.equal(fresh.tbFound, false);
  assert.equal(fresh.smartFit, true);
  assert.equal(fresh.hasSmart, false);
  assert.equal(fresh.defaults.aiChoice, 'smart');
  assert.equal(fresh.defaults.connectTb, false);
  assert.deepEqual(fresh.detectedAIs, ['claude']);

  const withTb = SETUP.detectEnvironment({
    pcSpecs: { gpus: [], ram: 8 },
    mailThere: true,
    models: ['qwen3.5:9b'],
    detectedAIs: [],
    set: { sir: 'Alex', musicAt: 'youtube', autoUpdate: true }
  });
  assert.equal(withTb.tbFound, true);
  assert.equal(withTb.hasSmart, true);
  assert.equal(withTb.defaults.aiChoice, 'keep');
  assert.equal(withTb.defaults.addressMode, 'name');
  assert.equal(withTb.defaults.userName, 'Alex');
  assert.equal(withTb.defaults.musicAt, 'youtube');
  assert.equal(withTb.defaults.autoUpdate, true);
});

test('applyChoices sanitizes inputs, supports skipping optional features, and triggers smart download only when needed', () => {
  const r1 = SETUP.applyChoices({ size: 'normal' }, {
    addressMode: 'name',
    userName: 'Sam\x00<script>',
    login: true,
    aiChoice: 'smart',
    aloud: 'asked',
    connectTb: false,
    calDir: '',
    onlineMode: 'none',
    musicAt: 'spotify',
    privateFolders: ['D:\\Private', 'D:\\Private', ''],
    autoUpdate: true
  }, { hasSmart: false });

  assert.equal(r1.nextSet.sir, 'Samscript');
  assert.equal(r1.nextSet.login, true);
  assert.equal(r1.nextSet.online, false);
  assert.deepEqual(r1.nextSet.private, ['D:\\Private']);
  assert.equal(r1.nextSet.autoUpdate, true);
  assert.equal(r1.nextSet.setupDone, true);
  assert.equal(r1.wantSmartDownload, true);

  // Skip offline AI + no title
  const r2 = SETUP.applyChoices({}, {
    addressMode: 'none',
    aiChoice: 'off',
    aloud: 'never',
    onlineMode: 'auto',
    calDir: 'D:\\Calendars'
  }, { hasSmart: true });
  assert.equal(r2.nextSet.sir, '');
  assert.equal(r2.nextSet.model, 'off');
  assert.equal(r2.nextSet.aloud, 'never');
  assert.equal(r2.nextSet.online, true);
  assert.equal(r2.nextSet.calDir, 'D:\\Calendars');
  assert.equal(r2.wantSmartDownload, false);
});

test('setup UI uses strictly plain DOM, includes all 5 stages, Thunderbird guidance, and Skip button', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'ui', 'setup.html'), 'utf8');
  const js = fs.readFileSync(path.join(__dirname, '..', 'ui', 'setup.js'), 'utf8');
  assert.equal(/innerHTML|outerHTML|insertAdjacentHTML/.test(js), false, 'setup.js must not use innerHTML');
  assert.match(html, /id="steps"/);
  assert.match(html, /id="skip"/);
  assert.match(html, /id="next"/);
  assert.match(js, /Mozilla Thunderbird \(Recommended for Email & Calendar\)/);
  assert.match(js, /Get Thunderbird \(Free\)/);
  assert.match(js, /Skip Offline AI for now/);
  assert.equal(SETUP.STAGES.length, 5);
  assert.equal(SETUP.THUNDERBIRD_URL, 'https://www.thunderbird.net/');

  const d = Object.fromEntries(rows({}).flatMap(g => g.items).map(i => [i.id, i]));
  assert.equal(d.setupWizard.kind, 'button');
  assert.equal(check('setupWizard', null, {}), true);
});
