'use strict';
// Speaks sentence by sentence, so the first words come quickly. hush() stops at once.
const { aloud, pieces } = require('./aloud');
class Mouth {
  /** make() starts the voice program; play(piece) sounds it and calls played(id) when it is over */
  constructor({ make, play, quiet = () => {}, talking = () => {}, log = () => {}, most = 420, stay = () => 6e5 }) { Object.assign(this, { make, play, quiet, talking, log, most, stay }); this.w = null; this.up = null; this.turn = 0; this.id = 0; this.queue = []; this.sound = []; this.now = null; this.ahead = null; this.busy = null; this.len = 0; this.full = false; this.on = false; this.idle = 0; }
  ready() {
    if (this.up) return this.up; const w = this.w = this.make(); if (!w) { this.w = null; return Promise.resolve(false); }
    return this.up = new Promise(ok => { const lost = () => { if (this.w === w) { this.w = null; this.up = null; this.hush(); } ok(false); }, slow = setTimeout(() => { this.end(); ok(false); }, 30000); slow.unref?.();
      w.on('message', m => { if (this.w !== w) return; if (m.ready) { clearTimeout(slow); this.log(`voice ready in ${m.took} ms`); return ok(true); } if (m.error && m.id === undefined) { clearTimeout(slow); this.log('voice: ' + m.error); this.end(); return ok(false); } this.made(m); }); w.on('exit', () => { clearTimeout(slow); lost(); }); });
  }
  /** A whole answer */
  say(t) { this.begin(); this.add(t); }
  begin() { this.hush(); this.len = 0; this.full = false; this.t0 = Date.now(); }
  /** One more piece of an answer that is still being written */
  add(t, must = false) { if (must) { this.full = false; this.len = 0; } for (const p of pieces(t)) { if (this.full) return; if (this.len > 0 && this.len + p.length > this.most) { this.full = true; this.queue.push({ id: ++this.id, text: 'The rest is in the chat.' }); break; } this.len += p.length; const a = aloud(p); if (/[\p{L}\p{N}]/u.test(a)) this.queue.push({ id: ++this.id, text: a }); } this.next(); }
  async next() { clearTimeout(this.idle); const me = this.turn; if (this.busy || !this.queue.length) return; this.busy = this.queue[0]; if (!await this.ready() || me !== this.turn) { if (me === this.turn) { this.busy = null; this.queue = []; } return; } if (!this.w) return; this.busy = this.queue.shift(); this.w.postMessage({ id: this.busy.id, text: this.busy.text, steps: this.slow ? 8 : 16 }); }
  made(m) { if (!this.busy || m.id !== this.busy.id) return; if (m.more) { if (this.t0) { this.log(`first words after ${Date.now() - this.t0} ms, of which ${m.took} ms to make the sound`); this.t0 = 0; } this.sound.push({ ...m, id: `${m.id}.${m.part}` }); return this.flow(); } this.busy = null; if (m.end) { this.next(); return this.flow(); } if (m.error) this.log('voice: ' + m.error); else { const sec = m.samples.length / m.rate; if (!this.slow && sec > 1.5 && m.took > sec * 700) { this.slow = true; this.log('this PC is slow with the voice, so I use the quicker setting'); } if (this.t0) { this.log(`first words after ${Date.now() - this.t0} ms, of which ${m.took} ms to make the sound`); this.t0 = 0; } this.sound.push(m); } this.next(); this.flow(); }
  flow() { if (this.now && !this.ahead && this.sound.length) { this.ahead = this.sound.shift(); this.play(this.ahead); return; } if (this.now || !this.sound.length) { if (!this.now && !this.busy && !this.queue.length && this.on) { this.on = false; this.talking(false); this.rest(); } return; } this.now = this.sound.shift(); if (!this.on) { this.on = true; this.talking(true); } this.play(this.now); }
  /** The next piece is handed over while this one still plays, so there is no hole between them */
  played(id) { if (this.now?.id !== id) return; this.now = this.ahead; this.ahead = null; this.flow(); }
  playing(id) { return this.now?.id === id ? this.now : this.ahead?.id === id ? this.ahead : null; }
  hush() { this.turn++; this.queue = []; this.sound = []; this.now = null; this.ahead = null; this.busy = null; this.t0 = 0; this.w?.hush?.(); this.quiet(); if (this.on) { this.on = false; this.talking(false); } this.rest(); }
  rest() { clearTimeout(this.idle); if (this.w) { this.idle = setTimeout(() => this.end(), this.stay()); this.idle.unref?.(); } }
  /** Gives the memory back */
  end() { clearTimeout(this.idle); const w = this.w; this.w = null; this.up = null; this.hush(); try { w?.kill(); } catch { /* it was gone */ } }
}
module.exports = { Mouth };
