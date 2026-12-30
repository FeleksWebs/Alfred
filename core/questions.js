'use strict';
// One question at a time. Five minutes to answer. No answer is never a yes.
const { yesNo } = require('./answers');
const FIVE = 3e5;
class Questions {
  constructor(now = () => Date.now()) { this.now = now; this.queue = []; this.cur = null; }
  /** once: no answer is fine, he does not ask again */
  ask(text, onAnswer, once = false, extra = null) { this.queue.push({ text, onAnswer, once, extra, step: 'ask' }); }
  /** Call often. Returns something to show, or null. busy: only the small icon turns yellow, and the 5 minutes have not started. */
  tick(busy = false) {
    const t = this.now(), c = this.cur;
    if (c && c.until <= t) {
      if (c.step === 'ask' && !c.once) { c.step = 'when'; c.until = t + FIVE; return { text: this.aside(), again: true }; }
      this.cur = null; return { end: true, text: null };
    }
    if (!c && this.queue.length && !busy) { this.cur = this.queue.shift(); this.cur.until = t + FIVE; return { text: this.cur.text, ...(this.cur.extra || {}) }; }
    return null;
  }
  aside() { return 'No hurry, {sir}. Shall I ask again tonight or tomorrow?'; }
  get open() { return !!this.cur || this.queue.length > 0; }
  /** Returns { say, again?: 'tonight'|'tomorrow' } when the words answered the question, otherwise null. */
  answer(text) {
    const c = this.cur; if (!c) return null;
    if (c.step === 'when') { const m = text.toLowerCase().match(/\b(tonight|tomorrow)\b/); if (m) { this.cur = null; return { say: `Very good, {sir}. I shall ask ${m[1]}.`, again: m[1], question: c }; } }
    const y = yesNo(text);
    if (y === null) { if (/\b(don'?t know|not sure|later|maybe)\b/i.test(text)) { c.step = 'when'; c.until = this.now() + FIVE; return { say: this.aside() }; } return null; }
    this.cur = null; return { say: c.onAnswer(y) || (y ? 'Very good, {sir}.' : 'As you wish, {sir}.') };
  }
}
module.exports = { Questions };
