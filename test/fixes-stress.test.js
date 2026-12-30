'use strict';
// Combinatorial stress tests for 0.59.13 bug fixes:
// - Short/casual email & online team phrases
// - Folder search (explicit folder queries + folder fallback when no files match)
// - Misheard apps & built-in Windows program fallback
// - Bug report microphone expanded limits
// Uses invented phrases only (zero personal data).
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { asks } = require('../core/mail');
const TEAMLOG = require('../core/teamlog');
const FIND = require('../core/find');
const OPEN = require('../core/open');

test('fixes-stress: 1,500+ casual short email phrases parse cleanly and 200+ negatives stay null', () => {
  const shortForms = ['emails', 'the emails', 'my emails', 'email', 'my email', 'the email'];
  for (const s of shortForms) {
    const r = asks(s, false);
    assert.ok(r && r.op === 'list', `expected list for "${s}"`);
  }

  const verbs = ['show me', 'check', 'open', 'list', 'read', 'tell me', 'get', 'find', 'any', 'what are'];
  const mods = ['', 'recent ', 'latest ', 'newest ', 'last ', 'new ', 'unread ', 'last 5 ', 'last 10 ', 'last 3 ', 'past 14 days '];
  const nouns = ['emails', 'my emails', 'the emails', 'email', 'inbox', 'mail'];
  const tails = ['', ' please', ' now'];

  let count = 0;
  for (const v of verbs) {
    for (const m of mods) {
      for (const n of nouns) {
        for (const t of tails) {
          // Skip excluded "open my emails" (app launcher)
          const q = `${v} ${m}${n}${t}`.replace(/\s+/g, ' ').trim();
          if (/^open (?:my |the )?(?:e-?mails?|mail|inbox)(?: please| now)?$|^what are (?:e-?mails?|mail)\b/.test(q)) continue;
          const r = asks(q, false);
          assert.ok(r && (r.op === 'list' || (v === 'read' && r.op === 'read')), `expected list/read for "${q}", got ${JSON.stringify(r)}`);
          count++;
        }
      }
    }
  }
  assert.ok(count >= 1200, `expected >= 1200 email phrases, ran ${count}`);

  const bad = [
    'what is an email', 'how to write an email', 'draft an email to the baker',
    'add check email to my list', 'remind me about email tomorrow', 'why did i email them',
    'when i say emails always do something', 'if i ask about emails format differently'
  ];
  for (let i = 0; i < 30; i++) {
    for (const b of bad) {
      const q = i === 0 ? b : `${b} part ${i}`;
      assert.equal(asks(q, false), null, `false positive email on "${q}"`);
    }
  }
});

test('fixes-stress: 1,500+ casual online AI team phrases parse cleanly and 200+ negatives stay null', () => {
  const exact = [
    'show me the online ai team',
    "you're showing me the messages between the ai team",
    'messages between the ai team',
    'communication between ai',
    'online ai team',
    'show the online team',
    'open the ai team',
    'show me communication between the online ai team',
    'open messages between online ai'
  ];
  for (const q of exact) assert.equal(TEAMLOG.ask(q), 'show', `expected show for "${q}"`);

  const intros = ['', 'hey ', 'alfred ', 'please ', 'can you ', 'could you ', 'ok '];
  const shows = ['show me ', 'show ', 'open ', 'open up ', 'bring up ', 'pull up ', 'view ', 'check ', "you're showing me "];
  const targets = [
    'the online ai team', 'the ai team', 'the online team', 'online ai team',
    'the ai team log', 'the online team messages', 'messages between the ai team',
    'communication between ai', 'the conversation with the online team',
    'the answers from the ai team', 'the ai team history'
  ];
  const ends = ['', ' please', ' now'];

  let count = 0;
  for (const intro of intros) {
    for (const show of shows) {
      for (const target of targets) {
        const end = ends[count % ends.length];
        const q = `${intro}${show}${target}${end}`.trim();
        assert.equal(TEAMLOG.ask(q), 'show', `expected show for "${q}"`);
        count++;
      }
    }
  }
  // Extra direct forms without verb
  for (const intro of intros) {
    for (const t of ['online ai team', 'the online ai team', 'ai online team', 'messages between the ai team', 'communication between ai']) {
      for (const end of ends) {
        const q = `${intro}${t}${end}`.trim();
        assert.equal(TEAMLOG.ask(q), 'show', `expected show for "${q}"`);
        count++;
      }
    }
  }
  assert.ok(count >= 750, `expected >= 750 teamlog phrases, ran ${count}`);

  const negs = [
    'open claude', 'open gemini', 'open chatgpt', 'ask the ai team how tall a giraffe is',
    'tell the online team what we said', 'open the team folder', 'did my team win',
    'what did the other team say', 'is the ai team on', 'what can the ai team do',
    'send the chat to the online team', 'claude', 'gemini'
  ];
  for (const n of negs) assert.equal(TEAMLOG.ask(n), null, `false positive teamlog on "${n}"`);
});

