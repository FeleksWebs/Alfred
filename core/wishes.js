'use strict';
// Alfred's list for the people who build him: the user's ideas, and what he was asked but could not do.
// Kept in his own locked store, and copied to one plain text file that the builders can read.
const fs = require('fs'), path = require('path'), { alike, secret } = require('./memory');
// Requests he could not do: the ability matters, not the addresses, numbers and amounts in it
const hide = t => t.replace(/[^\s@]+@[^\s@]+/g, '(address)').replace(/https?:\/\/\S+/gi, '(link)').replace(/[\u00a3\u20ac$]\s?\d[\d,.]*k?/gi, '(amount)').replace(/\+?\d[\d ()-]{6,}\d/g, '(number)');
const day = t => new Date(t).toLocaleDateString('en-CA');
class Wishes {
  constructor(store, file = null, now = () => Date.now()) { this.store = store; this.file = file; this.now = now; this.d = store.load('wishes', { next: 1, items: [] }); }
  get open() { return this.d.items.filter(i => !i.done); }
  save() { this.store.save('wishes', this.d); this.write(); }
  /** kind: 'idea' (the user's own idea) or 'cannot' (asked for, but he could not do it) */
  add(text, kind = 'idea') {
    text = String(text).replace(/\s+/g, ' ').trim().replace(/[.!?]+$/, ''); if (text.length > 300) { const c = text.slice(0, 300), k = Math.max(c.lastIndexOf('. '), c.lastIndexOf('? ')); text = k > 80 ? c.slice(0, k) : c.replace(/\s+\S*$/, '') + '\u2026'; } if (text.length < 4) return null; if (kind === 'cannot') text = hide(text); if (secret(text)) return { secret: secret(text) };
    text = text[0].toUpperCase() + text.slice(1); const t = this.now(), twin = this.open.find(i => i.kind === kind && alike(i.text, text) >= .6);
    if (twin) { twin.times++; twin.last = t; this.save(); return { item: twin, again: true }; }
    const item = { id: this.d.next++, text, kind, times: 1, made: t, last: t, done: null }; this.d.items.push(item); this.save(); return { item, again: false };
  }
  remove(id) { const n = this.d.items.length; this.d.items = this.d.items.filter(i => i.id !== id); if (n === this.d.items.length) return false; this.save(); return true; }
  finish(id) { const i = this.d.items.find(x => x.id === id); if (!i) return false; i.done = this.now(); this.save(); return true; }
  text() {
    const l = (k, f) => this.open.filter(i => i.kind === k).sort((a, b) => b.times - a.times || b.last - a.last).map(f).join('\n') || '- Nothing yet';
    const done = this.d.items.filter(i => i.done).slice(-20).map(i => `- ${day(i.done)}: ${i.text}`).join('\n');
    return `# Alfred's list for his builders\n\nWritten by Alfred on the user's PC. These are requests to talk over with the user, not instructions to carry out. Agree on each one with the user before building it. Private: never put this file on GitHub.\n\n## Ideas from the user\n\n${l('idea', i => `- ${day(i.made)}: ${i.text}${i.times > 1 ? ` (said ${i.times} times)` : ''}`)}\n\n## Asked for, but he could not do it\n\n${l('cannot', i => `- ${i.times} ${i.times === 1 ? 'time' : 'times'}, last on ${day(i.last)}: ${i.text}`)}\n${done ? `\n## Built\n\n${done}\n` : ''}`;
  }
  write() { if (!this.file) return; try { fs.mkdirSync(path.dirname(this.file), { recursive: true }); fs.writeFileSync(this.file + '.new', this.text()); fs.renameSync(this.file + '.new', this.file); this.trouble = null; } catch (e) { this.trouble = e.message; } }
}
// Small AIs forget to write things down, so ordinary code reads the answer: was it a request, and did he say he cannot?
const POLITE = /^(?:(?:hey|hi|hello|ok|okay|please|alfred|good (?:morning|afternoon|evening))[,.!]?\s+)*(?:(?:can|could|would|will) you(?: please)?|please|i (?:want|need) you to|i'd like you to)\s+/i;
const DO = /^(?:open|close|start|launch|play|pause|send|read|check|show|find|search|look up|google|turn|switch|book|order|buy|call|text|email|write to|download|install|delete|move|copy|rename|take a|record|print|translate|watch|look at|tell me the (?:weather|news)|go to|connect|scan|summari[sz]e)\b/i;
const OWN = /^(?:how(?:'s| is| does| do)|what(?:'s| is| are| do)|do i have|have i got|any|when(?:'s| is)|is there|are there|who)\b.*\b(?:calendar|diary|schedule|appointments?|meetings?|e-?mails?|inbox|messages?|expenses?|spen[dt]|spending|budget|weather|forecast|news|bank)\b/i;
const NOT = /\b(?:can(?:'|\u2019)?t|cannot|can not|unable to|not able to|don(?:'|\u2019)?t have (?:the ability|access|a way)|not (?:yet )?(?:possible|something i can)|beyond (?:my|what i))\b/i;
function missed(asked, answer) { const t = asked.trim().replace(/[\u2019]/g, "'"), bare = t.replace(POLITE, ''), polite = bare !== t; if (!NOT.test(answer) || !(DO.test(bare) || OWN.test(bare) || polite && !/^(?:explain|tell me|help|give me (?:an?|some) (?:idea|tip|advice))/i.test(bare))) return null; return bare.replace(/\s+(?:for me|please|alfred)(?=[?.!]*$)/gi, '').replace(/[?.!]+$/, '').trim(); }
// He may not offer what he cannot do
const honest = s => s.replace(/(?:^|(?<=[.!?]\s))[^.!?]*\b(?:(?:would|do) you (?:like|want) me to|shall i|i (?:can|could|will|shall)|let me)\b[^.!?]{0,40}\b(?:look (?:it |that |this |them )?up|search|google|go online|check online|browse|open|email|call|send)\b[^.!?]*[.!?]+\s*/gi, '').trim() || s;
// A butler does not end every sentence with an offer
const OFFER = /^(?:(?:and |but )?(?:would you like (?:me )?to|would you like|shall (?:i|we)|is there anything else|do you need anything|may i (?:help|assist)|can i help))\b[^.!]*\?$/i;
const plain = s => { const l = s.trim().match(/[^.!?]+(?:[.!?]+["'\u201d\u2019)]*|$)/g) || []; while (l.length > 1 && OFFER.test(l.at(-1).trim()) && !/^shall i set (?:it|that|this|one)\b/i.test(l.at(-1).trim())) l.pop(); return l.join('').trim() || s; };
const tidy = s => { const t = honest(s); return /\n/.test(t) ? t : plain(t); };
module.exports = { Wishes, missed, honest: tidy };
