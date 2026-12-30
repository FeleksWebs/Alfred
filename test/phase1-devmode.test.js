'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), cp = require('node:child_process'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const AIS = require('../core/ais');
const SETTINGS = require('../core/settings');
const { Team } = require('../core/team');

const byId = groups => Object.fromEntries(groups.flatMap(g => g.items).map(i => [i.id, i]));

test('Phase 1 Developer Mode: OFF by default for public downloads, toggleable in Settings', () => {
  const pub = SETTINGS.rows({ buildersPC: false });
  assert.equal(byId(pub).devMode.value, false);
  assert.equal(pub.some(g => g.group === 'For the builders'), false);
  assert.equal(SETTINGS.check('devMode', true, { buildersPC: false }), true);
  assert.equal(SETTINGS.check('orders', true, { buildersPC: false }), false);
  assert.equal(SETTINGS.check('stressTest', null, { buildersPC: false }), false);

  // User on any PC can turn Developer Mode ON in Settings
  const optedIn = SETTINGS.rows({ buildersPC: false, devMode: true });
  assert.equal(byId(optedIn).devMode.value, true);
  assert.equal(optedIn.some(g => g.group === 'For the builders'), true);
  assert.equal(SETTINGS.check('orders', true, { buildersPC: false, devMode: true }), true);
  assert.equal(SETTINGS.check('stressTest', null, { buildersPC: false, devMode: true }), true);

  // Builder PC defaults ON, and can still turn Developer Mode OFF explicitly
  const builderDefault = SETTINGS.rows({ buildersPC: true });
  assert.equal(byId(builderDefault).devMode.value, true);
  assert.equal(builderDefault.some(g => g.group === 'For the builders'), true);

  const builderOff = SETTINGS.rows({ buildersPC: true, devMode: false });
  assert.equal(byId(builderOff).devMode.value, false);
  assert.equal(builderOff.some(g => g.group === 'For the builders'), false);
  assert.equal(SETTINGS.check('orders', true, { buildersPC: true, devMode: false }), false);
});

test('Phase 1 Connected AIs: allowlists recognized AI CLIs only and works with zero AIs', () => {
  assert.equal(AIS.detectKind('C:\\Tools\\claude.exe'), 'claude');
  assert.equal(AIS.detectKind('C:\\Tools\\agy.exe'), 'gemini');
  assert.equal(AIS.detectKind('C:\\Tools\\gemini.cmd'), 'gemini');
  assert.equal(AIS.detectKind('C:\\Tools\\codex.exe'), 'chatgpt');
  assert.equal(AIS.detectKind('C:\\Tools\\copilot.exe'), 'copilot');

  // Arbitrary executables are rejected
  for (const bad of ['C:\\Windows\\System32\\cmd.exe', 'powershell.exe', 'notepad.exe', 'C:\\evil\\hack.exe', '', null]) {
    assert.equal(AIS.detectKind(bad), null, `must reject ${bad}`);
  }

  // Zero AIs connected works cleanly in Settings
  const emptyState = { ai: { found: [], custom: {}, enabled: {}, preferred: 'auto' } };
  const emptyRows = byId(SETTINGS.rows(emptyState));
  assert.ok(emptyRows.aiConnect);
  assert.equal(emptyRows.aiFirst, undefined);
  assert.equal(emptyRows.aiReset, undefined);
  assert.match(emptyRows.aiConnect.help, /works offline/i);
  assert.equal(SETTINGS.check('aiConnect', null, emptyState), true);

  // With Claude + Gemini connected, preferred AI & per-AI toggles validate cleanly
  const bothState = { ai: { found: ['claude', 'gemini'], custom: { claude: 'C:\\Tools\\claude.exe' }, enabled: { claude: true, gemini: false }, preferred: 'claude' } };
  const bothRows = byId(SETTINGS.rows(bothState));
  assert.equal(bothRows.aiFirst.value, 'claude');
  assert.equal(bothRows['ai-claude'].value, true);
  assert.equal(bothRows['ai-gemini'].value, false);
  assert.ok(bothRows.aiReset);
  assert.equal(SETTINGS.check('aiFirst', 'claude', bothState), true);
  assert.equal(SETTINGS.check('aiFirst', 'copilot', bothState), false);
  assert.equal(SETTINGS.check('ai-claude', false, bothState), true);
  assert.equal(SETTINGS.check('aiReset', null, bothState), true);
});

test('Phase 1 Team respects custom paths, per-AI toggles, and preferred AI ordering', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'alfred-ai-'));
  const customClaude = path.join(tmp, 'claude.exe');
  fs.writeFileSync(customClaude, 'stub');
  try {
    const t = new Team({
      find: k => (k === 'gemini' ? customClaude : null),
      customPaths: { claude: customClaude },
      enabled: { claude: true, gemini: true },
      preferred: 'claude'
    });
    assert.deepEqual(t.who(), ['claude', 'gemini']);
    t.configure({ preferred: 'gemini' });
    assert.deepEqual(t.who(), ['gemini', 'claude']);
    t.configure({ enabled: { claude: true, gemini: false } });
    assert.deepEqual(t.who(), ['claude']);
    t.configure({ enabled: { claude: false, gemini: false } });
    assert.deepEqual(t.who(), []);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('Phase 1 public release check passes cleanly on project', () => {
  const r = cp.spawnSync(process.execPath, [path.join(__dirname, '..', 'tools', 'check-public.js')], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr || r.stdout);
  assert.match(r.stdout, /Public release check PASSED/);
});
