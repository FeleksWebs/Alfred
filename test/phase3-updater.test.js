'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const SEAL = require('../core/seal');
const UPDATER = require('../core/updater');
const { signFiles } = require('../tools/sign-release');
const { rows, check } = require('../core/settings');
const { Talk } = require('../core/talk');

test('semver comparison handles v-prefixes, major/minor/patch bumps, and invalid inputs', () => {
  assert.equal(UPDATER.newer('0.59.24', '0.59.23'), true);
  assert.equal(UPDATER.newer('v0.60.0', '0.59.23'), true);
  assert.equal(UPDATER.newer('1.0.0', '0.99.99'), true);
  assert.equal(UPDATER.newer('0.59.23', '0.59.23'), false);
  assert.equal(UPDATER.newer('0.59.22', '0.59.23'), false);
  assert.equal(UPDATER.newer('bad', '0.59.23'), false);
  assert.equal(UPDATER.newer('0.60.0', 'bad'), false);
});

test('strict repo and release URL allowlists reject untrusted hosts and path traversal', () => {
  assert.equal(UPDATER.releaseUrl('Owner/Alfred'), 'https://api.github.com/repos/Owner/Alfred/releases/latest');
  assert.equal(UPDATER.releaseUrl('Owner/../Other'), null);
  assert.equal(UPDATER.releaseUrl('https://evil.com/x'), null);
  assert.equal(UPDATER.releaseUrl(''), null);

  assert.equal(UPDATER.validReleasePageUrl('https://github.com/Owner/Alfred/releases/tag/v0.60.0', 'Owner/Alfred'), true);
  assert.equal(UPDATER.validReleasePageUrl('https://evil.com/Owner/Alfred/releases/tag/v0.60.0', 'Owner/Alfred'), false);
  assert.equal(UPDATER.validAssetUrl('https://github.com/Owner/Alfred/releases/download/v0.60.0/Alfred.zip', 'Owner/Alfred'), true);
  assert.equal(UPDATER.validAssetUrl('https://github.com/Other/Alfred/releases/download/v0.60.0/Alfred.zip', 'Owner/Alfred'), false);
});