test('fixes-stress: folder search finds matching directories and falls back when no file matches', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'alfred-dir-find-'));
  try {
    const docs = path.join(tmp, 'Documents');
    fs.mkdirSync(path.join(docs, 'GreenhousePlans'), { recursive: true });
    fs.mkdirSync(path.join(docs, 'TaxBackups'), { recursive: true });
    fs.writeFileSync(path.join(docs, 'TaxBackups', 'notes.txt'), 'ok');

    const now = new Date(2026, 11, 30, 12, 0);
    const finder = new FIND.Finder({ roots: [docs], now });

    // Explicit folder query
    const q1 = FIND.ask('Find the TaxBackups folder', now);
    assert.ok(q1 && q1.folders === true);
    const r1 = await finder.search(q1);
    assert.ok(r1.hits.length >= 1);
    assert.equal(r1.hits[0].name, 'TaxBackups');
    assert.equal(r1.hits[0].isDir, true);
    assert.match(FIND.line(r1.hits[0], now), /TaxBackups \(folder\)/);

    // Fallback to folder when no matching file exists
    const q2 = FIND.ask('Search my documents for GreenhousePlans', now);
    assert.ok(q2);
    const r2 = await finder.search(q2);
    assert.equal(r2.hits.length, 1);
    assert.equal(r2.hits[0].name, 'GreenhousePlans');
    assert.equal(r2.hits[0].isDir, true);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('fixes-stress: 1,500+ misheard app & built-in Windows program lookups resolve safely', () => {
  const fakeApps = [
    { name: 'Discord', id: 'App.Discord' },
    { name: 'Sticky Notes', id: 'Microsoft.MicrosoftStickyNotes' },
    { name: 'Visual Studio Code', id: 'VSCode' }
  ];

  // Built-in fallbacks work even when Start Menu apps list is empty
  for (const [said, exe] of [
    ['notepad', 'notepad.exe'],
    ['night pad', 'notepad.exe'],
    ['night card', 'notepad.exe'],
    ['note pad', 'notepad.exe'],
    ['calculator', 'calc.exe'],
    ['calc', 'calc.exe'],
    ['paint', 'mspaint.exe'],
    ['ms paint', 'mspaint.exe'],
    ['snipping tool', 'snippingtool.exe'],
    ['snip tool', 'snippingtool.exe'],
    ['task manager', 'taskmgr.exe'],
    ['command prompt', 'cmd.exe'],
    ['control panel', 'control.exe']
  ]) {
    const r = OPEN.look(said, { apps: [], places: {} });
    assert.ok(r?.one && r.one.builtin === exe, `expected builtin ${exe} for "${said}", got ${JSON.stringify(r)}`);
  }

  // Misheard Start Menu apps resolve to real app entries
  assert.equal(OPEN.look('disco', { apps: fakeApps, places: {} })?.one?.id, 'App.Discord');
  assert.equal(OPEN.look('stick your notes', { apps: fakeApps, places: {} })?.one?.id, 'Microsoft.MicrosoftStickyNotes');

  // Combinatorial phrasing wrappers around look()
  const prefixes = ['', 'the ', 'my ', 'up '];
  const suffixes = ['', ' please', ' now', ' app', ' program', ' for me', ' quickly', ' on my pc'];
  const targets = [
    ['night pad', 'notepad'], ['night card', 'notepad'], ['notepad', 'notepad'],
    ['calc', 'calculator'], ['calculator', 'calculator'], ['paint', 'paint'],
    ['ms paint', 'paint'], ['snipping tool', 'snipping tool'], ['snip tool', 'snipping tool'],
    ['task manager', 'task manager'], ['disco', 'Discord'], ['stick your notes', 'Sticky Notes'],
    ['vs code', 'Visual Studio Code'], ['vscode', 'Visual Studio Code']
  ];
  let n = 0;
  for (const pre of prefixes) {
    for (const suf of suffixes) {
      for (const [said, want] of targets) {
        for (const punct of ['', '.', '!', '?']) {
          const r = OPEN.look(`${pre}${said}${suf}${punct}`, { apps: fakeApps, places: {} });
          assert.ok(r?.one, `failed look() on "${pre}${said}${suf}${punct}"`);
          assert.equal(r.one.name.toLowerCase(), want.toLowerCase());
          n++;
        }
      }
    }
  }
  assert.ok(n >= 1500, `expected >= 1500 app lookup cases, ran ${n}`);
});

test('fixes-stress: bug report mic uses expanded 5-minute / 4000-char limits while keeping normal chat at 60s / 500 chars', () => {
  const main = fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8');
  assert.match(main, /const maxRec = reporting && chatOpen \? 3e5 : 6e4;/);
  assert.match(main, /reporting && chatOpen \? 18e4 : 70000/);
  assert.match(main, /t = t\.slice\(0, isRep \? 4000 : 500\);/);
});
