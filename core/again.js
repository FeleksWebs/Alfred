'use strict';
// When something goes back and forth or is said again and again, something is wrong. A person would notice, so Alfred does too. Kept in his head only, never saved.
const MIN = 6e4, flat = s => String(s).toLowerCase().replace(/[^\p{L}\p{N} ]/gu, ' ').replace(/\s+/g, ' ').trim();
const TIMES = /^(?:next|again|louder|quieter|up|down|skip|yes|no|undo|ok|okay|stop|go on|more|another|previous|back|volume|play|pause|turn|move|go to|come|hello|hi|hey|thanks?|thank you)\b|\b(?:joke|louder|quieter|volume|next|another|one more)\b/;
class Again {
  constructor(now = () => Date.now()) { this.now = () => +now(); this.ticks = new Map(); this.asked = []; this.told = 0; }
  /** A job is ticked off. 'first': well done. 'again': nothing to say. 'odd': on and off so often that something is wrong, said once */
  tick(id) { const t = this.now(), l = (this.ticks.get(id) || []).filter(x => t - x < 10 * MIN); l.push(t); this.ticks.set(id, l); return l.length === 1 ? 'first' : l.length === 3 ? 'odd' : 'again'; }
  /** The same sentence for the third time in a few minutes: he did not get what he wanted */
  heard(text) { const t = this.now(), k = flat(text); if (k.split(' ').length < 3 || TIMES.test(k)) return false; this.asked = this.asked.filter(x => t - x[0] < 4 * MIN); this.asked.push([t, k]); if (this.asked.filter(x => x[1] === k).length < 3 || t - this.told < 10 * MIN) return false; this.told = t; return true; }
}
/** The small AI sometimes says its old answers again. Sentences that he said a moment ago are taken out when there are two or more of them. recent: his last answers. -> the rest, or '' */
function fresh(text, recent, asked = '') {
  if (/\b(?:say|said|saying|repeat|again|earlier|before|told|tell me what you)\b/i.test(asked)) return text; const cut = s => String(s).split(/(?<=[.!?])\s+|\s+\/\s+/).map(x => x.trim()).filter(Boolean), old = new Set(recent.flatMap(cut).map(flat).filter(x => x.split(' ').length > 3)), l = cut(text), seen = new Set(), keep = [];
  let n = 0; for (const x of l) { const k = flat(x); if (old.has(k) || k.split(' ').length > 3 && seen.has(k)) { n++; continue; } seen.add(k); keep.push(x); } return n < 2 ? text : keep.join(' ');
}
module.exports = { Again, fresh };
