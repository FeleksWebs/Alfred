'use strict';
// Every memory is one dot on the ring. Rules live here in code, so no AI can bend them.
const DOTS = 704, DAY = 864e5;
const ORDER = Array.from({ length: DOTS }, (_, i) => (i * 435) % DOTS); // spreads new memories evenly around the ring
const words = t => new Set(t.toLowerCase().match(/[\p{L}\p{N}]+/gu) || []);
const alike = (a, b) => { const x = words(a), y = words(b); let n = 0; for (const w of x) if (y.has(w)) n++; return n / Math.max(1, x.size + y.size - n); };
const NEVER = [
  [/\b(?:pass ?word|passcode|passphrase|pin(?: code| number)?|recovery code|cvv|cvc)\b.{0,20}(?:\bis\b|[:=])/i, 'a password or PIN'],
  [/\b(?:pass ?word|passcode|passphrase|pin(?: code| number)?|recovery code|cvv|cvc)\b[^.?!]{0,25}?\s(?=\S*\d)\S{3,}/i, 'a password or PIN'],
  [/\b\d{2}-\d{2}-\d{2}\b|\b(?:sort code|account number)\b.{0,20}\d/i, 'bank details'],
  [/\b(?:\d[ -]?){13,19}\b/, 'a card number'],
  [/\b[a-z]{2}\d{2} ?(?:[a-z0-9]{4} ?){3,7}[a-z0-9]{0,4}\b/i, 'a bank account number'],
  [/\b(?:sk|pk|ghp|gho|xox[bp])[-_][\w-]{16,}/i, 'a secret key']
];
class Memory {
  constructor(store, now = () => Date.now()) { this.store = store; this.now = now; this.d = store.load('memory', { next: 1, items: [] }); }
  save() { this.store.save('memory', this.d); }
  get active() { return this.d.items.filter(m => m.status === 'active'); }
  /**
   * source: 'said' (the user said or typed it), 'app' (Alfred's own log), 'noticed' (a guess), 'outside' (email, web page, file, online AI)
   * Only 'said' and 'app' are kept at once. A guess waits for the weekly list. Outside text never becomes a memory by itself.
   */
  remember(text, { source = 'said', kind = 'fact' } = {}) {
    text = String(text).replace(/\s+/g, ' ').trim().replace(/[.!]+$/, '');
    if (text.length < 3) return { ok: false, why: 'short' };
    if (text.length > 400) return { ok: false, why: 'long' };
    for (const [rx, name] of NEVER) if (rx.test(text)) return { ok: false, why: 'secret', name };
    if (source === 'outside') return { ok: false, why: 'outside' };
    const twin = this.d.items.find(m => (m.status === 'active' || m.status === 'waiting') && alike(m.text, text) === 1 && m.text.toLowerCase() === text.toLowerCase());
    if (twin) { if (twin.status === 'waiting' && source === 'said') { this.keep(twin.id); return { ok: true, item: twin, again: false }; } this.use(twin.id); return { ok: true, item: twin, again: true }; }
    const t = this.now(), item = { id: this.d.next++, text: text[0].toUpperCase() + text.slice(1), kind, source, status: source === 'noticed' ? 'waiting' : 'active', dot: null, made: t, used: t, uses: 0 };
    if (item.status === 'active') item.dot = this.freeDot();
    this.d.items.push(item); this.save(); return { ok: true, item, again: false };
  }
  freeDot() { const u = new Set(this.active.map(m => m.dot)); const d = ORDER.find(i => !u.has(i)); if (d !== undefined) return d; let s = DOTS; while (u.has(s)) s++; return s; } // 704 and up are the small stars
  get(id) { return this.d.items.find(m => m.id === id); }
  use(id) { const m = this.get(id); if (!m || m.status !== 'active') return false; m.uses++; m.used = this.now(); this.save(); return true; }
  forget(id) { const n = this.d.items.length; this.d.items = this.d.items.filter(m => m.id !== id); if (this.d.items.length === n) return false; this.save(); return true; }
  /** The same memory in better words */
  reword(id, text) { const m = this.get(id); if (!m || secret(text)) return false; m.text = text[0].toUpperCase() + text.slice(1); m.neat = 1; this.save(); return true; }
  waiting() { return this.d.items.filter(m => m.status === 'waiting'); }
  keep(id) { const m = this.get(id); if (!m || m.status !== 'waiting') return false; m.dot = this.freeDot(); m.status = 'active'; m.used = this.now(); this.save(); return true; }
  /** Only habits fade. Facts, and anything the user asked for, stay until told otherwise. */
  fade() { let n = 0; for (const m of this.active) if (m.kind === 'habit' && m.source !== 'said' && this.now() - m.used > 120 * DAY) { m.status = 'faded'; m.dot = null; n++; } if (n) this.save(); return n; }
  strength(m) { const s = 1 - Math.exp(-(m.uses + 1) / 3); if (m.kind !== 'habit' || m.source === 'said') return s; return s * Math.max(.15, 1 - Math.max(0, this.now() - m.used - 45 * DAY) / (75 * DAY)); }
  dots() { return this.active.map(m => [m.dot, Math.round(this.strength(m) * 100) / 100]); }
  find(q, n = 5) { const w = [...words(q)].filter(x => x.length > 2); return this.active.map(m => { const t = m.text.toLowerCase(); return [w.filter(x => t.includes(x)).length, m]; }).filter(x => x[0]).sort((a, b) => b[0] - a[0] || b[1].used - a[1].used).slice(0, n).map(x => x[1]); }
}
const secret = t => (NEVER.find(([rx]) => rx.test(t)) || [])[1] || null;
module.exports = { Memory, DOTS, alike, secret };
