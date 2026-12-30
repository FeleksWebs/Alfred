'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const SEAL = require('../core/seal');
const BUGINBOX = require('../core/buginbox');
const TRIAGE = require('../core/triage');
const { Talk } = require('../core/talk');

test('buginbox full lifecycle: key setup, sealed test report, decryption, status tracking, and AI copy', () => {
  const ud = fs.mkdtempSync(path.join(os.tmpdir(), 'alfred-bi-'));
  try {
    const s0 = BUGINBOX.loadState(ud, {});
    assert.equal(s0.hasKey, false);
    assert.equal(s0.items.length, 0);

    const k1 = BUGINBOX.ensureKey(ud);
    assert.equal(k1.created, true);
    assert.equal(BUGINBOX.hasKey(ud), true);
    const k2 = BUGINBOX.ensureKey(ud);
    assert.equal(k2.created, false);

    const tr = BUGINBOX.createTestReport(ud, '0.59.25');
    assert.equal(tr.ok, true);
    assert.ok(fs.existsSync(tr.file));

    const s1 = BUGINBOX.loadState(ud, {});
    assert.equal(s1.hasKey, true);
    assert.equal(s1.valid, 1);
    assert.equal(s1.counts.new, 1);
    assert.equal(s1.items.length, 1);
    assert.match(s1.items[0].title, /mishearing the word "world"/i);
    assert.equal(s1.items[0].status, 'new');

    const fp = s1.items[0].fp;
    const s2 = BUGINBOX.loadState(ud, { [fp]: 'reviewing' });
    assert.equal(s2.counts.new, 0);
    assert.equal(s2.counts.reviewing, 1);

    const s3 = BUGINBOX.loadState(ud, { [fp]: 'fixed' });
    assert.equal(s3.counts.fixed, 1);
    assert.match(BUGINBOX.formatForAI(s3.items[0]), /Fix Alfred bug report/);
    assert.match(BUGINBOX.formatForAI(s3.items[0]), /world/);
  } finally {
    fs.rmSync(ud, { recursive: true, force: true });
  }
});

test('syncGitHub strictly blocks non-owner GitHub accounts and downloads only for verified owner', () => {
  const ud = fs.mkdtempSync(path.join(os.tmpdir(), 'alfred-gh-'));
  try {
    BUGINBOX.ensureKey(ud);
    const pub = BUGINBOX.readPublicKey(ud);
    const env = SEAL.seal('Remote tester report from PC B', pub, { version: '0.59.25' });
    const envB64 = Buffer.from(JSON.stringify(env), 'utf8').toString('base64');

    // Non-owner GitHub user must be rejected before fetching any files
    const denied = BUGINBOX.syncGitHub(ud, 'CreatorUser/alfred-reports', {
      exec: (_cmd, args) => {
        if (args.includes('user')) return 'RandomStranger\n';
        throw new Error('Should never fetch repo tree for non-owner');
      }
    });
    assert.equal(denied.ok, false);
    assert.equal(denied.why, 'not-owner');
    assert.equal(denied.expected, 'CreatorUser');

    // Matching owner downloads sealed JSON and decrypts cleanly
    const ok = BUGINBOX.syncGitHub(ud, 'CreatorUser/alfred-reports', {
      exec: (_cmd, args) => {
        if (args.includes('user')) return 'CreatorUser\n';
        if (args[1].includes('git/trees')) {
          return JSON.stringify({ tree: [{ type: 'blob', path: `reports/2026-12-30/${env.id}.json` }] });
        }
        if (args[1].includes('contents/reports/')) return envB64;
        throw new Error('Unexpected gh call: ' + args.join(' '));
      }
    });
    assert.equal(ok.ok, true);
    assert.equal(ok.login, 'CreatorUser');
    assert.equal(ok.added, 1);

    const st = BUGINBOX.loadState(ud, {}, { ownerVerified: true, ownerLogin: ok.login });
    assert.equal(st.valid, 1);
    assert.match(st.items[0].text, /Remote tester report from PC B/);
  } finally {
    fs.rmSync(ud, { recursive: true, force: true });
  }
});

test('UI files use strictly plain DOM and place developer bug inbox icon in chat header before #pl', () => {
  const bugsHtml = fs.readFileSync(path.join(__dirname, '..', 'ui', 'bugs.html'), 'utf8');
  const bugsJs = fs.readFileSync(path.join(__dirname, '..', 'ui', 'bugs.js'), 'utf8');
  const chatHtml = fs.readFileSync(path.join(__dirname, '..', 'ui', 'chat.html'), 'utf8');
  const chatJs = fs.readFileSync(path.join(__dirname, '..', 'ui', 'chat.js'), 'utf8');

  assert.equal(/innerHTML|outerHTML|insertAdjacentHTML/.test(bugsJs), false, 'bugs.js must not use innerHTML');
  assert.match(bugsHtml, /id="flts"/);
  assert.match(bugsHtml, /id="q"/);
  assert.match(bugsHtml, /id="sync"/);
  assert.match(bugsHtml, /id="pin"/);

  const biIdx = chatHtml.indexOf('id="bi"');
  const plIdx = chatHtml.indexOf('id="pl"');
  assert.ok(biIdx > 0 && plIdx > biIdx, '#bi button must appear right before #pl in chat header');
  assert.match(chatHtml, /id="bi" hidden/);
  assert.match(chatJs, /\$\('bi'\)\.onclick = \(\) => go\('bugs'\)/);
  assert.match(chatJs, /bi\.hidden = !o\.dev/);
});

