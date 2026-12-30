'use strict';
// New skills go in while Alfred keeps running. The changed parts are loaded again, and the parts that use them; what he remembers stays where it is.
// Everything can be put back at once. What cannot be changed safely while he runs still needs a restart.
const fs = require('fs'), path = require('path');
const STILL = /^(?:boot|main|preload)\.js$|^win\/|^core\/(?:store|memory|patch|hot|skill|human|hear|mouth|overlay)\.js$|^ui\/(?:base\.css|ring\.|launch\.|ear\.|wav\.|moves\.|draw\.)/; // these run all the time or keep his memories safe
const isClass = f => typeof f === 'function' && /^class\b/.test(Function.prototype.toString.call(f)), own = o => Object.getOwnPropertyNames(o).filter(k => k !== 'constructor');
/** Which parts use which: read from the text, so also a require() inside a function counts */
function users(dir) { const m = new Map(); for (const f of fs.readdirSync(dir).filter(x => x.endsWith('.js'))) for (const x of fs.readFileSync(path.join(dir, f), 'utf8').matchAll(/require\('\.\/([\w-]+)'\)/g)) { if (!m.has(x[1])) m.set(x[1], new Set()); m.get(x[1]).add(f.slice(0, -3)); } return m; }
/** Single functions that main.js took out of a part. Those cannot be exchanged. */
function taken(main) { const m = new Map(); for (const x of main.matchAll(/\{([^{}]*)\}\s*=\s*require\('\.\/core\/([\w-]+)'\)/g)) m.set(x[2], [...(m.get(x[2]) || []), ...x[1].split(',').map(s => s.trim().split(':')[0].trim()).filter(Boolean)]); return m; }
/** files: ['core/x.js', ...], root: where he runs -> { ok, list } or { why } */
function plan(files, root) {
  const l = files.filter(f => !/^test\/|^README/.test(f)), bad = l.find(f => STILL.test(f)); if (bad) return { why: bad }; const dir = path.join(root, 'core'), use = users(dir), all = new Set(l.filter(f => /^core\//.test(f)).map(f => f.slice(5, -3))), start = new Set(all);
  for (const n of all) for (const u of use.get(n) || []) all.add(u); const text = fs.readFileSync(path.join(root, 'main.js'), 'utf8'), main = taken(text);
  for (const n of all) { if (STILL.test(`core/${n}.js`)) return { why: `core/${n}.js uses it` }; if (['exam', 'stress'].includes(n) && !start.has(n)) continue; const file = path.join(dir, n + '.js'), t = main.get(n); if (start.has(n) && text.includes(`require('./core/${n}')`) && typeof require.cache[fs.existsSync(file) ? require.resolve(file) : file]?.exports === 'function') return { why: `${n} is one function` }; if (!t) continue; const o = fs.existsSync(file) ? require.cache[require.resolve(file)]?.exports : null; if (o && t.some(k => !isClass(o[k]))) return { why: `main.js uses parts of ${n}` }; }
  return { ok: true, list: [...all], ui: l.filter(f => /^ui\//.test(f)) };
}
/** The text that makes a new one of a class: when that changed, the old ones in use would miss something */
const making = c => { const s = Function.prototype.toString.call(c), i = s.indexOf('constructor('); return i < 0 ? '' : s.slice(i).split(/\n  (?:\/\*\*|(?:async |get |set |static )?\w+\()/)[0]; };
/** Every form of a class there has been: things made from any of them get the new abilities */
const LINE = new Map(); function line(k, c, was, now) { const id = `${k}|${c}`, l = LINE.get(id) || []; if (!l.includes(was)) l.push(was); LINE.set(id, [...l, now]); return l.filter(a => a !== now).map(a => [a, now]); }
/** Loads the parts again. The old objects stay and get the new abilities, so that everybody who holds one has the new one. -> { undo } or throws, and then all is as it was */
function swap(list, root, { may = ['Talk'] } = {}) {
  const file = n => path.join(root, 'core', n + '.js'), old = new Map(), keep = []; for (const n of list) { const id = file(n), k = fs.existsSync(id) ? require.resolve(id) : id; if (require.cache[k]) old.set(k, require.cache[k]); delete require.cache[k]; }
  const back = () => { for (const f of keep.reverse()) f(); for (const n of list) delete require.cache[path.resolve(file(n))]; for (const [k, m] of old) require.cache[k] = m; };
  try {
    const fresh = new Map(); for (const n of list) if (fs.existsSync(file(n))) fresh.set(require.resolve(file(n)), require(file(n)));
    for (const [k, now] of fresh) { const was = old.get(k)?.exports; if (!was || typeof was !== 'object' || was === now) continue;
      for (const c of Object.keys(was)) if (isClass(was[c]) && isClass(now[c]) && !may.includes(c) && making(was[c]) !== making(now[c])) throw new Error(`${c} is made in another way now`);
      for (const c of Object.keys(was)) if (isClass(was[c]) && isClass(now[c])) for (const [a, b] of line(k, c, was[c].prototype, now[c].prototype)) { const d = Object.getOwnPropertyDescriptors(a); keep.push(() => { for (const x of own(a)) if (!(x in d)) delete a[x]; for (const x of own(d)) if (x !== 'constructor') Object.defineProperty(a, x, d[x]); }); for (const x of own(b)) Object.defineProperty(a, x, Object.getOwnPropertyDescriptor(b, x)); }
      const d = { ...was }; keep.push(() => { for (const x of Object.keys(was)) delete was[x]; Object.assign(was, d); }); for (const x of Object.keys(was)) if (!(x in now)) delete was[x]; Object.assign(was, now); require.cache[k].exports = was; }
    return { undo: back, fresh };
  } catch (e) { back(); throw e; }
}
/** Sentences that must still work, tried on an empty Alfred. talk: makes one -> null or what is wrong */
function check(make) {
  for (const [t, ok] of [['what time is it', r => /\d\d:\d\d/.test(r.say)], ['add wash the car to my list', r => r.act === 'todo'], ["what's on my list", r => /car/i.test(r.say)], ['undo', r => !!r.say], ['remind me in 10 minutes to stretch', r => !!r.say && !r.unknown], ['go away', r => /^(?:hide|stage)$/.test(r.act)], ['why is the sky blue', r => !!r.unknown || r.say === '' || !!r.act], ['set a timer for 5 minutes', r => !!r.say && !r.unknown]]) { const k = make(); if (t.startsWith("what's") || t === 'undo') k.hear('add wash the car to my list'); let r; try { r = k.hear(t); } catch (e) { return `${t}: ${e.message}`; } if (!r || !ok(r)) return t; }
  return null;
}
module.exports = { plan, swap, check };