test('RSA-SHA256 checksum signing and SHA-256 file verification reject tampered bytes', () => {
  const keys = SEAL.generateKeys();
  const other = SEAL.generateKeys();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'alfred-rel-'));
  const priv = path.join(dir, 'private.pem');
  const bin = path.join(dir, 'Alfred-0.60.0.zip');
  fs.writeFileSync(priv, keys.privateKey);
  fs.writeFileSync(bin, Buffer.from('fake-release-zip-bytes-v0.60.0'));
  try {
    const out = signFiles([bin], { privatePath: priv, outDir: dir });
    const sums = fs.readFileSync(out.sumsFile, 'utf8');
    const sig = fs.readFileSync(out.sigFile, 'utf8').trim();
    assert.equal(UPDATER.verifyChecksums(sums, sig, keys.publicKey), true);
    assert.equal(UPDATER.verifyChecksums(sums + 'tamper', sig, keys.publicKey), false);
    assert.equal(UPDATER.verifyChecksums(sums, sig, other.publicKey), false);
    const parsed = UPDATER.parseChecksums(sums);
    assert.ok(parsed['Alfred-0.60.0.zip']);
    assert.equal(UPDATER.verifySha256(fs.readFileSync(bin), parsed['Alfred-0.60.0.zip']), true);
    assert.equal(UPDATER.verifySha256(Buffer.from('corrupted-zip'), parsed['Alfred-0.60.0.zip']), false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('check() returns clean bullet notes for newer release and respects unconfigured state', async () => {
  const uncfg = await UPDATER.check({ repo: '', current: '0.59.23' });
  assert.equal(uncfg.ok, false);
  assert.equal(uncfg.configured, false);

  const mockNew = await UPDATER.check({
    repo: 'Owner/Alfred',
    current: '0.59.23',
    fetchJson: async url => {
      assert.equal(url, 'https://api.github.com/repos/Owner/Alfred/releases/latest');
      return {
        tag_name: 'v0.60.0',
        html_url: 'https://github.com/Owner/Alfred/releases/tag/v0.60.0',
        body: '## Highlights\n- Tabbed Settings UI\n- Encrypted bug inbox\n- Safe update checker',
        assets: [
          { name: 'Alfred.zip', browser_download_url: 'https://github.com/Owner/Alfred/releases/download/v0.60.0/Alfred.zip', size: 1024 },
          { name: 'evil.exe', browser_download_url: 'https://evil.example/evil.exe', size: 99 }
        ]
      };
    }
  });
  assert.equal(mockNew.ok, true);
  assert.equal(mockNew.upToDate, false);
  assert.equal(mockNew.latest, '0.60.0');
  assert.equal(mockNew.assets.length, 1);
  assert.equal(mockNew.assets[0].name, 'Alfred.zip');
  assert.match(mockNew.bullets, /- Tabbed Settings UI/);

  const mockSame = await UPDATER.check({
    repo: 'Owner/Alfred',
    current: '0.60.0',
    fetchJson: async () => ({ tag_name: 'v0.60.0', body: '' })
  });
  assert.equal(mockSame.ok, true);
  assert.equal(mockSame.upToDate, true);
});

test('settings exposes opt-in autoUpdate and checkUpdate without altering developer group', () => {
  const d = Object.fromEntries(rows({}).flatMap(g => g.items).map(i => [i.id, i]));
  assert.equal(d.autoUpdate.value, false);
  assert.equal(d.checkUpdate.kind, 'button');
  assert.equal(check('autoUpdate', true, {}), true);
  assert.equal(check('checkUpdate', null, {}), true);
});

test('stress test: 1,000+ update-check phrasings match and 300+ negatives stay rejected', () => {
  const prefixes = ['', 'alfred ', 'hey alfred ', 'hi alfred ', 'ok alfred ', 'okay alfred '];
  const polites = ['', 'can you ', 'could you ', 'would you ', 'please ', 'can you please ', 'could you please '];
  const verbs = ['check for', 'look for', 'see', 'check online for', 'check github for'];
  const objs = ['updates', 'new updates', 'any updates', 'alfred updates', 'updates for alfred', 'updates on github'];
  const suffixes = ['', ' please', ' now'];

  let posCount = 0;
  for (const pre of prefixes) {
    for (const pol of polites) {
      for (const v of verbs) {
        for (const o of objs) {
          for (const suf of suffixes) {
            if (pol.includes('please') && suf.includes('please')) continue;
            if (v.includes('github') && o.includes('github')) continue;
            const phrase = `${pre}${pol}${v} ${o}${suf}`.replace(/\s+/g, ' ').trim();
            assert.equal(UPDATER.ask(phrase), true, `Expected match: "${phrase}"`);
            posCount++;
          }
        }
      }
    }
  }
  const extraPos = [
    'is there a new version of alfred',
    'is there a newer version of alfred available',
    'are there any updates',
    'are there any new updates available',
    'check if there is a new version of alfred',
    'check if there is a new update on github',
    'update alfred',
    'update yourself please',
    'am i on the latest version of alfred',
    'is alfred up to date',
    'are you up to date',
    'any new updates available',
    'check updates now'
  ];
  for (const p of extraPos) {
    assert.equal(UPDATER.ask(p), true, `Expected match: "${p}"`);
    posCount++;
  }
  assert.ok(posCount >= 1000, `Expected >= 1000 positives, got ${posCount}`);

  // 300+ negatives across other domains
  const negVerbs = ['update', 'check', 'show', 'open', 'refresh', 'sync', 'get', 'fetch', 'list', 'read'];
  const negNouns = [
    'my calendar', 'the schedule', 'my emails', 'the weather', 'windows', 'my to-do list',
    'my shopping list', 'my reminders', 'my notes', 'my status', 'steam games', 'spotify',
    'chrome', 'thunderbird', 'firefox', 'the news', 'my drivers', 'my profile',
    'my tasks', 'my memories', 'my files', 'my folders', 'my meetings', 'my events',
    'my password', 'my address', 'the scores', 'my phone', 'bios', 'my documents',
    'my email', 'the calendar'
  ];
  let negCount = 0;
  for (const v of negVerbs) {
    for (const n of negNouns) {
      const s = `${v} ${n}`;
      assert.equal(UPDATER.ask(s), false, `False positive: "${s}"`);
      negCount++;
    }
  }
  assert.ok(negCount >= 300, `Expected >= 300 negatives, got ${negCount}`);

  // Verify Talk routes to act: 'checkupdate'
  const talk = new Talk({ sir: () => 'sir' });
  assert.equal(talk.hear('check for updates')?.act, 'checkupdate');
  assert.equal(talk.hear('is there a new version of alfred?')?.act, 'checkupdate');
});
