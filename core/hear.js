'use strict';
// Turns speech into text with whisper.cpp on this PC. The sound never leaves it and is not kept.
const { spawn, spawnSync } = require('child_process'), fs = require('fs'), path = require('path');
const OWN = 11437, OLD = 8766, MODELS = ['ggml-large-v3-turbo-q5_0.bin', 'ggml-large-v3-turbo.bin', 'ggml-small.bin', 'ggml-base.bin'];
// Speech recognisers make up these sentences when there was hardly anything to hear
const GHOST = /^(?:thank you(?: very much| so much)?(?: for watching)?|thanks(?: for watching)?|you|bye(?:-bye)?|so|okay|please subscribe.*|subtitles by.*|i'm sorry)$/i;
function clean(t, voice = 9) { const s = String(t || '').replace(/\[[^\]]*\]|\([^)]*\)|\*[^*]*\*|[\u266a\u266b]/g, ' ').replace(/\s+/g, ' ').trim(), bare = s.replace(/[.!?, ]+$/, ''); if (!/[\p{L}\p{N}]/u.test(s) || voice < .5 && GHOST.test(bare)) return ''; return s.replace(/([^.])\.$/, '$1'); }
class Ear {
  constructor({ dirs = [], get = fetch, start = true, lang = 'en' } = {}) { Object.assign(this, { dirs, get, mayStart: start, lang }); this.base = null; this.child = null; this.idle = 0; }
  /** Where the program and its model are, or null */
  find() { for (const d of this.dirs) { if (!d) continue; const exe = [['gpu', 'Release'], ['bin', 'Release'], []].map(p => path.join(d, ...p, 'whisper-server.exe')).find(f => fs.existsSync(f)), model = MODELS.map(m => path.join(d, 'models', m)).find(f => fs.existsSync(f)); if (exe && model) return { exe, model }; } return null; }
  async up(port) { try { const r = await this.get(`http://127.0.0.1:${port}/`, { signal: AbortSignal.timeout(700) }); return r.ok; } catch { return false; } }
  ready() { return this.starting ||= this._ready().finally(() => { this.starting = null; }); }
  async _ready() {
    for (const p of [OWN, OLD]) if (await this.up(p)) { this.base = `http://127.0.0.1:${p}`; return true; }
    if (this.child && this.base) return true; this.base = null; if (this.child || !this.mayStart) return false; const f = this.find(); if (!f) return false;
    const c = this.child = spawn(f.exe, ['-m', f.model, '--host', '127.0.0.1', '--port', String(OWN), '-t', '4', '-l', this.lang], { cwd: path.dirname(f.exe), windowsHide: true, stdio: 'ignore' }); const gone = () => { if (this.child === c) { this.child = null; this.base = null; } }; c.on('error', gone); c.on('exit', gone);
    for (let i = 0; i < 100; i++) { await new Promise(r => setTimeout(r, 200)); if (this.child !== c) return false; if (await this.up(OWN)) { this.base = `http://127.0.0.1:${OWN}`; return true; } } return false;
  }
  async text(wav, voice, hint = '') {
    clearTimeout(this.idle); if (!this.base || !this.child && !await this.up(+this.base.split(':').pop())) if (!await this.ready()) throw new Error('no ears');
    const f = new FormData(); f.append('file', new Blob([wav], { type: 'audio/wav' }), 'a.wav'); f.append('temperature', '0'); f.append('language', this.lang); f.append('response_format', 'json'); if (hint) f.append('prompt', hint);
    const r = await this.get(this.base + '/inference', { method: 'POST', body: f, signal: AbortSignal.timeout(60000) }); if (!r.ok) throw new Error('HTTP ' + r.status); const j = await r.json(); if (j.error) throw new Error(j.error);
    this.idle = setTimeout(() => this.free(), 6e5); this.idle.unref?.(); return clean(j.text, voice);
  }
  /** Leaves the graphics card, for a game or after ten quiet minutes. Only a server he started himself. */
  free() { clearTimeout(this.idle); const c = this.child; this.child = null; if (!c?.pid) return; this.base = null; if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(c.pid), '/t', '/f'], { windowsHide: true, timeout: 4000 }); else c.kill(); }
}
module.exports = { Ear, clean, OWN };
