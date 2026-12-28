'use strict';
// One small file per list. Written to a temporary file first, so a power cut can never leave half a file.
const fs = require('fs'), path = require('path');
class Store {
  /** codec: { encrypt(string) -> Buffer, decrypt(Buffer) -> string } or null for plain text */
  constructor(dir, codec = null) { this.dir = dir; this.codec = codec; this.problems = []; fs.mkdirSync(dir, { recursive: true }); }
  file(name) { return path.join(this.dir, name + (this.codec ? '.locked' : '.json')); }
  read(f) { const b = fs.readFileSync(f); return JSON.parse(this.codec ? this.codec.decrypt(b) : b.toString('utf8')); }
  load(name, empty) {
    const f = this.file(name);
    if (!fs.existsSync(f) && !fs.existsSync(f + '.bak')) return empty;
    try { return this.read(f); } catch (e) {
      // keep the damaged file, so nothing is lost for good, then use the copy from before
      let kept = null; if (fs.existsSync(f)) { kept = `${f}.damaged-${Date.now()}`; fs.copyFileSync(f, kept); }
      try { const v = this.read(f + '.bak'); this.problems.push({ name, kept, used: 'copy' }); return v; }
      catch { this.problems.push({ name, kept, used: 'empty' }); return empty; }
    }
  }
  save(name, value) {
    const f = this.file(name), t = f + '.new', s = JSON.stringify(value), h = fs.openSync(t, 'w');
    try { fs.writeFileSync(h, this.codec ? this.codec.encrypt(s) : s); fs.fsyncSync(h); } finally { fs.closeSync(h); }
    if (fs.existsSync(f)) { let good = true; try { this.read(f); } catch { good = false; } if (good) fs.copyFileSync(f, f + '.bak'); }
    fs.renameSync(t, f);
  }
}
module.exports = { Store };
