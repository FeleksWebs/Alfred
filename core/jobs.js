'use strict';
// Honest progress. A percentage appears only when something can be counted.
const MIN = 6e4;
const mins = ms => Math.max(1, Math.ceil(ms / MIN - 1e-9));
const M = n => n === 1 ? '1 minute' : `${n} minutes`;
class Jobs {
  constructor(store, now = () => Date.now()) { this.store = store; this.now = now; this.hist = store.load('job-times', {}); this.list = []; this.n = 1; }
  /** An estimate he can almost always keep: slower than 8 out of 10 earlier runs. Null when he has too little experience. */
  estimate(kind, total = 1) { const h = this.hist[kind]; if (!h || h.length < 3) return null; const s = [...h].sort((a, b) => a - b); return s[Math.ceil(s.length * .8) - 1] * total * 1.1; }
  start(name, { kind = name, total = null, estimate = null } = {}) { const j = { id: this.n++, name, kind, total, done: 0, from: this.now(), est: estimate ?? this.estimate(kind, total || 1), promise: null, why: '', end: null, failed: null }; j.promise = j.est; this.list.push(j); return j.id; }
  get(id) { return this.list.find(j => j.id === id); }
  update(id, done, why = '') { const j = this.get(id); if (!j || j.end) return; j.done = Math.max(0, j.total ? Math.min(done, j.total) : done); j.why = why; }
  finish(id) { const j = this.get(id); if (!j || j.end) return; j.end = this.now(); j.done = j.total ?? j.done; const h = this.hist[j.kind] ||= []; h.push(Math.max(1, (j.end - j.from) / (j.total || 1))); if (h.length > 20) h.shift(); this.store.save('job-times', this.hist); }
  fail(id, why) { const j = this.get(id); if (!j || j.end) return; j.end = this.now(); j.failed = why; }
  /** What the blocks show. Finished blocks stay green for 10 seconds, failed ones stay until dismissed. */
  view() {
    const t = this.now(); this.list = this.list.filter(j => !j.end || j.failed || t - j.end < 1e4);
    return this.list.map(j => {
      const gone = (j.end || t) - j.from, r = { id: j.id, name: j.name, pct: j.total ? Math.floor(j.done / j.total * 100) : null, state: 'busy', late: false, left: null, text: '' };
      if (j.failed) return { ...r, state: 'failed', text: j.failed };
      if (j.end) { const took = mins(gone), e = j.est ? mins(j.est) : null; return { ...r, pct: 100, state: 'done', text: gone < MIN ? 'Done in under 1 minute' : `Done in ${M(took)}${e && took < e ? ` instead of ${e}` : ''}` }; }
      const f = j.total ? j.done / j.total : 0, seen = f > .05 && gone > 3e3 ? gone / f : null; // how long it will really take, from the work done so far
      if (seen && j.promise && seen > j.promise * 1.1) { j.promise = seen * 1.05; r.late = true; j.late = true; }
      const whole = j.promise ?? seen;
      if (whole === null || whole === undefined) r.text = j.kind === 'build' ? `${j.why || 'Working'}, ${M(mins(gone))} so far` : j.total ? `${j.done} of ${j.total}` : 'Working';
      else if (j.kind === 'build') r.text = `${j.why || 'Working'}, ${M(mins(gone))} so far`;
      else if (gone >= whole) { r.text = j.total ? `Almost done, ${j.done} of ${j.total}` : 'Taking longer than usual'; }
      else { r.left = mins(whole - gone); r.text = `${M(r.left)} left`; if (j.late && j.why) r.text += `. ${j.why}`; }
      r.late = !!j.late; return r;
    });
  }
  dismiss(id) { this.list = this.list.filter(j => j.id !== id); }
}
/** One block for everything that runs: the first busy job, and how many more there are. Several blocks under each other look cluttered. */
function single(l) { if (!l.length) return []; const b = l.filter(j => j.state === 'busy'), f = l.filter(j => j.state === 'failed'), j = b[0] || f.at(-1) || l.at(-1), more = b[0] ? b.length - 1 : 0; return [{ ...j, id: 'now', text: more ? `${j.text}, and ${more} more running` : j.text }]; }
module.exports = { Jobs, single };
