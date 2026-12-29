'use strict';
// The first thing that runs. After the AI team has built a new skill into Alfred, it makes sure that he still starts: if not, the old files come back by themselves.
const fs = require('fs'), path = require('path'), { app } = require('electron');
app.setName('Alfred Desk Buddy'); if (process.env.ALFRED_DATA) app.setPath('userData', process.env.ALFRED_DATA);
const note = () => path.join(app.getPath('userData'), 'build.json');
const read = () => { try { return JSON.parse(fs.readFileSync(note(), 'utf8')); } catch { return null; } }, save = b => { try { fs.writeFileSync(note(), JSON.stringify(b)); } catch { /* then without */ } };
/** Every file as it was before the build. New files are emptied of their use by the old main files, and stay. */
function back(b) { for (const f of b.files || []) for (const root of b.roots) { try { if (f.old) fs.copyFileSync(path.join(b.dir, f.file), path.join(root, f.file)); } catch { /* the next one */ } } save({ ...b, state: 'undone' }); }
const b = read();
if (b?.state === 'trying') { if (b.tries >= 1) back(b); else save({ ...b, tries: (b.tries || 0) + 1 }); }
try { require('./main.js'); } catch (e) { const n = read(); if (n?.state !== 'trying') throw e; back(n); app.relaunch(); app.exit(0); }
