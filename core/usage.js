'use strict';
// How much of the PC Alfred himself takes. Real numbers from Windows, no estimates.
const { execFile } = require('child_process'), os = require('os');
const smi = () => new Promise(ok => execFile('nvidia-smi', ['--query-gpu=memory.used,memory.total,utilization.gpu', '--format=csv,noheader,nounits'], { windowsHide: true, timeout: 5000 }, (e, o) => { const n = e ? [] : String(o).split('\n')[0].split(',').map(x => parseInt(x, 10)); ok(n.length === 3 && n.every(Number.isFinite) ? { used: n[0], total: n[1], busy: n[2] } : null); }));
const pcTime = () => os.cpus().reduce((a, c) => { const t = c.times; return { idle: a.idle + t.idle, all: a.all + t.user + t.nice + t.sys + t.idle + t.irq }; }, { idle: 0, all: 0 });
class Usage {
  constructor({ metrics, loaded = async () => null, card = smi, now = Date.now, cores = os.cpus().length || 1 }) { Object.assign(this, { metrics, loaded, card, now, cores }); this.was = null; this.start(); }
  start() { const s = this.metrics().reduce((a, m) => a + (m.cpu.cumulativeCPUUsage || 0), 0); this.was = { t: this.now(), s, pc: pcTime() }; }
  /** { mb, cpu, ai, card } ai: graphics memory of his local AI in MB, null when that could not be read */
  async read() {
    const l = this.metrics(), t = this.now(), s = l.reduce((a, m) => a + (m.cpu.cumulativeCPUUsage || 0), 0), dt = (t - this.was.t) / 1000, cpu = dt > .5 ? Math.max(0, (s - this.was.s) / dt / this.cores * 100) : null; const pc = pcTime(), all = pc.all - this.was.pc.all, whole = all > 0 ? (1 - (pc.idle - this.was.pc.idle) / all) * 100 : null, ram = [(os.totalmem() - os.freemem()) / 2 ** 30, os.totalmem() / 2 ** 30]; this.was = { t, s, pc };
    const mb = Math.round(l.reduce((a, m) => a + (m.memory.privateBytes || m.memory.workingSetSize || 0), 0) / 1024); const [ai, card] = await Promise.all([this.loaded().catch(() => null), this.card().catch(() => null)]); return { mb, cpu, ai, card, whole, ram };
  }
}
const line = u => `memory ${u.mb} MB, processor ${u.cpu === null ? 'unknown' : u.cpu.toFixed(1) + '%'}, his AI on the graphics card ${u.ai === null ? 'unknown' : u.ai + ' MB'}, whole graphics card ${u.card ? `${u.card.used} of ${u.card.total} MB, ${u.card.busy}% busy` : 'unknown'}, whole processor ${u.whole === null ? 'unknown' : u.whole.toFixed(0) + '%'}, whole memory ${u.ram[0].toFixed(1)} of ${u.ram[1].toFixed(1)} GB`;
const say = u => `I use ${u.mb} MB of memory${u.cpu === null ? '' : ` and ${u.cpu.toFixed(1)}% of the processor`}, {sir}. ${u.ai === null ? 'I could not see how much my local AI takes.' : u.ai ? `My local AI takes ${(u.ai / 1000).toFixed(1)} GB of the graphics card, and leaves it when a game starts.` : 'My local AI is not on the graphics card now.'}`;
module.exports = { Usage, line, say };
