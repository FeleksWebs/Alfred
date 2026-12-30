'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const SEAL = require('../core/seal');
const TRIAGE = require('../core/triage');
const triageCli = require('../tools/triage-reports');
const { Talk } = require('../core/talk');

test('end-to-end PC B seal -> disk -> PC A decrypt, deduplicate, and format bullet digest', () => {
  const keys = SEAL.generateKeys();
  const wrong = SEAL.generateKeys();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'alfred-tr-'));
  const priv = path.join(dir, 'private.pem');
  const inbox = path.join(dir, 'reports', '2026-12-30');
  fs.mkdirSync(inbox, { recursive: true });
  fs.writeFileSync(priv, keys.privateKey);

  try {
    // 3 duplicates of same issue (different versions/timestamps), 1 distinct issue, 1 wrong-key, 1 corrupt JSON
    const e1 = SEAL.seal('Calendar snaps slightly off screen on monitor 2 (0.59.22).', keys.publicKey, { version: '0.59.22' });
    const e2 = SEAL.seal('Calendar snaps slightly off screen on monitor 2 (0.59.23).', keys.publicKey, { version: '0.59.23' });
    const e3 = SEAL.seal('Calendar snaps slightly off screen on monitor 2.', keys.publicKey, { version: '0.59.23' });
    const e4 = SEAL.seal('Voice mic stops early when whispering.', keys.publicKey, { version: '0.59.24' });
    const eBadKey = SEAL.seal('Cannot decrypt with PC A key', wrong.publicKey, { version: '0.59.24' });

    fs.writeFileSync(path.join(inbox, `${e1.id}.json`), JSON.stringify(e1));
    fs.writeFileSync(path.join(inbox, `${e2.id}.json`), JSON.stringify(e2));
    fs.writeFileSync(path.join(inbox, `${e3.id}.json`), JSON.stringify(e3));
    fs.writeFileSync(path.join(inbox, `${e4.id}.json`), JSON.stringify(e4));
    fs.writeFileSync(path.join(inbox, `${eBadKey.id}.json`), JSON.stringify(eBadKey));
    fs.writeFileSync(path.join(inbox, 'corrupt.json'), '{not-valid-json');

    const outFile = path.join(dir, 'digest.md');
    const { result, markdown } = triageCli.run({ dir: path.join(dir, 'reports'), keyPath: priv, outFile });

    assert.equal(result.total, 6);
    assert.equal(result.valid, 4);
    assert.equal(result.skipped, 2);
    assert.equal(result.unique, 2);
    assert.equal(result.groups[0].count, 3);
    assert.match(result.groups[0].summary, /Calendar snaps slightly off screen/);
    assert.equal(result.groups[1].count, 1);
    assert.match(result.groups[1].summary, /Voice mic stops early/);

    const chat = TRIAGE.formatChat(result);
    assert.match(chat, /4 reports \(2 unique, 2 skipped\):/);
    assert.match(chat, /- Calendar snaps slightly off screen.*\(3x\)/);
    assert.match(chat, /- Voice mic stops early/);

    assert.ok(fs.existsSync(outFile));
    assert.match(markdown, /# Alfred Bug Report Triage Digest/);
    assert.match(markdown, /Count: 3/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('triage.ask matches 300+ triage commands and rejects filing/other commands', () => {
  const prefixes = ['', 'alfred ', 'hey alfred ', 'could you ', 'can you please '];
  const verbs = ['review', 'triage', 'decrypt', 'check', 'show', 'show me', 'read', 'inspect', 'list'];
  const mods = ['', 'incoming ', 'new ', 'encrypted ', 'pending ', 'the ', 'all '];
  const nouns = ['bug reports', 'error reports', 'problem reports', 'issue reports'];
  let pos = 0;
  for (const pre of prefixes) {
    for (const v of verbs) {
      for (const m of mods) {
        for (const n of nouns) {
          const phrase = `${pre}${v} ${m}${n}`.replace(/\s+/g, ' ').trim();
          assert.equal(TRIAGE.ask(phrase), true, `Expected triage match: "${phrase}"`);
          pos++;
        }
      }
    }
  }
  assert.ok(pos >= 300, `Expected >= 300 positives, got ${pos}`);

  const negatives = [
    'send a bug report',
    'file a bug report',
    'make a bug report',
    'write a bug report',
    'report a bug',
    'i want to report a bug',
    'check my emails',
    'review my calendar',
    'show my to-do list',
    'check for updates',
    'show my reminders',
    'open settings'
  ];
  for (const n of negatives) {
    assert.equal(TRIAGE.ask(n), false, `False positive: "${n}"`);
  }

  const talk = new Talk({ sir: () => 'sir' });
  assert.equal(talk.hear('review bug reports')?.act, 'triage');
  assert.equal(talk.hear('check incoming bug reports')?.act, 'triage');
  assert.equal(talk.hear('send a bug report')?.act, 'report');
});
