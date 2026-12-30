'use strict';
// The human-like voice (Qwen3-TTS through llama.cpp), on this PC only. It behaves like the small voice program, so Mouth needs to know nothing about it.
// It sends the sound in parts that follow each other without a hole, so he starts early. When anything goes wrong, the normal voice says the sentence.
const { EventEmitter } = require('events'), fs = require('fs'), path = require('path'), { spawn, execFile } = require('child_process');
const RATE = 24000, PORT = 11439;
// Two sizes of the same voice. need: free graphics memory in MB, measured on a 10 GB card
const names = n => [`Qwen3-TTS-12Hz-${n}-Base-Q4_K_M.gguf`, `mmproj-Qwen3-TTS-12Hz-${n}-Base-bf16.gguf`], SIZES = { big: { files: names('1.7B'), need: 3500 }, small: { files: names('0.6B'), need: 2650 } }, MODEL = SIZES.big.files, EXE = process.platform === 'win32' ? 'llama-server.exe' : 'llama-server';
const hasFiles = (d, files) => files.every(f => fs.existsSync(path.join(d, 'models', f)));
/** The folder with the program, at least one voice model, and the sample to copy, or null */
const find = dirs => dirs.find(d => d && [path.join('program', EXE), 'butler.wav', 'butler.txt'].every(f => fs.existsSync(path.join(d, f))) && (hasFiles(d, SIZES.big.files) || hasFiles(d, SIZES.small.files))) || null;
/** Which size fits -> 'big' | 'small' | 'none'. free: MB, or null when nobody knows. maxFit caps the largest allowed model. */
const fits = (free, hasSmall = true, hasBig = true, maxFit = 'big') => {
  if (maxFit === 'none') return 'none';
  const unk = free === null || free === undefined || Number.isNaN(free);
  const allowBig = maxFit === 'big' && hasBig && (unk || free >= SIZES.big.need);
  if (allowBig) return 'big';
  return hasSmall && (unk || free >= SIZES.small.need) ? 'small' : 'none';
};
/** Longer than this cannot be the sentence any more */
const most = text => text.length * .1 + 1.5;
const rms = (x, a, b) => { let s = 0; for (let i = a; i < b; i++) s += x[i] * x[i]; return Math.sqrt(s / Math.max(1, b - a)); };
/** One loudness for the whole answer, no clicks, and the loudness 30 times a second for the ring */
function shape(x, k, a = true, b = true) {
  const y = new Float32Array(x.length), fade = Math.min(y.length >> 1, RATE * .006 | 0); for (let i = 0; i < y.length; i++) { const z = x[i] * k; y[i] = Math.abs(z) > .8 ? Math.sign(z) * (.8 + .18 * Math.tanh((Math.abs(z) - .8) / .18)) : z; } for (let i = 0; i < fade; i++) { if (a) y[i] *= i / fade; if (b) y[y.length - 1 - i] *= i / fade; }
  const w = RATE / 30, env = []; for (let i = 0; i < y.length; i += w) env.push(Math.round(Math.min(1, rms(y, i, Math.min(y.length, i + w)) / .19) * 100) / 100); return { samples: y, env };
}
const loud = x => { let s = 0, n = 0; for (const v of x) if (Math.abs(v) > .01) { s += v * v; n++; } return n ? Math.min(6, .1 / Math.sqrt(s / n)) : 1; };
class Human extends EventEmitter {
  /** backup() makes the normal voice program; gone() is called when the graphics card is free again */
  constructor({ dir, backup, gone = () => {}, log = () => {}, get = fetch, run = null, port = PORT, wait = 15000, room = async () => null, size = () => {}, maxFit = 'big', slowMs = 3500, stallMs = 6500, slowHits = 2, onStepDown = () => {} }) {
    super();
    Object.assign(this, { dir, backup, gone, log, get, room, size, maxFit, slowMs, stallMs, slowHits, onStepDown, runFn: run, waitMs: wait, base: `http://127.0.0.1:${port}`, port });
    this.dead = false; this.old = null; this.oldUp = null; this.stop = null; this.k = 0; this.slowCount = 0;
    this.up = this.begin(run, wait);
  }
  async begin(run, wait) {
    const t = Date.now(); let left = null;
    try {
      this.ref = fs.readFileSync(path.join(this.dir, 'butler.wav')).toString('base64'); this.words = fs.readFileSync(path.join(this.dir, 'butler.txt'), 'utf8').trim(); const P = path.join(this.dir, 'program'), M = path.join(this.dir, 'models'), free = await this.room().catch(() => null), hasBig = hasFiles(this.dir, SIZES.big.files), hasSmall = hasFiles(this.dir, SIZES.small.files), fit = fits(free, run && !hasBig && !hasSmall ? true : hasSmall, run && !hasBig && !hasSmall ? true : hasBig, this.maxFit); if (this.dead) return false; this.fit = fit; this.hasSmall = run && !hasBig && !hasSmall ? true : hasSmall; this.size(fit); this.log(`voice size: ${fit}, ${free === null ? 'free memory not known' : Math.round(free) + ' MB free for it'}`); if (fit === 'none') throw new Error(this.maxFit === 'none' ? 'stepped down to the faster voice' : 'too little room on the graphics card'); const [model, sound] = SIZES[fit].files;
      this.child = run ? run(fit) : spawn(path.join(P, EXE), ['-m', path.join(M, model), '--mmproj', path.join(M, sound), '--host', '127.0.0.1', '--port', String(this.port), '-c', '1024', '-b', '256', '-ub', '256', '-np', '1', '-t', '4', '-ngl', '99', '--load-mode', 'none', '--fit', 'off', '--no-webui'], { cwd: P, windowsHide: true, stdio: 'ignore' });
      const c = this.child; c.on('error', e => { left = e.message; }); c.on('exit', n => { left ??= 'ended with ' + n; if (this.child === c) this.child = null; });
      while (Date.now() - t < wait) { if (this.dead) return false; if (left) throw new Error(left); try { if ((await this.get(this.base + '/health', { signal: AbortSignal.timeout(900) })).ok) { this.emit('message', { ready: true, took: Date.now() - t }); this.warm(); return true; } } catch { /* not yet */ } await new Promise(r => setTimeout(r, 90)); }
      throw new Error('not ready in time');
    } catch (e) { if (this.dead) return false; this.log('new voice: ' + e.message + ', so the normal voice speaks'); this.free(); if (await this.spare()) this.emit('message', { ready: true, took: Date.now() - t }); else this.emit('message', { error: 'no voice' }); return false; }
  }
  /** Automatically steps down from big -> small -> normal CPU voice when synthesis is sluggish. */
  noteLatency(firstMs) {
    if (this.dead || !Number.isFinite(firstMs) || !this.fit || this.fit === 'none') return;
    if (firstMs < this.slowMs) { this.slowCount = 0; return; }
    this.slowCount++;
    if (firstMs < this.stallMs && this.slowCount < this.slowHits) return;
    this.slowCount = 0;
    const nextFit = this.fit === 'big' && this.hasSmall ? 'small' : 'none';
    this.maxFit = nextFit;
    this.log(`new voice (${this.fit}) was slow (${firstMs} ms to first words), switching to ${nextFit === 'small' ? 'the smaller faster voice model' : 'the fast normal voice'}`);
    try { this.onStepDown(nextFit); } catch {}
    if (nextFit === 'none') {
      this.fit = 'none';
      this.free();
      this.spare().catch(() => {});
    } else {
      this.free(() => {
        if (!this.dead) this.up = this.begin(this.runFn, this.waitMs);
      });
    }
  }
  /** One word that nobody hears: the sample is read and kept, so the first real sentence comes quickly. A real sentence waits for it, at most a few seconds. */
  warm() { const t = Date.now(); this.warming = this.ask('Yes.', AbortSignal.timeout(9000)).then(async r => { let n = 0; for await (const c of r.body) if ((n += c.length) > RATE * 6) break; this.log(`new voice warm in ${Date.now() - t} ms`); }).catch(() => {}); }
  async ask(text, signal, lang = 'en') { const r = await this.get(this.base + '/tts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal, body: JSON.stringify({ input: text, lang, speaker_ref_b64: this.ref, speaker_ref_text: this.words, seed: 7, response_format: 'pcm16', stream: true }) }); if (!r.ok) throw new Error('HTTP ' + r.status); return r; }
  /** The normal voice, only started when it is needed */
  spare() { return this.oldUp ||= new Promise(ok => { const w = this.old = this.backup(); if (!w) return ok(false); w.on('message', m => { if (this.old !== w) return; if (m.ready) return ok(true); if (m.id === undefined) return ok(false); if (m.id === this.cur) this.emit('message', m); }); w.on('exit', () => { ok(false); if (this.old === w) { this.old = null; this.oldUp = null; } }); }); }
  async byOld(m) { if (await this.spare() && !this.dead && this.cur === m.id) this.old?.postMessage(m); else if (this.cur === m.id) this.emit('message', { id: m.id, error: 'no voice' }); }
  /** He was told to be quiet */
  hush() { this.cur = null; this.stop?.abort(); this.stop = null; this.k = 0; }
  async postMessage(m) {
    this.stop?.abort(); this.cur = m.id; if (!await this.up || !this.child) return this.byOld(m); if (this.cur !== m.id || this.dead) return;
    const stop = this.stop = new AbortController(), t = Date.now(), end = most(m.text) * RATE; let x = new Float32Array(0), odd = null, all = 0, sent = 0, first = 0;
    const part = (n, last = false) => { let a = 0; if (!sent) { while (a < n && Math.abs(x[a]) < .012) a++; a = Math.max(0, a - 480); } const y = x.slice(a, n); x = x.slice(n); if (y.length < RATE * .05) return; this.k ||= loud(y); first ||= Date.now() - t; this.emit('message', { id: m.id, more: true, part: ++sent, joined: sent > 1, ...shape(y, this.k, sent === 1, last), rate: RATE, took: first }); };
    try {
      await this.warming; if (this.cur !== m.id) return; const r = await this.ask(m.text, AbortSignal.any([stop.signal, AbortSignal.timeout(60000)]), m.lang);
      for await (const c of r.body) {
        if (this.cur !== m.id) return stop.abort(); let b = Buffer.from(c); if (odd) { b = Buffer.concat([odd, b]); odd = null; } if (b.length & 1) { odd = b.subarray(b.length - 1); b = b.subarray(0, b.length - 1); }
        const y = new Float32Array(x.length + b.length / 2); y.set(x); for (let i = 0; i < b.length / 2; i++) y[x.length + i] = b.readInt16LE(i * 2) / 32768; x = y; all += b.length / 2;
        if (all > end) { stop.abort(); if (rms(x, Math.max(0, x.length - RATE), x.length) < .004) break; throw new Error(`a sentence of ${m.text.length} letters did not stop after ${(all / RATE).toFixed(0)} s`); }
        if (!sent && b.length) { let a = 0; while (a < x.length && Math.abs(x[a]) < .012) a++; if (x.length - a < RATE * 1.1) continue; } else if (x.length < RATE * .5) continue; part(x.length - RATE * .1 | 0); // the last bit is kept back, so the end can be made soft
      }
      if (this.cur !== m.id) return; if (all < RATE * .25) throw new Error('no sound came'); let b = x.length; while (b > 0 && Math.abs(x[b - 1]) < .012) b--; x = x.slice(0, Math.min(x.length, b + 1800)); if (b > 0) part(x.length, true); this.emit('message', { id: m.id, end: true }); if (first) this.noteLatency(first);
    } catch (e) { if (this.cur !== m.id || this.dead) return; this.log('new voice: ' + e.message + ', so the normal voice says it'); this.byOld(m); } finally { if (this.stop === stop) this.stop = null; }
  }
  /** Leaves the graphics card */
  free(done = () => {}) { const c = this.child; this.child = null; this.stop?.abort(); if (!c?.pid) return done(); if (process.platform === 'win32') execFile('taskkill', ['/pid', String(c.pid), '/t', '/f'], { windowsHide: true, timeout: 5000 }, () => done()); else { c.kill('SIGKILL'); done(); } }
  kill() { if (this.dead) return; this.dead = true; this.cur = null; const w = this.old; this.old = null; try { w?.kill(); } catch { /* it was gone */ } this.free(() => this.gone()); this.emit('exit'); }
}
module.exports = { Human, SIZES, fits, find, most, shape, loud, RATE };
