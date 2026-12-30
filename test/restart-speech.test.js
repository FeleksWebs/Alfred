'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');

test('main.js waits for Alfred to finish speaking before restarting', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8');
  assert.match(src, /const mouthSpeaking = \(\) => !!\(mouth && \(mouth\.on \|\| mouth\.busy \|\| mouth\.queue\?\.length \|\| mouth\.sound\?\.length\)\);/);
  assert.match(src, /async function restartAfterSpeech\(maxMs = 12000\)/);
  assert.match(src, /while \(mouthSpeaking\(\) && Date\.now\(\) < deadline\)/);
  assert.match(src, /reply\(S\('One moment, \{sir\}\.'\)\); restartAfterSpeech\(\); return;/);
  assert.match(src, /const hardBusy = \(\) =>[\s\S]*mouthSpeaking\(\)/);
  assert.doesNotMatch(src, /reply\(S\('One moment, \{sir\}\.'\)\); setTimeout\(\(\) => \{ app\.relaunch\(\); app\.quit\(\); \}, 1200\);/);
});
