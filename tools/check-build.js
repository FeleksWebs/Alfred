'use strict';
// Run after every build. Loads the packed app's Windows helper for real, so a file left out by mistake is found here and not on the user's PC.
const path = require('path'), app = path.join(__dirname, '../dist/win-unpacked/resources/app'); let bad = 0; const ok = (n, f) => { try { f(); console.log('ok  ', n); } catch (e) { bad++; console.log('BAD ', n, '-', e.message.split('\n')[0]); } };
ok('helper library loads', () => { const k = require(path.join(app, 'node_modules/koffi')); if (typeof k.load !== 'function') throw new Error('empty'); k.load(process.platform === 'win32' ? 'user32.dll' : 'libc.so.6'); });
ok('Windows part is there', () => require('fs').accessSync(path.join(app, 'node_modules/@koromix/koffi-win32-x64/win32_x64/koffi.node')));
for (const f of ['win/native.js', 'core/brain.js', 'core/exam.js', 'core/talk.js', 'core/wishes.js', 'core/cover.js', 'core/hear.js', 'core/mouth.js', 'core/aloud.js', 'core/usage.js', 'core/repeat.js', 'core/open.js', 'core/calendar.js', 'core/advice.js', 'core/team.js', 'core/mail.js']) ok(f, () => require(path.join(app, f)));
for (const f of ['boot.js', 'main.js', 'preload.js', 'ui/ring.html', 'ui/chat.html', 'ui/launch.html', 'ui/ear.html', 'voice/worker.js', 'ui/ear.js', 'ui/wav.js', 'ui/memory.html', 'ui/figtree-400.woff2']) ok(f, () => require('fs').accessSync(path.join(app, f)));
process.exit(bad ? 1 : 0);
