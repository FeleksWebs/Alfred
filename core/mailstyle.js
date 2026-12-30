'use strict';
// Parses user preferences for how Alfred lists emails in chat/voice and formats each row:
// - 'titles' (default): short sender + clipped top title only (no timestamps or body text)
// - 'names': sender/recipient names only
// - 'full': full sender, subject and timestamp
// Pure deterministic code; never touches email files.

const MAIL = /\b(?:e-?mails?|inbox|mail(?:box)?)\b/i;
const BAD = /\b(?:delete|remove|erase|clear|wipe|send|reply|respond|forward|archive|unsubscribe|mark)\b/i;
const NAMES = /\b(?:names?|senders?|recipients?|who (?:sent|they(?:'re| are) from|it(?:'s| is) from|(?:the |my |those |these )?e-?mails? (?:are|is) from|e-?mailed)|from whom)\b/i;
const TITLES = /\b(?:(?:top |short )?titles?|headings?|headlines?|subject lines?|subjects?)\b/i;
const ONLY = /\b(?:only|just|stick to|nothing else|not (?:all|everything|the whole|the full|the body|the details?|details?|the rest)|don't|do not|never|skip|without|instead|keep (?:it|them) short|short|brief)\b/i;
const RULE = /\b(?:next time|from now on|in future|in the future|always|stick to|when(?:ever)? (?:i|you)|if i (?:ask|tell|say)|don't (?:tell|show|read|list|give|talk)|do not (?:tell|show|read|list|give|talk)|only (?:tell|show|read|list|give|say|talk)|just (?:tell|show|read|list|give|say|talk)|remember (?:that|to)|make sure|go back to|back to|switch back)\b/i;
const FULL = /\b(?:everything|full(?: details?| e-?mail| list)?|all details?|whole|normal|as before|like before|with times?|with dates?|full subjects?)\b/i;
const NEG_FULL = /\b(?:don't|do not|not|no|without|skip|never)\b[^.?!]{0,40}\b(?:subjects?|everything|full|all(?: of)? (?:the |their |my )?e-?mails?|details?|entire|whole)\b/i;
const NEG_TITLES = /\b(?:don't|do not|not|no|without|skip|never)\b[^.?!]{0,25}\b(?:titles?|subjects?|headings?|headlines?)\b/i;
const CHECK_LEAD = /^(?:(?:hey|ok|okay|alfred|please|so|and)[, ]+)*(?:do you|did you|can you|are you) (?:remember|know|still remember)\b/i;
const HOW_Q = /^(?:(?:hey|ok|okay|alfred|please|so|and)[, ]+)*(?:how (?:do|will) you (?:list|show|tell|read|display)|do you only (?:tell|show|list|give|talk))\b/i;

function tidy(raw) {
  return String(raw || '')
    .toLowerCase()
    .replace(/[\u2019\u2018`]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function clip(text, max) {
  const s = String(text || '').replace(/\s+/g, ' ').trim();
  if (s.length <= max) return s;
  const cut = s.slice(0, max - 1);
  const sp = cut.lastIndexOf(' ');
  return (sp > Math.floor(max * 0.55) ? cut.slice(0, sp) : cut).replace(/[,.;:!?-]+$/, '').trimEnd() + '\u2026';
}

/**
 * Formats one email list item for chat and speech according to mode ('titles' | 'names' | 'full').
 */
function formatRow(m, i, mode = 'titles', ago = () => '') {
  const from = m?.from || 'Somebody';
  const subject = m?.subject || 'No subject';
  if (mode === 'names') return `${i + 1}. ${clip(from, 40)}`;
  if (mode === 'full') return `${i + 1}. ${from}: ${subject}, ${ago(m.at)}`;
  return `${i + 1}. ${clip(from, 28)}: ${clip(subject, 54)}`;
}

/**
 * Returns `{ op: 'set', mode: 'titles' | 'names' | 'full' }`,
 * `{ op: 'check', want: 'titles' | 'names' | 'full' | null }`, or `null`.
 */
function ask(raw, recent = false) {
  const q = tidy(raw);
  if (!q || q.length > 260) return null;
  if (BAD.test(q)) return null;
  const hasMail = MAIL.test(q);
  if (!hasMail && !recent) return null;

  const isCheck = CHECK_LEAD.test(q);
  const wantsFull = hasMail && FULL.test(q) && !NEG_FULL.test(q) && (RULE.test(q) || /\bagain\b|\binclude\b|\balso tell\b|\bback to\b|\b(?:like|as) before\b/i.test(q));
  const wantsTitles = !wantsFull && TITLES.test(q) && !NEG_TITLES.test(q) && (ONLY.test(q) || (RULE.test(q) && !/\bagain\b|\binclude\b|\bback to\b|\b(?:like|as) before\b/i.test(q)));
  const wantsNames = !wantsFull && !wantsTitles && NAMES.test(q) && (ONLY.test(q) || RULE.test(q));

  if (isCheck) {
    if (wantsTitles) return { op: 'check', want: 'titles' };
    if (wantsNames) return { op: 'check', want: 'names' };
    if (wantsFull) return { op: 'check', want: 'full' };
    if (hasMail && /\b(?:names?|senders?|recipients?|titles?|subjects?|how)\b/i.test(q)) return { op: 'check', want: null };
    return null;
  }

  if (HOW_Q.test(q) && hasMail) return { op: 'check', want: null };

  // Avoid stealing plain one-off questions like "who sent the last email?" or "what is the title of the first email?"
  if (/^(?:who|what|which|when|where|why|did|has|have|is|are)\b/i.test(q) && !RULE.test(q)) return null;

  if (wantsTitles && (hasMail ? (RULE.test(q) || ONLY.test(q)) : (RULE.test(q) && ONLY.test(q)))) {
    return { op: 'set', mode: 'titles' };
  }
  if (wantsNames && (hasMail ? (RULE.test(q) || ONLY.test(q)) : (RULE.test(q) && ONLY.test(q)))) {
    return { op: 'set', mode: 'names' };
  }
  if (wantsFull) {
    return { op: 'set', mode: 'full' };
  }
  return null;
}

module.exports = { ask, formatRow, clip };
