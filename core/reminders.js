'use strict';
// Reminders use the PC clock. They are saved, so a restart or a power cut does not lose them.
const { next } = require('./repeat');
const TEN = 6e5;
class Reminders {
  constructor(store, now = () => Date.now()) { this.store = store; this.now = now; this.d = store.load('reminders', { next: 1, items: [] }); }
  /** Old missed ones are not kept for ever. */
  trim() { const m = this.missed(); if (m.length > 60) { const go = new Set(m.slice(0, m.length - 60).map(i => i.id)); this.d.items = this.d.items.filter(i => !go.has(i.id)); } }
  save() { this.trim(); this.store.save('reminders', this.d); }
  add(text, at, kind = 'reminder') { const i = { id: this.d.next++, text, at: +at, kind, tries: 0, next: +at, state: 'set' }; this.d.items.push(i); this.save(); return i; }
  /** A reminder that comes back. r: { days, h, m, early } */
  repeat(text, r) { const at = next(r, this.now()); if (!at) return null; const i = this.add(text, at); i.repeat = { days: r.days, h: r.h, m: r.m, early: r.early || 0, ...(r.rule ? { rule: r.rule } : {}), ...(r.until ? { until: r.until } : {}) }; this.save(); return i; }
  /** Puts a repeating one on its next day. */
  /** A row that has an end: after the last time it is an ordinary reminder that is over */
  over(i) { delete i.repeat; i.state = 'missed'; }
  roll(i) { const at = next(i.repeat, Math.max(this.now(), i.at)); if (!at) return this.over(i); Object.assign(i, { at, next: at, tries: 0, state: 'set' }); }
  /** Leaves out the next time of a repeating one. */
  skip(id) { const i = this.d.items.find(x => x.id === id); if (!i?.repeat) return false; const s = i.at + i.repeat.early * 6e4; i.repeat.skip = [...(i.repeat.skip || []).slice(-20), s]; const at = next(i.repeat, this.now()); if (!at) { this.remove(id); return true; } Object.assign(i, { at, next: at, tries: 0 }); this.save(); return true; }
  /** Things to say now. busy: a call or a full-screen game, so nothing is said and nothing counts as a try. */
  due(busy = false) {
    if (busy) return [];
    const t = this.now(), out = []; let old = false;
    for (const i of this.d.items) if (i.repeat && i.state === 'set' && t > i.at + i.repeat.early * 6e4 + 36e5) { this.roll(i); old = true; } // the PC was off and the event is long over
    for (const i of this.d.items) if (i.state === 'set' && i.next <= t) { i.tries++; if (i.tries === 1) this.past?.rang(i); // see past.js
      if (i.kind === 'timer' || i.tries >= 2) { if (i.repeat) { out.push({ ...i, late: t - i.at }); this.roll(i); continue; } i.state = 'missed'; } else i.next = t + TEN; out.push({ ...i, late: t - i.at }); }
    if (out.length || old) this.save(); return out;
  }
  waiting(busy) { return busy && this.d.items.some(i => i.state === 'set' && i.next <= this.now()); }
  nextAt() { const n = this.d.items.filter(i => i.state === 'set').map(i => i.next); return n.length ? Math.min(...n) : null; }
  /** Done. A repeating one stays for its next day. */
  answer(id) { this.past?.mark(id, 'done'); const i = this.d.items.find(x => x.id === id); if (i?.repeat) { if (i.at <= this.now()) this.roll(i); if (!i.repeat) this.d.items = this.d.items.filter(x => x !== i); this.save(); return; } this.remove(id); }
  remove(id) { this.d.items = this.d.items.filter(i => i.id !== id); this.save(); }
  later(id, at) { this.past?.mark(id, 'later'); const i = this.d.items.find(x => x.id === id); if (!i) return false; if (i.repeat) { if (i.at <= this.now()) this.roll(i); if (!i.repeat) this.d.items = this.d.items.filter(x => x !== i); this.add(i.text, at); return true; } Object.assign(i, { at: +at, next: +at, tries: 0, state: 'set' }); this.save(); return true; }
  missed() { return this.d.items.filter(i => i.state === 'missed'); }
  list() { return this.d.items.filter(i => i.state === 'set').sort((a, b) => a.at - b.at); }
}
module.exports = { Reminders };
