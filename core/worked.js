'use strict';
// Is somebody working on Alfred from outside? His builders keep one small lock file. It ends by itself.
const NAMES = [[/gemini|antigravity/i, 'Gemini'], [/claude/i, 'Claude'], [/codex|chatgpt/i, 'ChatGPT']];
/** text of the lock file -> { who, what, until } or null */
function read(text, now = Date.now()) {
  let l; try { l = JSON.parse(text); } catch { return null; } const until = Date.parse(l?.until); if (!l?.who || !(until > now) || until - now > 6 * 36e5 || l.who === 'alfred-build') return null; // his own order shows itself already
  const what = String(l.what || '').replace(/\b\d+\.\d+(?:\.\d+)?\b/g, '').replace(/[^\p{L}\p{N} ,'-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 40); return { who: (NAMES.find(n => n[0].test(l.who)) || [0, 'The AI team'])[1], what, until };
}
const bubble = w => w ? `${w.who} is working on me` : null;
const ASK = /^(?:is|are) (?:anyone|anybody|somebody|someone|the (?:ai |online )?team|claude|gemini|they|you)\b.*\b(?:working on|updating|changing|building)\b.*\b(?:you|yourself|alfred)\b|^(?:are you being|is alfred being) (?:worked on|updated|changed)\b|^(?:who(?:'s| is)|what(?:'s| is)) (?:working on|being (?:updated|changed|built) (?:in|on)|updating) (?:you|alfred)\b/i;
const asked = t => ASK.test(String(t).trim().replace(/^(?:(?:hey|okay|ok|so|alfred)[, ]+)+/i, ''));
const say = w => w ? `Yes, {sir}. ${w.who} is working on me${w.what ? `: ${w.what}` : ''}. It goes on a copy first, and I ask you before I restart.` : 'No, {sir}. Nobody is working on me at the moment.';
/** What his builders wrote about an update -> bullet list when written as bullets, or one/two short sentences, or '' */
const news = text => {
  const raw = String(text || '');
  const lines = raw.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  if (lines.some(l => /^[-\u2022*]\s+\S/.test(l))) {
    const out = []; let len = 0;
    for (const l of lines) {
      const m = l.match(/^(?:[-\u2022*]\s+)?(.+)$/);
      const item = (m ? m[1] : l).replace(/\s+/g, ' ').trim();
      if (!item) continue;
      const line = /^[-\u2022*]\s+/.test(l) ? `- ${item}` : item;
      if (out.length >= 6 || len + line.length > 460) break;
      out.push(line); len += line.length + 1;
    }
    return out.join('\n');
  }
  const t = raw.replace(/\s+/g, ' ').trim();
  return t.length > 260 ? t.slice(0, 260).replace(/\s+\S*$/, '') + '\u2026' : t;
};
module.exports = { read, bubble, asked, say, news };
