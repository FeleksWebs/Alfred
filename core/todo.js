'use strict';
const { iso, addDays } = require('./dates');
class Todo {
  constructor(store, now = () => new Date()) { this.store = store; this.now = now; this.d = store.load('todo', { next: 1, items: [] }); }
  save() { this.store.save('todo', this.d); }
  get open() { return this.d.items.filter(i => !i.done); }
  add(text, day = null) {
    text = text.trim().replace(/[.!]+$/, ''); if (!text) return null;
    const twin = this.open.find(i => i.text.toLowerCase() === text.toLowerCase()); if (twin) return { item: twin, again: true };
    const item = { id: this.d.next++, text: text[0].toUpperCase() + text.slice(1), day: day ? iso(day) : null, done: null, made: this.now().getTime() };
    this.d.items.push(item); this.save(); return { item, again: false };
  }
  /** At most three: overdue and today's first, then the order set by hand. Jobs for a later day stay out of sight. */
  today() { const t = iso(this.now()); const due = this.open.filter(i => i.day && i.day <= t).sort((a, b) => a.day < b.day ? -1 : a.day > b.day ? 1 : 0); return [...due, ...this.open.filter(i => !i.day)].slice(0, 3); }
  find(q) {
    const c = s => s.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, '').replace(/\b(the|a|an|my|to|do)\b/g, '').replace(/\s+/g, ' ').trim(), w = c(q); if (!w) return [];
    const same = this.open.filter(i => c(i.text) === w); if (same.length) return same;
    return this.open.filter(i => { const t = c(i.text).split(' '); return w.split(' ').every(x => t.some(y => y === x || (x.length > 3 && y.startsWith(x)) || (y.length > 3 && x.startsWith(y)))); });
  }
  finish(id) { const i = this.d.items.find(x => x.id === id); if (!i || i.done) return false; i.done = this.now().getTime(); this.save(); return true; }
  reopen(id) { const i = this.d.items.find(x => x.id === id); if (!i) return false; i.done = null; this.save(); return true; }
  move(id, day) { const i = this.d.items.find(x => x.id === id); if (!i) return false; i.day = day ? iso(day) : null; this.save(); return true; }
  remove(id) { const n = this.d.items.length; this.d.items = this.d.items.filter(i => i.id !== id); this.save(); return n !== this.d.items.length; }
  first(id) { const k = this.d.items.findIndex(i => i.id === id); if (k < 0) return false; this.d.items.unshift(...this.d.items.splice(k, 1)); this.save(); return true; }
  tomorrow() { return addDays(this.now(), 1); }
}
module.exports = { Todo };
