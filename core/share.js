'use strict';
// "Tell the online team what we said about the calendar": a part of this chat for the online AIs.
// Nothing goes out from here. It only finds the lines and takes private bits out; the user reads the exact text and says yes first.
const { hide, topics } = require('./report'), { secret } = require('./memory');
const TEAM = "(?:(?:the |my |your |our )?(?:(?:other |online |ai )+teams?|(?:online |other )*ai'?s?)|gemini|chat ?gpt|codex|co-?pilot|claude)";
const KEY = s => /gemini/i.test(s) ? 'gemini' : /gpt|codex/i.test(s) ? 'chatgpt' : /pilot/i.test(s) ? 'copilot' : /claude/i.test(s) ? 'claude' : null;
const CHAT = '(?:chat|conversation|discussion)s?', WE = "(?:we|you and i|i and you|me and you) (?:(?:have |had |'ve )?(?:just |were |been )*(?:said|talked|talking|discussed|discussing|spoke|spoken|speaking|chatted|chatting))(?: (?:just now|today|earlier|before))?";
const ABOUT = '(?:\\s+(?:about|on|regarding)\\s+(.+?)| about)?', OURS = `(?:(?:this|that|these|those|our|the|my)(?: (?:last|whole|latest|previous))? ${CHAT}(?: ${'(?:we (?:just )?had|with you)'})?|(?:what|everything|all) ${WE})`;
const LEAD = '^(?:(?:okay|ok|so|and|now|please|alfred|also)[\\s,]+)*(?:(?:can|could|would|will) you (?:please )?|i want you to |i would like you to )?', END = '(?:,? (?:please|now|for me))*[.!?]*$';
const A = new RegExp(`${LEAD}(?:tell|show|send|give|let|ask) (${TEAM}) (?:know |see |read |look at |to (?:read|look at|see|check|go over) )?(?:about )?${OURS}${ABOUT}${END}`, 'i');
const B = new RegExp(`${LEAD}(?:send|share|pass|give|show|forward) ${OURS}${ABOUT} (?:on )?(?:to|with) (${TEAM})${END}`, 'i');
/** Is it a request to pass a part of the chat on? { who, about } or null */
function ask(t) {
  t = String(t || '').trim().replace(/[\u2019]/g, "'"); let m = A.exec(t); if (m) return { who: KEY(m[1]), about: topic(m[2]) };
  m = B.exec(t); return m ? { who: KEY(m[2]), about: topic(m[1]) } : null;
}
const topic = s => { s = String(s || '').replace(/[.!?]+$/, '').replace(/^(?:the|my|our|a|an) /i, '').trim(); return !s || /^(?:this|that|it|them)$/i.test(s) ? null : s; };
const LITTLE = new Set(['the', 'and', 'for', 'our', 'your', 'with', 'about', 'that', 'this', 'new', 'how', 'what', 'when', 'should']);
const stem = w => w.length > 4 ? w.replace(/(?:ies|es|s|y)$/, '') : w, MARK = 'I would send this';
/** The latest exchanges, oldest first. log: [text, 1 = the user, 'mail'] and its last line is the request itself */
function pick(log, about = null, { max = 6, room = 1400 } = {}) {
  const pairs = []; let p = null;
  for (const [t, me, kind] of (log || []).slice(0, -1)) {
    if (me) pairs.push(p = { me: String(t || ''), him: [], bad: !t || t === '(something private, not kept)' || !!secret(String(t)) || !!ask(t) });
    else if (p) { p.him.push(String(t || '')); if (kind || secret(String(t || '')) || String(t).startsWith(MARK)) p.bad = true; }
  }
  const words = about ? [...new Set((about.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || []).filter(w => !LITTLE.has(w)).map(stem))] : [];
  if (about && !words.length) return { text: '', n: 0, topics: [] };
  const good = pairs.filter(x => { if (x.bad || !x.him.length) return false; const all = (x.me + ' ' + x.him.join(' ')).toLowerCase().match(/[\p{L}\p{N}]+/gu) || []; return words.every(w => all.some(a => stem(a) === w)); });
  const cut = (s, n) => { s = s.replace(/\s*\n\s*/g, ' / ').trim(); return s.length > n ? s.slice(0, n - 1) + '\u2026' : s; }, out = []; let size = 0;
  // private bits come out before anything is cut, so half a number can never slip through
  for (const x of good.slice(-max).reverse()) { const s = `Me: ${cut(hide(x.me).text, 300)}\nAlfred: ${cut(hide(x.him.join(' ')).text, 400)}`; if (out.length && size + s.length > room) break; out.unshift(s); size += s.length; }
  const text = out.join('\n'); return { text, n: out.length, topics: topics(text) };
}
const question = text => `Below is a part of my chat with Alfred, the assistant on my computer. Read it, answer what is still open in it, and say what you would do next.\n\n${text}`;
const preview = r => `${MARK}, {sir}:\n${r.text}\n${r.topics.length ? `Careful: it mentions ${r.topics.join(' and ')}.\n` : ''}Shall I?`;
module.exports = { ask, pick, question, preview };
