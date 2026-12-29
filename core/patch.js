'use strict';
// A change to Alfred that the AI team has written: read it, look whether it is allowed, and try it on a copy. The AIs only write text; this code alone touches files.
const path = require('path'), vm = require('vm');
const OKAY = /^(?:main\.js|preload\.js|README\.md|core\/[\w-]+\.js|ui\/[\w-]+\.(?:js|html|css)|win\/[\w-]+\.js|test\/[\w-]+\.test\.js)$/;
// These never come in by themselves: other programs, the internet, deleting, strange code. A builder has to look at such a change.
const RISKY = [[/child_process|\bexecFile\b|\bspawn\b|\bfork\(|shell\.(?:openExternal|openPath|trashItem)/, 'starts other programs'], [/\beval\s*\(|new Function\b|\bvm\b\s*[.=]|executeJavaScript/, 'runs changing code'], [/require\(\s*['"](?:node:)?(?:net|http|https|http2|dgram|tls|dns|cluster|inspector)['"]|\bfetch\s*\(|XMLHttpRequest|WebSocket|https?:\/\/(?!example\.)/, 'uses the internet'], [/\b(?:rm|rmdir|unlink|rename|truncate)(?:Sync)?\s*\(/, 'deletes or moves files'], [/smtp|sendMail|\bmailto:/i, 'sends email'], [/desktopCapturer|getUserMedia|setLoginItemSettings|globalShortcut|HKEY_|\breg(?:\.exe)?\s+add/i, 'watches or changes Windows'], [/nodeIntegration|contextIsolation|webSecurity|Content-Security-Policy|sandbox\s*:/, 'weakens the protection'], [/require\(\s*[^'")\s]|\bimport\s*\(/, 'loads code that cannot be seen'], [/process\.(?:env|binding|dlopen)/, 'reads the system'], [/uncaughtException|builders|build\.json|patch\.js|skill\.js/, 'changes the way he is built']];
/** The answer of the AI -> { plan, tries, files: [{ file, make } | { file, old, now }] } or { big: why } or { bad: why } */
function read(text) {
  const t = String(text).replace(/\r\n/g, '\n'), big = t.match(/^\s*TOO BIG:\s*(.+)$/mi); if (big) return { big: big[1].trim().slice(0, 300) };
  const plan = (t.match(/^\s*\**PLAN:?\**:?\s*(.+)$/mi) || [])[1], tries = (t.match(/^\s*\**TRY:?\**:?\s*(.+)$/mi) || [])[1], files = [];
  for (const m of t.matchAll(/^@@@ (NEW|CHANGE) ([^\n]+)\n([\s\S]*?)^@@@ END[^\n]*$/gm)) { const file = m[2].trim().replace(/\\/g, '/').replace(/^\.\//, ''); if (m[1] === 'NEW') { files.push({ file, make: m[3] }); continue; } const p = m[3].match(/^<<<<<<< OLD\n([\s\S]*?)\n?^=======\n([\s\S]*?)\n?^>>>>>>> NEW\s*$/m); if (!p) return { bad: `The change of ${file} is not complete` }; files.push({ file, old: p[1], now: p[2] }); }
  if (!plan) return { bad: 'There is no PLAN line' }; if (!files.length) return { bad: 'There is no change in the answer' }; return { plan: plan.trim().slice(0, 300), tries: tries ? tries.split('|').map(x => x.trim().replace(/^["']|["']$/g, '')).filter(Boolean).slice(0, 4) : [], files };
}
/** Is it allowed? -> null or the reason why not */
function wrong(p) {
  if (p.files.length > 14) return 'too many files'; let size = 0;
  for (const f of p.files) { if (!OKAY.test(f.file) || f.file.includes('..')) return `it touches ${f.file}`; if (/^(?:core\/(?:patch|skill|memory)|test\/(?:patch|skill))/.test(f.file)) return `it touches ${f.file}`; const now = f.make ?? f.now, was = f.old || ''; size += now.length; for (const [x, why] of RISKY) { const g = new RegExp(x.source, x.flags.includes('i') ? 'gi' : 'g'); if ((now.match(g) || []).length > (was.match(g) || []).length) return `it ${why}`; } }
  if (size > 60000) return 'too large'; if (!p.files.some(f => /^test\//.test(f.file))) return 'it has no test'; return null;
}
/** get(file) -> text or null. -> { out: Map(file -> text) } or { bad } */
function apply(p, get) {
  const out = new Map(); for (const f of p.files) { const have = out.has(f.file) ? out.get(f.file) : get(f.file); if (f.make !== undefined) { if (have !== null && !/^test\//.test(f.file)) return { bad: `${f.file} is there already, use CHANGE` }; out.set(f.file, f.make); continue; } if (have === null) return { bad: `${f.file} does not exist` }; const s = have.replace(/\r\n/g, '\n'), n = s.split(f.old).length - 1; if (!f.old.trim() || n !== 1) return { bad: `The OLD text for ${f.file} is there ${n} times, it must be there once: ${f.old.slice(0, 120)}` }; out.set(f.file, s.replace(f.old, () => f.now)); }
  for (const [file, text] of out) if (file.endsWith('.js')) { try { new vm.Script(`(function (exports, require, module, __filename, __dirname) {${text.replace(/^#!.*/, '')}\n})`, { filename: path.basename(file) }); } catch (e) { return { bad: `${file}: ${e.message}` }; } } return { out };
}
const next = v => v.replace(/(\d+)(?!.*\d)/, n => +n + 1);
module.exports = { read, wrong, apply, next, RISKY };
