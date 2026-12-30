'use strict';
// One thing at a time: the user tells a long wish step by step. He counts along, reads the list back, and does it after one yes.
const flat = t => String(t).toLowerCase().replace(/\u2019/g, "'").replace(/[.!?,]+/g, ' ').replace(/\s+/g, ' ').trim();
const ASKS = /^(?:(?:okay|ok|well|so|hey|alfred|wait|no) )*(?:(?:let me|i(?:'ll| will| want to| would like to| am going to|'m going to)|can i|shall i) (?:just )?(?:tell|explain|say|give|show|do)(?: (?:it|that|this|them|you))*(?: to you)? (?:step by step|one by one|one at a time|bit by bit)|(?:let's|let us) (?:do|go|take)(?: (?:it|this|that))? (?:step by step|one by one|one at a time|bit by bit|slowly)|(?:step by step|one by one|one at a time)(?: then| please)?|i have (?:a few|several|some|a couple of) things for you)$/;
const END = /^(?:(?:okay|ok|and|so|yes|no|well) )*(?:that(?:'s| is| was) (?:all|it|everything|the (?:list|last one|lot))(?: (?:for now|then|thanks|thank you|please))*|(?:i(?:'m| am) )?(?:done|finished|ready)|nothing (?:else|more)|no more|go ahead|do it|start|go)$/;
const QUIT = /^(?:(?:okay|ok|no|well|ah|oh) )*(?:never ?mind|forget (?:it|this|that|about it)|stop(?: it| this| that)?|cancel(?: (?:it|this|that|everything))?|leave it|quit|exit|abort|not now|no thanks|no thank you|(?:i )?changed my mind|don't bother)$/;
const NTH = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, last: -1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8 }, WORD = ['nothing', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'];
const low = t => /^(?:I|I'\w+)\b/.test(t) ? t : t[0].toLowerCase() + t.slice(1);
const list = l => l.map((x, i) => `${['First', 'then', 'then', 'after that', 'then', 'then', 'then', 'last'][i]} ${low(x)}`).join(', ');
class Steps {
  /** plain(t): the sentence as a plain command. now(): time in ms */
  constructor(now = () => Date.now(), plain = t => t) { this.now = now; this.plain = plain; this.on = false; this.l = []; }
  start(why = '') { this.on = true; this.l = []; this.check = false; this.fix = 0; this.at = +this.now(); return { say: `${why || 'Certainly, {sir}.'} One thing at a time. What is the first?` }; }
  stop() { this.on = false; this.l = []; this.check = false; this.fix = 0; }
  asks(t) { return ASKS.test(flat(t)); }
  /** What the screen shows: { name, text, n } or null */
  view() { return this.on ? { n: this.l.length, name: this.check ? 'Shall I begin?' : `Step ${this.l.length + 1}`, text: this.l.length ? this.l.map((x, i) => `${i + 1}. ${x}`).slice(-3).join('  ') : 'Tell me the first thing' } : null; }
  /** null: he is not in this mode. Otherwise the answer; after a yes with { run: [...] } */
  hear(raw) {
    if (!this.on) return null; if (+this.now() - this.at > 3e5) { this.stop(); return null; } this.at = +this.now(); const q = flat(raw); if (!q) return { say: '' };
    if (QUIT.test(q)) { this.stop(); return { say: 'Very good, {sir}. I shall leave it all as it is.' }; }
    let m = /^(?:(?:no|wait|sorry|okay|and) )*(?:change|replace|correct) (?:the |number |step )*(\w+)(?: (?:one|step|thing))?(?: (?:to|with|into|by) (.+))?$/.exec(q), n = m && (NTH[m[1]] ?? +m[1]); if (n === -1) n = this.l.length;
    if (m && n && this.l[n - 1]) { if (m[2]) { this.l[n - 1] = this.clean(m[2]); this.check = this.check && true; return this.check ? this.ask() : { say: `Number ${WORD[n] || n} is now: ${low(this.l[n - 1])}. Next, {sir}?` }; } this.fix = n; return { say: `What should number ${WORD[n] || n} be, {sir}?` }; }
    m = /^(?:(?:no|wait|sorry|okay|and) )*(?:remove|delete|drop|skip|forget|leave out|take out) (?:the |number |step )*(\w+)(?: (?:one|step|thing))?$/.exec(q); n = m && (NTH[m[1]] ?? +m[1]); if (n === -1) n = this.l.length;
    if (m && n && this.l[n - 1]) { const x = this.l.splice(n - 1, 1)[0]; this.fix = 0; if (!this.l.length) this.check = false; return this.check ? this.ask() : { say: `I took out: ${low(x)}. Next, {sir}?` }; }
    if (this.fix) { this.l[this.fix - 1] = this.clean(raw); this.fix = 0; return this.check ? this.ask() : { say: 'Changed, {sir}. Next?' }; }
    if (this.check) { if (/^(?:(?:yes|yeah|yep|sure|okay|ok|please|do it|go ahead|go|right|correct|exactly|start|that(?:'s| is) (?:right|it|correct))(?: |$))+(?:please|sir|alfred|thanks)?$/.test(q)) { const run = this.l; this.stop(); return { say: 'Very good, {sir}.', run }; } if (/^(?:no|nope|nah|not quite|wrong)$/.test(q)) return { say: 'Which one is not right, {sir}? Say, for example: change the second.' }; this.check = false; }
    if (END.test(q)) { if (!this.l.length) { this.stop(); return { say: 'Very good, {sir}. Nothing it is, then.' }; } this.check = true; return this.ask(); }
    if (this.l.length >= 8) { this.check = true; return this.ask('That is quite enough for one go, {sir}. '); }
    this.l.push(this.clean(raw)); const k = this.l.length; return { say: k === 1 ? 'That is one, {sir}. What is next? Say \u201cthat is all\u201d when it is complete.' : k === 2 ? 'Two, {sir}. Next?' : `${WORD[k][0].toUpperCase() + WORD[k].slice(1)}. And then?` };
  }
  ask(pre = '') { return { say: `${pre}${list(this.l)}. Shall I begin, {sir}?`, choices: ['Yes', 'No'] }; }
  clean(t) { const x = this.plain(String(t).trim().replace(/^(?:(?:first|firstly|second|secondly|third|then|and then|and|next|after that|also|okay|ok|well|so|um|uh|please)[, ]+)+/i, '').replace(/[.!?]+$/, '')); return x[0].toUpperCase() + x.slice(1); }
}
module.exports = { Steps };
