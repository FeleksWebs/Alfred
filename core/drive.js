'use strict';
// "What is on my F drive?", "open the garden plan on the F drive": the letter of a drive, and what is wanted there
const FIND = require('./find');
const L = '(?:(?:my |the |our )?([d-z])[: ]*[- ]?(?:drive|disk)|(?:the |my )?(?:drive|disk) ([d-z])\\b:?|([d-z]):[\\\\/]?(?=\\s|$))';
const AT = new RegExp(`\\b(?:(?:which is|that is|that's|it's|saved|stored) )?(?:on|in|from|at|onto|inside)\\s+${L}`, 'i'), ONLY = new RegExp(`^${L}$`, 'i'), one = m => (m[1] || m[2] || m[3]).toUpperCase();
/** -> { letter, op: 'open' } | { letter, op: 'find' | 'sum', rest } | null. C is left out: Windows lives there, his usual folders are enough */
function ask(raw) {
  const full = /^how full is (?:my |the )?(?:drive ([c-z])|([c-z]) drive)$/i.exec(String(raw).trim().replace(/[.!?]+$/, '')); if (full) return { letter: (full[1] || full[2]).toUpperCase(), op: 'space' };
  let t = String(raw).trim().replace(/[.!?]+$/, '').replace(/^(?:(?:okay|ok|please|alfred|um|uh|so)[, ]+)+/i, '').replace(/^(?:can|could|would|will) you (?:please )?/i, '').trim(), m;
  if (/\b(?:delete|remove|format|erase|empty|rename|copy|save|write|put|eject|clean)\b/i.test(t)) return null;
  if ((m = t.match(/^(?:open(?: up)?|show(?: me)?|go to|bring up)\s+(.+)$/i)) && (m = m[1].match(ONLY))) return { letter: one(m), op: 'open' };
  m = t.match(AT); if (!m) return null; const letter = one(m), rest = (t.slice(0, m.index) + ' ' + t.slice(m.index + m[0].length)).replace(/\s+/g, ' ').trim();
  if (/^(?:(?:(?:tell me|show me|check|see|let me see) )?(?:what(?:'s| is| are| do i have| have i got| i have| i've got| files(?: are)?| folders(?: are)?| stuff| things)?(?: there)?|which (?:files|folders) are)|show(?: me)?(?: (?:the|my|all))*(?: (?:files|folders|stuff|things|everything))?|tell me(?: (?:the|my|all))* (?:files|folders|stuff|things|everything)|list(?: the| my| all)*(?: (?:files|folders))?|look|have a look)$/i.test(rest)) return { letter, op: 'open' };
  if (/^(?:summari[sz]e|read|sum up|tell me what|what does)\b/i.test(rest)) return { letter, op: 'sum', rest };
  const f = rest.match(/^(?:open(?: up)?|find|look for|look|search(?: for)?|show(?: me)?|where(?:'s| is)|get|bring up|is there|do i have)\s+(?:for\s+)?(.+)$/i); return f ? { letter, op: 'find', rest: `find ${f[1]}` } : null;
}
module.exports = { ask, parse: (d, now) => FIND.ask(d.rest, now) };