test('voice and chat commands open Creator Bug Inbox without stealing bug-filing phrases', () => {
  const talk = new Talk({ sir: () => 'sir' });
  for (const s of ['open bug inbox', 'show my bug inbox', 'open developer bug inbox', 'review bug reports']) {
    assert.equal(TRIAGE.ask(s), true, `Expected match: "${s}"`);
    assert.equal(talk.hear(s)?.act, 'triage', `Expected Talk act triage for "${s}"`);
  }
  assert.equal(talk.hear('send a bug report')?.act, 'report');
});

test('syncGitHub falls back to native git credential manager when gh CLI is not installed', () => {
  const ud = fs.mkdtempSync(path.join(os.tmpdir(), 'alfred-git-'));
  try {
    BUGINBOX.ensureKey(ud);
    const pub = BUGINBOX.readPublicKey(ud);
    const env = SEAL.seal('Synced via git credential manager', pub, { version: '0.59.26' });

    const missing = BUGINBOX.syncGitHub(ud, 'CreatorUser/alfred-reports', {
      exec: (cmd) => {
        if (cmd === 'gh') { const err = new Error('ENOENT'); err.code = 'ENOENT'; throw err; }
        throw new Error('remote: Repository not found.');
      }
    });
    assert.equal(missing.ok, false);
    assert.equal(missing.why, 'repo-not-found');

    const ok = BUGINBOX.syncGitHub(ud, 'CreatorUser/alfred-reports', {
      exec: (cmd, args) => {
        if (cmd === 'gh') { const err = new Error('ENOENT'); err.code = 'ENOENT'; throw err; }
        const target = args[args.length - 1];
        fs.mkdirSync(path.join(target, '.git'), { recursive: true });
        fs.mkdirSync(path.join(target, 'reports', '2026-12-30'), { recursive: true });
        fs.writeFileSync(path.join(target, 'reports', '2026-12-30', `${env.id}.json`), JSON.stringify(env));
        return '';
      }
    });
    assert.equal(ok.ok, true);
    assert.equal(ok.method, 'git');
    assert.equal(ok.added, 1);

    const st = BUGINBOX.loadState(ud, {});
    assert.equal(st.valid, 1);
    assert.match(st.items[0].text, /Synced via git credential manager/);
  } finally {
    fs.rmSync(ud, { recursive: true, force: true });
  }
});

test('fixed reports support manual Delete and auto-delete after 30 days without touching active reports', () => {
  const ud = fs.mkdtempSync(path.join(os.tmpdir(), 'alfred-del-'));
  try {
    BUGINBOX.ensureKey(ud);
    const rFixed = BUGINBOX.createTestReport(ud, '0.59.27', 'What went wrong:\nFixed bug to auto-prune after 30 days.');
    const rOpen = BUGINBOX.createTestReport(ud, '0.59.27', 'What went wrong:\nStill open bug must stay forever.');
    const rManual = BUGINBOX.createTestReport(ud, '0.59.27', 'What went wrong:\nFixed bug to delete manually right away.');
    assert.ok(rFixed.ok && rOpen.ok && rManual.ok);

    const t0 = Date.parse('2026-12-30T12:00:00Z');
    const s0 = BUGINBOX.loadState(ud, {}, { now: t0 });
    assert.equal(s0.items.length, 3);
    const fixedItem = s0.items.find(x => x.text.includes('auto-prune'));
    const openItem = s0.items.find(x => x.text.includes('Still open'));
    const manualItem = s0.items.find(x => x.text.includes('delete manually'));

    let states = {};
    states = BUGINBOX.setStatusEntry(states, fixedItem.fp, 'fixed', t0);
    states = BUGINBOX.setStatusEntry(states, manualItem.fp, 'fixed', t0);

    // Manual delete removes the fixed report file immediately
    assert.equal(BUGINBOX.deleteReport(ud, manualItem.ids), 1);
    delete states[manualItem.fp];
    assert.equal(fs.existsSync(rManual.file), false);

    // Day 29: fixed item stays with 1 day left
    const day29 = t0 + 29 * 86400 * 1000;
    const p29 = BUGINBOX.pruneExpiredFixed(ud, states, { now: day29 });
    assert.equal(p29.pruned, 0);
    const s29 = BUGINBOX.loadState(ud, p29.statusMap, { now: day29 });
    assert.equal(s29.items.length, 2);
    assert.equal(s29.items.find(x => x.fp === fixedItem.fp).daysLeft, 1);

    // Day 30+: fixed item is auto-deleted, open item remains untouched!
    const day31 = t0 + 31 * 86400 * 1000;
    const p31 = BUGINBOX.pruneExpiredFixed(ud, p29.statusMap, { now: day31 });
    assert.equal(p31.pruned, 1);
    assert.equal(fs.existsSync(rFixed.file), false);
    assert.equal(fs.existsSync(rOpen.file), true);
    const s31 = BUGINBOX.loadState(ud, p31.statusMap, { now: day31 });
    assert.equal(s31.items.length, 1);
    assert.equal(s31.items[0].fp, openItem.fp);
  } finally {
    fs.rmSync(ud, { recursive: true, force: true });
  }
});
