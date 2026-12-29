'use strict';
// The same short answer in several ways, so that he never says it the same way twice in a row. Only the polite opening changes; facts, questions and numbers stay as they are.
const part = h => h < 5 || h >= 18 ? 'Good evening' : h < 12 ? 'Good morning' : 'Good afternoon';
// first: the ways he already says it in the code. whole: only when it is the whole answer. {part} is the time of day.
const GROUPS = [
  { first: ['Certainly, {sir}.', 'Very good, {sir}.', 'With pleasure, {sir}.'], more: ['Of course, {sir}.', 'By all means, {sir}.', 'Right you are, {sir}.'], alone: ['Consider it done, {sir}.', 'At once, {sir}.'] },
  { first: ['Done, {sir}.'], more: ['All done, {sir}.', 'That is done, {sir}.', 'Consider it done, {sir}.'] },
  { first: ['As you wish, {sir}.'], more: ['Very well, {sir}.', 'Quite all right, {sir}.', 'No trouble at all, {sir}.'] },
  { first: ['My pleasure, {sir}.'], more: ['Not at all, {sir}.', 'You are most welcome, {sir}.', 'Always a pleasure, {sir}.', 'Glad to be of use, {sir}.'] },
  { first: ['Hello, {sir}.'], more: ['{part}, {sir}.', 'At your service, {sir}.', 'Good to see you, {sir}.', 'Hello, {sir}. What can I do for you?'], whole: true },
  { first: ['On my way, {sir}.'], more: ['Coming, {sir}.', 'I am moving now, {sir}.', 'Right away, {sir}.'], whole: true },
  { first: ['Well done, {sir}.'], more: ['Splendid, {sir}.', 'Nicely done, {sir}.', 'Excellent, {sir}.'] },
  { first: ['Noted, {sir}.'], more: ['I have written that down, {sir}.', 'I shall remember that, {sir}.', 'That is safely noted, {sir}.'], whole: true },
  { first: ['Here they are, {sir}.'], more: ['There you are, {sir}.', 'On your screen, {sir}.'], whole: true },
  { first: ['Here it is, {sir}.'], more: ['There you are, {sir}.', 'On your screen, {sir}.'], whole: true },
  { first: ['Paused, {sir}.'], more: ['It is paused, {sir}.', 'A little peace, {sir}.'], whole: true },
  { first: ['A little louder, {sir}.'], more: ['Up a little, {sir}.', 'That should be louder, {sir}.'], whole: true },
  { first: ['A little quieter, {sir}.'], more: ['Down a little, {sir}.', 'That should be quieter, {sir}.'], whole: true },
  { first: ['Added, {sir}: '], more: ['It is on the list, {sir}: ', 'On the list now, {sir}: '] },
  { first: ['One moment, {sir}.'], more: ['Just a moment, {sir}.', 'A moment, please, {sir}.'] }
];
class Variety {
  constructor({ sir = () => 'sir', now = () => new Date(), rnd = Math.random } = {}) { Object.assign(this, { sir, now, rnd }); this.last = new Map(); this.said = ''; }
  fill(t) { const n = this.sir(); return (n ? t.replace(/\{sir\}/g, () => n) : t.replace(/,? ?\{sir\}/g, '')).replace('{part}', part(this.now().getHours())); }
  /** A finished answer in, the same answer with a fresh opening out */
  vary(t) {
    if (typeof t !== 'string' || !t) return t;
    for (const [i, g] of GROUPS.entries()) {
      const hit = g.first.map(x => this.fill(x)).find(x => t === x || !g.whole && t.startsWith(x.endsWith(' ') ? x : x + ' ')); if (!hit) continue;
      const alone = t === hit, all = [...new Set([...g.first, ...g.more, ...(alone && g.alone || [])].map(x => this.fill(x)))], old = this.last.get(i) || [], free = all.filter(x => !old.includes(x) && x !== this.said), l = free.length ? free : all.filter(x => x !== this.said);
      const pick = l[Math.min(l.length - 1, Math.floor(this.rnd() * l.length))]; this.last.set(i, [...old, pick].slice(-Math.min(3, all.length - 1))); this.said = pick; return pick + t.slice(hit.length);
    }
    this.said = ''; return t;
  }
}
module.exports = { Variety, GROUPS };
