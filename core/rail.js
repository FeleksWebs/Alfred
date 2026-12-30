'use strict';
// Multi-box right-edge rail (Layout 2): parses casual/reordered requests for 2 or 3 of
// calendar, emails and online AI team, optionally on a named monitor, and lays them out
// neatly along the right edge leaving ~60% of the monitor free on the left.
const SCREENS = require('./screens');

const ORD = { first: '1', '1st': '1', second: '2', '2nd': '2', third: '3', '3rd': '3', fourth: '4', '4th': '4', fifth: '5', '5th': '5', sixth: '6', '6th': '6' };
const NUMS = '(?:\\d|one|two|three|four|five|six)';
const MON = '(?:screens?|monitors?|displays?)';
const FAR = '(?:far|further|farther|furthest|farthest|very|most|extreme)';

const BAD_VERB = /\b(?:delete|remove|erase|clear|wipe|close|hide|shut|dismiss|send|reply|respond|forward|archive|unsubscribe|mark|remind me|remember that|forget|cancel|stop|don't|do not|never)\b/i;
const BAD_META = /^(?:what|who|why|how) (?:is|are|do|does|did|to|would|should|can i)\b|\b(?:if i (?:say|ask|tell)|when i (?:say|ask|tell)|from now on|in future|wish list|to-?do list|feature to build|later build|add (?:this|that) to)\b/i;
const ACTION = /\b(?:show(?:ing)?|open(?:ing)?|bring(?:ing)?|pull(?:ing)?|pop(?:ping)?|display(?:ing)?|put(?:ting)?|plac(?:e|ing)|dock(?:ing)?|pin(?:ning)?|stack(?:ing)?|lin(?:e|ing) up|arrang(?:e|ing)|lay(?:ing)? out|give|let me see|see|view|check(?:ing)?|load(?:ing)?|set(?:ting)? up|want(?: to see)?|need(?: to see)?)\b/i;
const LAYOUT_CUE = /\b(?:screen|monitor|display|right|left|edge|rail|corner|side|dock|docked|pin|pinned|stack|stacked|boxes|windows|panels|separate|all three|together on|over on|onto)\b/i;

// Target matchers (order-independent)
const TEAM_RE = [
  /\b(?:communication|conversations?|chats?|messages?|logs?|talks?|discussions?|replies|answers?) (?:between|with|from) (?:the |my |our |your )?(?:(?:online|other) )?(?:ai|a\.?i\.?|ais|a\.?i\.?s)(?: team)?\b/gi,
  /\b(?:the |my |our |your )?(?:(?:online|other) )?(?:ai|a\.?i\.?) team(?:'?s)?(?: (?:conversations?|chats?|messages?|logs?|answers?|replies|communication|window|panel|box|discussion))?\b/gi,
  /\b(?:the |my |our |your )?online team(?:'?s)?(?: (?:conversations?|chats?|messages?|logs?|answers?|replies|communication|window|panel|box|discussion))?\b/gi,
  /\b(?:the |my |our |your )?(?:ai|a\.?i\.?) (?:conversations?|chats?|messages?|logs?|communication|answers?|replies|window|panel)\b/gi,
  /\b(?:the |my |our |your )?online (?:ai|a\.?i\.?)(?: (?:conversations?|chats?|messages?|logs?|communication|answers?|window|panel))?\b/gi
];
const MAIL_RE = [
  /\b(?:my |the )?(?:(?:recent|latest|newest|last|unread|new) )?(?:e-?mails?|inbox(?:es)?|mail(?:box|boxes)?)(?: (?:window|panel|box|list))?\b/gi
];
const CAL_RE = [
  /\b(?:my |the )?(?:(?:upcoming|next|weekly|daily) )?(?:calendars?|schedules?|agendas?|diar(?:y|ies)|appointments?)(?: (?:window|panel|box|events?))?\b/gi
];

const SCREEN_PATTERNS = [
  new RegExp(`\\b(?:on|to|onto|over on|over to|in|at|of) (?:the |my )?(${MON} (?:number |no\\.? )?${NUMS})\\b`, 'i'),
  new RegExp(`\\b(?:on|to|onto|over on|over to|in|at|of) (?:the |my )?(?:(first|1st|second|2nd|third|3rd|fourth|4th|fifth|5th|sixth|6th) ${MON})\\b`, 'i'),
  new RegExp(`\\b(?:on|to|onto|over on|over to|in|at|of) (?:the |my )?((?:number |no\\.? )${NUMS}(?: ${MON})?)\\b`, 'i'),
  new RegExp(`\\b(?:on|to|onto|over on|over to|in|at|of) (?:the |my )?((?:${FAR} )?(?:left|right)(?: hand)?(?: side)?(?: (?:${MON}|one))?)\\b`, 'i'),
  new RegExp(`\\b(?:on|to|onto|over on|over to|in|at|of) (?:the |my )?((?:left|right) ?most(?: (?:${MON}|one))?)\\b`, 'i'),
  new RegExp(`\\b(?:on|to|onto|over on|over to|in|at|of) (?:the |my )?((?:middle|cent(?:er|re)|main|primary|biggest|largest|smallest|other|this)(?: (?:${MON}|one))?)\\b`, 'i')
];

const ALLOW_LEFTOVER = new Set([
  'hey', 'hi', 'ok', 'okay', 'alright', 'alfred', 'please', 'thanks', 'thank', 'you', 'can', 'could', 'would', 'will',
  'may', 'might', 'i', 'id', 'want', 'need', 'like', 'love', 'to', 'me', 'us', 'my', 'the', 'a', 'an', 'our', 'your',
  'all', 'both', 'three', 'two', 'those', 'these', 'them', 'it', 'up', 'out', 'over', 'here', 'there', 'now', 'just',
  'also', 'and', 'plus', 'with', 'as', 'well', 'along', 'together', 'at', 'once', 'same', 'time', 'side', 'by', 'in',
  'on', 'onto', 'into', 'for', 'of', 'from', 'show', 'showing', 'open', 'opening', 'bring', 'bringing', 'pull',
  'pulling', 'pop', 'popping', 'display', 'displaying', 'put', 'putting', 'place', 'placing', 'dock', 'docking',
  'docked', 'pin', 'pinning', 'pinned', 'stack', 'stacking', 'stacked', 'line', 'lining', 'arrange', 'arranging',
  'lay', 'laying', 'give', 'let', 'see', 'view', 'check', 'checking', 'load', 'loading', 'set', 'setting', 'go',
  'ahead', 'mind', 'quickly', 'quick', 'real', 'really', 'right', 'edge', 'rail', 'corner', 'area', 'areas',
  'responsible', 'neat', 'neatly', 'nice', 'nicely', 'box', 'boxes', 'window', 'windows', 'panel', 'panels', 'card',
  'cards', 'popup', 'popups', 'separate', 'separately', 'so', 'um', 'uh', 'well', 'actually', 'screen', 'monitor',
  'display', 'one', 'between', 'of'
]);

const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function tidy(raw) {
  return String(raw || '')
    .toLowerCase()
    .replace(/[\u2019\u2018`]/g, "'")
    .replace(/\bi'd\b/g, 'id')
    .replace(/\bcan't\b/g, 'cannot')
    .replace(/\bwon't\b/g, 'will not')
    .replace(/[?!.,;:()"\u201c\u201d]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractScreen(q, names = []) {
  // Check custom screen names first (e.g., "on the TV", "on my game monitor")
  const sortedNames = [...(names || [])].filter(Boolean).sort((a, b) => b.length - a.length);
  for (const nm of sortedNames) {
    const re = new RegExp(`\\b(?:on|to|onto|over on|over to|in|at|of) (?:the |my )?(${esc(nm.toLowerCase())}(?: ${MON})?)\\b`, 'i');
    const m = q.match(re);
    if (m) {
      const w = SCREENS.which(m[1], names);
      if (w) return { to: w.to, raw: m[0] };
    }
  }
  for (let idx = 0; idx < SCREEN_PATTERNS.length; idx++) {
    const m = q.match(SCREEN_PATTERNS[idx]);
    if (!m) continue;
    let phrase = m[1].trim();
    // Avoid grabbing "on the right edge / corner / rail" as "right monitor" when there's no monitor word
    if (idx === 3 && /\b(?:right|left)\b/.test(phrase) && !new RegExp(`\\b(?:${MON}|one)\\b`).test(phrase)) {
      const after = q.slice(m.index + m[0].length).trim();
      if (/^(?:edge|rail|corner|side)\b/.test(after) || /\bside$/.test(phrase)) continue;
    }
    if (idx === 1 && ORD[phrase]) phrase = 'screen ' + ORD[phrase];
    if (/^other(?:\b|$)/.test(phrase)) return { to: 'other', raw: m[0] };
    const w = SCREENS.which(phrase, names) || SCREENS.which(phrase.replace(/^number /, 'screen '), names);
    if (w) return { to: w.to, raw: m[0] };
  }
  return null;
}

/**
 * Parses a multi-box right-edge rail request.
 * Returns `{ kinds: ('cal'|'mail'|'team')[], screen, explicit }` or `null`.
 */
function ask(raw, names = []) {
  const q = tidy(raw);
  if (!q) return null;
  const words = q.split(' ');
  if (words.length < 2 || words.length > 36) return null;
  if (BAD_VERB.test(q) || BAD_META.test(q)) return null;

  let rest = q;
  const hit = new Set();

  // Extract screen target first so "on screen 1" doesn't collide with other tokens
  const scr = extractScreen(rest, names);
  if (scr) rest = rest.replace(scr.raw, ' ').replace(/\s+/g, ' ').trim();

  // Match team BEFORE mail/cal so phrases like "messages between AI team" are consumed cleanly
  for (const re of TEAM_RE) {
    if (re.test(rest)) {
      hit.add('team');
      rest = rest.replace(re, ' ');
    }
    re.lastIndex = 0;
  }
  for (const re of MAIL_RE) {
    if (re.test(rest)) {
      hit.add('mail');
      rest = rest.replace(re, ' ');
    }
    re.lastIndex = 0;
  }
  for (const re of CAL_RE) {
    if (re.test(rest)) {
      hit.add('cal');
      rest = rest.replace(re, ' ');
    }
    re.lastIndex = 0;
  }

  const kinds = ['cal', 'mail', 'team'].filter(k => hit.has(k));
  if (kinds.length < 2) return null;

  const hasAction = ACTION.test(q);
  const explicit = !!scr || LAYOUT_CUE.test(q) || kinds.length === 3;
  // Without an action verb, require a clean list-only phrasing (e.g. "calendar, emails and AI team on screen 1")
  const leftover = rest.replace(/\s+/g, ' ').trim().split(' ').filter(w => w && !ALLOW_LEFTOVER.has(w));
  if (hasAction ? leftover.length > 2 : leftover.length > 0) return null;
  if (!hasAction && !explicit && kinds.length < 3) return null;

  return { kinds, screen: scr ? scr.to : null, explicit };
}

/**
 * Computes Layout 2 (Right-edge rail) rectangles for the requested boxes inside workArea.
 * All boxes dock along the right edge, leaving the left ~60% of the monitor free,
 * with zero overlap and guaranteed containment inside workArea.
 */
function layout(workArea, kinds = ['cal', 'mail', 'team']) {
  const a = workArea || { x: 0, y: 0, width: 1920, height: 1040 };
  const order = ['cal', 'mail', 'team'].filter(k => kinds.includes(k));
  if (!order.length) return {};

  const M = Math.max(6, Math.min(12, Math.round(Math.min(a.width, a.height) * 0.01)));
  const G = Math.max(6, Math.min(10, M));
  const maxW = Math.max(300, a.width - 2 * M);
  const minW = order.includes('team') ? 440 : 380;
  const wantW = Math.round(a.width * 0.38);
  const width = Math.min(maxW, Math.max(Math.min(minW, maxW), Math.min(760, wantW)));
  const x = Math.round(a.x + a.width - M - width);

  const n = order.length;
  const availH = Math.max(n * 180, a.height - 2 * M - G * (n - 1));
  const weights =
    n === 3 ? [0.30, 0.36, 0.34]
    : n === 2 ? (order[0] === 'cal' ? [0.46, 0.54] : [0.50, 0.50])
    : [1.0];

  const heights = weights.map(w => Math.floor(availH * w));
  const usedH = heights.reduce((s, h) => s + h, 0);
  heights[heights.length - 1] += Math.max(0, availH - usedH);

  // Respect comfortable minimums when space allows
  const mins = { cal: 220, mail: 220, team: 240 };
  if (availH >= order.reduce((s, k) => s + mins[k], 0)) {
    for (let i = 0; i < n; i++) {
      const need = mins[order[i]] - heights[i];
      if (need > 0) {
        heights[i] += need;
        let left = need;
        for (let j = 0; j < n && left > 0; j++) {
          if (j === i) continue;
          const spare = heights[j] - mins[order[j]];
          if (spare > 0) {
            const take = Math.min(spare, left);
            heights[j] -= take;
            left -= take;
          }
        }
      }
    }
  }

  const out = {};
  let y = Math.round(a.y + M);
  for (let i = 0; i < n; i++) {
    const h = Math.max(120, Math.min(heights[i], a.y + a.height - M - y));
    out[order[i]] = { x, y, width, height: h };
    y += h + G;
  }
  return out;
}

module.exports = { ask, layout };
