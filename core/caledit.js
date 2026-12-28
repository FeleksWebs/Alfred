'use strict';
// Removes, moves, and renames existing events in local .ics calendar files (Thunderbird-compatible).
// Plain JavaScript, no Electron, no external packages. Edits only the target VEVENT and verifies by reading back.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { read, times: calTimes } = require('./calendar');
const { parseWhen, midnight, addDays, same } = require('./dates');
const { digits, times: normTimes } = require('./words');

const DAY_CODE = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const DAY_FULL = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const p2 = n => String(n).padStart(2, '0');
const cap = s => s ? s[0].toUpperCase() + s.slice(1) : '';

// --- Rejections for non-calendar domains ---
const NO_LEAD = /^(?:what(?:'s|s)?|when(?:'s|s)?|where(?:'s|s)?|who(?:'s|s)?|why|how|which|is|are|was|were|do|does|did|don't|do not|never|am|have|has|show|list|read|check|tell|open|view|see|look|find|search|add|put|create|make|set|book|schedule|remind|remember|forget|undo)\b/i;
const NO_DOMAIN = /\b(?:remind(?:er|ers)?|timers?|alarms?|to-?do|to do|shopping|wish ?list|ideas?|grocer(?:y|ies)|packing|reading|watch|tasks?|jobs?|chores?|notes?|lists?|builders?|e-?mails?|inbox|messages?|mails?|files?|folders?|director(?:y|ies)|documents?|downloads?|desktop|pictures?|videos?|music|onedrive|tabs?|pages?|windows?|programs?|apps?|applications?|memor(?:y|ies)|screens?|monitors?|displays?|time ?line|day plan|volume|sound|brightness|settings?|speakers?|headphones?|sinks?|audio)\b/i;
const CAL_PHRASE = /\b(?:from|in|into|on|onto|out of|off)\s+(?:my |the )?(?:calendar|diary|agenda|schedule)\b/i;
const CAL_WORD = /\b(?:calendar|diary|agenda|schedule)\b/i;
const BARE_PRONOUN = /^(?:it|that|this|that one|this one|them|those|these|one|something)$/i;

const REMOVE_VERB = /^(?:delete|remove|cancel|clear|erase|drop|scrap|take\s+off|take\s+out|get\s+rid\s+of)\b\s*/i;
const MOVE_VERB = /^(?:move|reschedule|shift|postpone|bring\s+forward|push(?:\s+back)?|change|edit|update)\b\s*/i;
const RENAME_LEAD = /^(?:rename|retitle)\b\s*/i;
const RENAME_TITLE_LEAD = /^change\s+(?:the\s+)?(?:name|title)\s+of\s+/i;

/** Removes spoken filler and politeness from the start and end of a sentence. */
function stripPolite(raw) {
  let t = String(raw || '').trim().replace(/[\u2018\u2019]/g, "'").replace(/[.!?]+$/, '').trim(), was;
  do {
    was = t;
    t = t.replace(/^(?:(?:hey|hi|oh|listen|like)(?=,)|(?:hey|hi)(?=\s+(?:can|could|would|will) you)|(?:hey |ok |okay )?alfred|no,?\s+i (?:mean|meant)|i (?:mean|meant)|sorry|actually|well|u[mh]+|erm|so|and|then|now|okay|ok|please|(?:can|could|would|will|may|shall)\s+(?:you|we|i)(?:\s+please)?|i(?:'d| would) like(?:\s+you)?(?:\s+to)?|i (?:want|need)(?:\s+you)?(?:\s+to)?|let'?s|let us)[,.!]?\s+(?=\S)/i, '');
  } while (t !== was);
  do {
    was = t;
    if (t.split(/\s+/).length > 2) t = t.replace(/,?\s+(?:please|for me|real quick|quickly|right now|if you can|will you|would you|thank you|thanks|okay|ok|alfred)$/i, '');
  } while (t !== was);
  return t.trim();
}

/**
 * Parses a day and/or time phrase, returning ONLY what was actually said:
 * { day: Date|null, time: { h, m, assumed }|null, allDay: boolean, bad: boolean, rest: string } or null.
 * Uses midnight(now) for bare times so dates.js never shifts "11" or "half past ten" by +12h into the evening.
 */
function parseWhenSpec(raw, now, { bareTime = false } = {}) {
  let s = String(raw || '').trim();
  if (!s) return null;

  let allDay = false;
  if (/\b(?:for the )?(?:all|whole|full)[- ]day\b|\bfor the day\b/i.test(s)) {
    allDay = true;
    s = s.replace(/\b(?:for the )?(?:all|whole|full)[- ]day\b|\bfor the day\b/gi, ' ').replace(/\s+/g, ' ').trim();
  }

  // Handle explicit past relative days ("yesterday", "last Tuesday") not covered by core/dates.js.
  let pastDay = null;
  const today = midnight(now);
  const yest = s.match(/\b(?:on\s+)?yesterday\b/i);
  if (yest) {
    pastDay = addDays(today, -1);
    s = (s.slice(0, yest.index) + ' ' + s.slice(yest.index + yest[0].length)).replace(/\s+/g, ' ').trim();
  } else {
    const lastDay = s.match(/\blast\s+(sunday|monday|tuesday|wednesday|thursday|friday|saturday|sun|mon|tues?|weds?|thurs?|fri|sat)\b/i);
    if (lastDay) {
      const idx = DAY_FULL.findIndex(d => d.startsWith(lastDay[1].toLowerCase().slice(0, 3)));
      if (idx >= 0) {
        const diff = (now.getDay() - idx + 7) % 7 || 7;
        pastDay = addDays(today, -diff);
        s = (s.slice(0, lastDay.index) + ' ' + s.slice(lastDay.index + lastDay[0].length)).replace(/\s+/g, ' ').trim();
      }
    }
  }

  let norm = normTimes(digits(s)).replace(/\s+/g, ' ').trim();
  if (bareTime && norm) {
    if (/^(?:\d{1,2}(?:[:.]\d{2})?(?:\s*[ap]\.?m\.?)?|\d{3,4}|(?:half|quarter)\b)/i.test(norm)) {
      norm = normTimes('at ' + norm);
    }
  }

  const ref0 = midnight(now);
  let w = norm ? parseWhen(norm, now) : null;
  // Support "Friday 11" (day + bare trailing hour without "at") when parsing a destination.
  if (bareTime && w && w.hasDay && !w.hasTime && /^\d{1,2}$/.test(w.rest.trim())) {
    const wt = parseWhen('at ' + w.rest.trim(), ref0);
    if (wt && wt.hasTime && !wt.bad) {
      w = { ...w, hasTime: true, assumed: wt.assumed, at: new Date(w.at.getFullYear(), w.at.getMonth(), w.at.getDate(), wt.at.getHours(), wt.at.getMinutes()), rest: '' };
    }
  }

  if (!w && !pastDay && !allDay) return null;
  if (w && w.bad) return { day: null, time: null, allDay, bad: true, rest: w.rest };

  const hasDay = !!pastDay || !!(w && w.hasDay);
  const hasTime = !!(w && w.hasTime);
  const day = pastDay ? pastDay : (w && w.hasDay ? midnight(w.at) : null);

  let time = null;
  if (hasTime) {
    // Re-parse time against midnight(now) when assumed and no future day, avoiding dates.js +12h evening shift.
    let h = w.at.getHours(), m = w.at.getMinutes();
    if (w.assumed && (!w.hasDay || same(w.at, now))) {
      const w0 = parseWhen(norm, ref0);
      if (w0 && w0.hasTime && !w0.bad) {
        h = w0.at.getHours();
        m = w0.at.getMinutes();
      }
    }
    time = { h, m, assumed: !!w.assumed };
  }

  if (!day && !time && !allDay) return null;
  const rest = w ? w.rest : s;
  return { day, time, allDay, bad: false, rest };
}

/** Strips "all/every/all of them/whole series" flags and returns { text, all, everything }. */
function extractAllFlag(s) {
  let t = String(s || ''), all = false, everything = false;
  const take = (rx, isEvery = false) => {
    if (!rx.test(t)) return;
    all = true;
    if (isEvery) everything = true;
    t = t.replace(rx, ' ');
  };
  // Protect "all day" before checking for "all".
  t = t.replace(/\ball([- ])day\b/gi, '__ALL$1DAY__');
  take(/\b(?:,?\s*all of them|,?\s*them all|,?\s*every single one|,?\s*every one of them)\b/i);
  take(/\b(?:the\s+)?(?:whole|entire)\s+(?:repeating\s+|recurring\s+)?series\b/i);
  take(/\beverything\b/i, true);
  take(/\b(?:all|every)(?:\s+of)?(?:\s+(?:my|the|these|those))?\b/i);
  take(/\bseries\b/i);
  t = t.replace(/__ALL([- ])DAY__/g, 'all$1day').replace(/\s+/g, ' ').trim();
  return { text: t, all, everything };
}

/** Cleans an extracted event name (query string for find()). */
function cleanQueryName(s) {
  let t = String(s || '').replace(/\s+/g, ' ').trim();
  t = t.replace(/^[,;:\-–\s]+|[,;:\-–\s]+$/g, '');
  let was;
  do {
    was = t;
    t = t.replace(/^(?:the|my|a|an|that|this|for|on|at|in|from|of|about)\s+/i, '');
    t = t.replace(/\s+(?:for|on|at|in|from|of|to|by|about|and)$/i, '');
    t = t.replace(/^[,;:\-–\s]+|[,;:\-–\s]+$/g, '');
  } while (t !== was);
  // Drop trailing generic calendar nouns when another word names the event ("dentist appointment" -> "dentist").
  const stripped = t.replace(/\s+(?:calendar\s+)?(?:appointments?|events?|entries|entry|sessions?)$/i, '').trim();
  if (stripped) t = stripped;
  if (!t || BARE_PRONOUN.test(t)) return null;
  if (/^(?:appointments?|events?|entries|entry|calendar|diary|agenda|schedule)$/i.test(t)) return null;
  return t;
}

/** Cleans a new event title for rename. */
function cleanNewTitle(s) {
  let t = String(s || '').replace(/\s+instead$/i, '').replace(/\s+/g, ' ').trim();
  t = t.replace(/^["'\u201c\u201d]+|["'\u201c\u201d]+$/g, '').trim();
  if (!t || BARE_PRONOUN.test(t)) return null;
  return cap(t);
}

/** Strips calendar destination phrases like "from my calendar" and returns { text, hasCal }. */
function stripCalPhrase(s) {
  const hasCal = CAL_PHRASE.test(s) || CAL_WORD.test(s);
  const text = s
    .replace(/\b(?:from|in|into|on|onto|out of|off)\s+(?:my |the )?(?:calendar|diary|agenda|schedule)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return { text, hasCal };
}

/**
 * Parses a spoken or typed request to REMOVE, MOVE, or RENAME a calendar event.
 * Returns null when the sentence is not a calendar edit request.
 */
function ask(text, now = new Date()) {
  if (typeof text !== 'string' || !text.trim()) return null;
  let s = stripPolite(text);
  if (!s) return null;
  if (NO_LEAD.test(s) || NO_DOMAIN.test(s)) return null;

  const cal = stripCalPhrase(s);
  s = cal.text;
  const hasCal = cal.hasCal;

  // --- RENAME ---
  if (RENAME_LEAD.test(s) || RENAME_TITLE_LEAD.test(s)) {
    const body = s.replace(RENAME_TITLE_LEAD, '').replace(RENAME_LEAD, '').trim();
    const m = body.match(/^(.+?)\s+(?:to|as)\s+(.+)$/i);
    if (!m) return null;
    const newName = cleanNewTitle(m[2]);
    if (!newName) return null;
    const flag = extractAllFlag(m[1]);
    const w = parseWhenSpec(flag.text, now);
    if (w && w.bad) return null;
    const name = cleanQueryName(w ? w.rest : flag.text);
    if (!name) return null;
    const when = w ? { day: w.day, time: w.time, allDay: w.allDay } : null;
    return { op: 'rename', name, when, to: null, newName, all: flag.all };
  }

  // --- MOVE ---
  if (MOVE_VERB.test(s)) {
    const verbMatch = s.match(MOVE_VERB);
    const verb = verbMatch[0].trim().toLowerCase();
    let body = s.slice(verbMatch[0].length).replace(/\s+instead$/i, '').trim();
    if (!body) return null;

    // Form 1: "<target> from <oldWhen> to <newWhen>"
    const fromTo = body.match(/^(.+?)\s+from\s+(.+?)\s+to\s+(.+)$/i);
    if (fromTo) {
      const toSpec = parseWhenSpec(fromTo[3], now, { bareTime: true });
      const fromSpec = parseWhenSpec(fromTo[2], now, { bareTime: true });
      if (toSpec && !toSpec.bad && !toSpec.rest.trim() && fromSpec && !fromSpec.bad && !fromSpec.rest.trim()) {
        const flag = extractAllFlag(fromTo[1]);
        const extra = parseWhenSpec(flag.text, now);
        if (extra && extra.bad) return null;
        const name = cleanQueryName(extra ? extra.rest : flag.text);
        if (!name) return null;
        const when = {
          day: fromSpec.day || (extra && extra.day) || null,
          time: fromSpec.time || (extra && extra.time) || null,
          allDay: !!(fromSpec.allDay || (extra && extra.allDay))
        };
        const to = { day: toSpec.day, time: toSpec.time, allDay: toSpec.allDay };
        return { op: 'move', name, when, to, newName: null, all: flag.all };
      }
    }

    // Form 2: "<target> to <newWhen>" (try left-to-right so "to" in "quarter to four" stays intact)
    const allowFor = /^(?:reschedule|postpone|push|shift)/.test(verb);
    const sepRx = allowFor ? /\s+(?:to|for|until)\s+/gi : /\s+to\s+/gi;
    let chosen = null;
    let m;
    while ((m = sepRx.exec(body)) !== null) {
      const left = body.slice(0, m.index).trim();
      const right = body.slice(m.index + m[0].length).trim();
      if (!left || !right) continue;
      const toSpec = parseWhenSpec(right, now, { bareTime: true });
      if (toSpec && !toSpec.bad && !toSpec.rest.trim()) {
        chosen = { left, toSpec };
        break;
      }
    }
    if (!chosen) return null;

    const flag = extractAllFlag(chosen.left);
    const w = parseWhenSpec(flag.text, now);
    if (w && w.bad) return null;
    const name = cleanQueryName(w ? w.rest : flag.text);
    if (!name) return null;
    const when = w ? { day: w.day, time: w.time, allDay: w.allDay } : null;
    const to = { day: chosen.toSpec.day, time: chosen.toSpec.time, allDay: chosen.toSpec.allDay };
    return { op: 'move', name, when, to, newName: null, all: flag.all };
  }

  // --- REMOVE ---
  if (REMOVE_VERB.test(s)) {
    const verbMatch = s.match(REMOVE_VERB);
    const verb = verbMatch[0].trim().toLowerCase();
    let body = s.slice(verbMatch[0].length).trim();

    // "clear my calendar tomorrow" -> body after stripCalPhrase might be "my calendar tomorrow"
    if (verb === 'clear' && /^(?:my |the )?(?:calendar|diary|agenda|schedule)\b/i.test(body)) {
      body = body.replace(/^(?:my |the )?(?:calendar|diary|agenda|schedule)\b/i, '').trim();
      const w = parseWhenSpec(body, now);
      if (!w || w.bad || !w.day) return null;
      return { op: 'remove', name: null, when: { day: w.day, time: w.time, allDay: w.allDay }, to: null, newName: null, all: true };
    }

    const flag = extractAllFlag(body);
    const w = parseWhenSpec(flag.text, now);
    if (w && w.bad) return null;
    const when = w ? { day: w.day, time: w.time, allDay: w.allDay } : null;
    const name = cleanQueryName(w ? w.rest : flag.text);

    if (!name) {
      // Allow "delete everything in my calendar tomorrow" (requires calendar mention + a day).
      if (flag.all && hasCal && when && when.day) {
        return { op: 'remove', name: null, when, to: null, newName: null, all: true };
      }
      return null;
    }
    return { op: 'remove', name, when, to: null, newName: null, all: flag.all };
  }

  return null;
}

// --- Fuzzy matching for find() ---

const QUERY_NOISE = new Set(['the', 'my', 'a', 'an', 'appointment', 'appointments', 'event', 'events', 'meeting', 'meetings', 'session', 'sessions', 'entry', 'entries', 'calendar']);
const normText = s => String(s || '').toLowerCase().replace(/['\u2018\u2019]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

function levenshtein(a, b) {
  if (a === b) return 0;
  const m = a.length, n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
    }
    prev = cur;
  }
  return prev[n];
}

function phonetic(w) {
  return w
    .replace(/ph/g, 'f')
    .replace(/ck/g, 'k')
    .replace(/c(?=[eiy])/g, 's')
    .replace(/c/g, 'k')
    .replace(/g(?=[eiy])/g, 'j')
    .replace(/y/g, 'i')
    .replace(/(?:ti|ci)(?=[ao])/g, 'sh')
    .replace(/(.)\1+/g, '$1');
}

function tokenScore(q, t) {
  if (q === t) return 100;
  if (Math.min(q.length, t.length) >= 3 && (t.startsWith(q) || q.startsWith(t))) return 90;
  const maxLen = Math.max(q.length, t.length);
  const minLen = Math.min(q.length, t.length);
  if (maxLen <= 2) return 0;
  const d = levenshtein(q, t);
  if (d === 1 && maxLen >= 3) return 80;
  if (minLen >= 3 && phonetic(q) === phonetic(t)) return 75;
  if (d === 2 && minLen >= 5) return 65;
  return 0;
}

function matchTitleScore(query, title) {
  const qNorm = normText(query);
  const tNorm = normText(title);
  if (!qNorm || !tNorm) return 0;
  if (qNorm === tNorm) return 100;

  const rawTokens = qNorm.split(' ').filter(Boolean);
  const core = rawTokens.filter(w => !QUERY_NOISE.has(w));
  const qTokens = core.length ? core : rawTokens;
  const tTokens = tNorm.split(' ').filter(Boolean);

  const qCompact = qTokens.join('');
  const tCompact = tTokens.join('');
  if (qCompact.length >= 4 && tCompact.includes(qCompact)) return 95;

  let total = 0;
  for (const q of qTokens) {
    let best = 0;
    for (const t of tTokens) {
      const sc = tokenScore(q, t);
      if (sc > best) best = sc;
    }
    if (best === 0) return 0;
    total += best;
  }
  return Math.round(total / qTokens.length);
}

/**
 * Finds matching events from calendar.between().
 * Returns { one } | { many } | null. Next coming one first; never past events unless their day was said.
 */
function find(req, events, now = new Date()) {
  if (!req || !Array.isArray(events) || !events.length) return null;
  const when = req.when || null;
  const daySaid = !!(when && when.day);

  // 1. Filter by time (past rule + requested day/time).
  let pool = events.filter(e => {
    if (!e || !(e.start instanceof Date) || isNaN(e.start)) return false;
    const end = e.end instanceof Date && !isNaN(e.end) ? e.end : e.start;

    if (daySaid) {
      const dayStart = midnight(when.day);
      const dayEnd = addDays(dayStart, 1);
      if (e.day) {
        if (!(e.start < dayEnd && end > dayStart)) return false;
      } else {
        if (!same(e.start, dayStart)) return false;
      }
    } else {
      // Never an event from the past unless its day was said.
      if (e.day) {
        if (+end <= +now) return false;
      } else {
        if (+e.start < +now) return false;
      }
    }
    return true;
  });

  if (when && when.time) {
    const exact = pool.filter(e => !e.day && e.start.getHours() === when.time.h && e.start.getMinutes() === when.time.m);
    if (exact.length) {
      pool = exact;
    } else if (when.time.assumed) {
      const altH = (when.time.h + 12) % 24;
      pool = pool.filter(e => !e.day && e.start.getHours() === altH && e.start.getMinutes() === when.time.m);
    } else {
      pool = [];
    }
  }

  if (!pool.length) return null;

  // 2. "delete everything in my calendar tomorrow" (all + day, no name).
  if (!req.name) {
    if (!(req.all && daySaid)) return null;
    pool.sort((a, b) => +a.start - +b.start);
    return pool.length === 1 ? { one: pool[0] } : { many: pool };
  }

  // 3. Name matching (exact tier beats fuzzy tier).
  const scored = [];
  for (const e of pool) {
    const sc = matchTitleScore(req.name, e.title);
    if (sc > 0) scored.push({ e, sc });
  }
  if (!scored.length) return null;

  const hasExact = scored.some(x => x.sc >= 95);
  let hits = (hasExact ? scored.filter(x => x.sc >= 95) : scored).map(x => x.e);

  // Sort next coming one first.
  hits.sort((a, b) => +a.start - +b.start);

  // When no specific day was said, collapse multiple future occurrences of the same repeating UID to the next coming one.
  if (!daySaid) {
    const seenUid = new Set();
    hits = hits.filter(e => {
      if (!e.uid || !e.repeats) return true;
      if (seenUid.has(e.uid)) return false;
      seenUid.add(e.uid);
      return true;
    });
  }

  return hits.length === 1 ? { one: hits[0] } : { many: hits };
}

/** Computes new { start, end } for a move request, keeping duration and untouched date/time parts. */
function resolveTo(target, to) {
  if (!target || !to) return null;
  const base = to.day || midnight(target.start);
  const end0 = target.end instanceof Date && !isNaN(target.end) ? target.end : target.start;
  if (target.day && !to.time) {
    const days = Math.max(1, Math.round((+end0 - +target.start) / 864e5));
    const start = new Date(base.getFullYear(), base.getMonth(), base.getDate(), 0, 0, 0, 0);
    return { start, end: addDays(start, days) };
  }
  const dur = +end0 > +target.start ? (+end0 - +target.start) : 36e5;
  const h = to.time ? to.time.h : target.start.getHours();
  const m = to.time ? to.time.m : target.start.getMinutes();
  const start = new Date(base.getFullYear(), base.getMonth(), base.getDate(), h, m, 0, 0);
  return { start, end: new Date(+start + dur) };
}

// --- Low-level byte-preserving .ics helpers ---

const escIcs = s => String(s || '').replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/;/g, '\\;').replace(/,/g, '\\,');
const fmtDate = d => `${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}`;
const fmtLocal = d => `${fmtDate(d)}T${p2(d.getHours())}${p2(d.getMinutes())}${p2(d.getSeconds())}`;
const fmtUtc = d => `${d.getUTCFullYear()}${p2(d.getUTCMonth() + 1)}${p2(d.getUTCDate())}T${p2(d.getUTCHours())}${p2(d.getUTCMinutes())}${p2(d.getUTCSeconds())}Z`;

/** Folds an iCalendar line to at most 75 UTF-8 bytes without splitting code points. */
function fold(line, eol) {
  if (Buffer.byteLength(line, 'utf8') <= 75) return line;
  const out = [];
  let cur = '', bytes = 0;
  for (const ch of line) {
    const n = Buffer.byteLength(ch, 'utf8');
    if (bytes + n > 75 && cur) {
      out.push(cur);
      cur = ' ' + ch;
      bytes = 1 + n;
    } else {
      cur += ch;
      bytes += n;
    }
  }
  if (cur) out.push(cur);
  return out.join(eol);
}

const zoneFmtCache = new Map();
const HERE_TZ = Intl.DateTimeFormat().resolvedOptions().timeZone;
function getZoneFmt(tz) {
  if (!zoneFmtCache.has(tz)) {
    let f = null;
    try {
      f = new Intl.DateTimeFormat('en-GB', {
        timeZone: tz,
        hourCycle: 'h23',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
      });
    } catch { f = null; }
    zoneFmtCache.set(tz, f);
  }
  return zoneFmtCache.get(tz);
}

function momentInZone(tz, y, mo, d, h = 0, mi = 0) {
  if (tz === 'UTC') return new Date(Date.UTC(y, mo, d, h, mi));
  const f = tz && tz !== HERE_TZ ? getZoneFmt(tz) : null;
  if (!f) return new Date(y, mo, d, h, mi);
  const want = Date.UTC(y, mo, d, h, mi);
  let t = want;
  for (let k = 0; k < 2; k++) {
    const o = Object.fromEntries(f.formatToParts(new Date(t)).map(x => [x.type, +x.value]));
    const hr = o.hour === 24 ? 0 : o.hour;
    t += want - Date.UTC(o.year, o.month - 1, o.day, hr, o.minute);
  }
  return new Date(t);
}

function parseIcsDate(value, params = '') {
  const m = String(value || '').trim().match(/^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)?(Z)?)?$/);
  if (!m) return null;
  const tzMatch = String(params).match(/;TZID=(?:"([^"]+)"|([^;]+))/i);
  const tz = tzMatch ? (tzMatch[1] || tzMatch[2]) : '';
  const isDate = !m[4] || /;VALUE=DATE\b/i.test(params);
  const isUtc = !!m[7];
  const zone = isUtc ? 'UTC' : (!isDate ? tz : '');
  const w = [+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0)];
  const at = momentInZone(zone, ...w);
  const kind = isDate ? 'date' : isUtc ? 'utc' : tz ? 'tzid' : 'local';
  const tzRaw = tzMatch ? tzMatch[0] : '';
  return { at, day: isDate, w, zone, form: { kind, tz, params: String(params || ''), tzRaw } };
}

function wallParts(form, d) {
  if (form.kind === 'date') {
    return { y: d.getFullYear(), mo: d.getMonth(), d: d.getDate(), h: 0, mi: 0, s: 0 };
  }
  if (form.kind === 'utc') {
    return { y: d.getUTCFullYear(), mo: d.getUTCMonth(), d: d.getUTCDate(), h: d.getUTCHours(), mi: d.getUTCMinutes(), s: d.getUTCSeconds() };
  }
  if (form.kind === 'tzid') {
    const f = getZoneFmt(form.tz);
    if (f) {
      const o = Object.fromEntries(f.formatToParts(d).map(x => [x.type, +x.value]));
      return { y: o.year, mo: o.month - 1, d: o.day, h: o.hour === 24 ? 0 : o.hour, mi: o.minute, s: o.second };
    }
  }
  return { y: d.getFullYear(), mo: d.getMonth(), d: d.getDate(), h: d.getHours(), mi: d.getMinutes(), s: d.getSeconds() };
}

function formatValueInForm(form, d) {
  const p = wallParts(form, d);
  const ymd = `${p.y}${p2(p.mo + 1)}${p2(p.d)}`;
  if (form.kind === 'date') return ymd;
  const hms = `${p2(p.h)}${p2(p.mi)}${p2(p.s)}`;
  return form.kind === 'utc' ? `${ymd}T${hms}Z` : `${ymd}T${hms}`;
}

function formatDateProp(propName, form, d, { keepAllParams = false } = {}) {
  const val = formatValueInForm(form, d);
  if (keepAllParams) return `${propName}${form.params}:${val}`;
  if (form.kind === 'date') return `${propName};VALUE=DATE:${val}`;
  if (form.kind === 'tzid') return `${propName}${form.tzRaw}:${val}`;
  return `${propName}:${val}`;
}

/** Splits raw file into exact lines (lines.join('') === raw) and inspects every top-level VEVENT. */
function parseFileBlocks(raw) {
  const lines = (raw.match(/[^\r\n]*(?:\r\n|\n|\r)?/g) || []).filter(Boolean);
  const events = [];
  let i = 0;
  while (i < lines.length) {
    const t = lines[i].replace(/^\uFEFF/, '').replace(/\r?\n$/, '').trim();
    if (/^BEGIN:VEVENT$/i.test(t)) {
      const start = i;
      let depth = 0;
      i++;
      while (i < lines.length) {
        const cur = lines[i].replace(/\r?\n$/, '').trim();
        if (/^BEGIN:/i.test(cur)) depth++;
        else if (/^END:VEVENT$/i.test(cur) && depth === 0) {
          events.push(inspectVevent(lines.slice(start, i + 1), start, i + 1));
          i++;
          break;
        } else if (/^END:/i.test(cur) && depth > 0) depth--;
        i++;
      }
      continue;
    }
    i++;
  }
  return { lines, events };
}

function inspectVevent(blockLines, startLine, endLine) {
  const props = [];
  let depth = 0, firstNested = -1;
  for (let j = 1; j < blockLines.length - 1; j++) {
    const clean = blockLines[j].replace(/\r?\n$/, '');
    if (depth === 0) {
      if (/^[ \t]/.test(clean) && props.length && props[props.length - 1].end === j) {
        props[props.length - 1].end = j + 1;
        props[props.length - 1].unfolded += clean.slice(1);
        continue;
      }
      if (/^BEGIN:/i.test(clean.trim())) {
        if (firstNested < 0) firstNested = j;
        depth++;
        continue;
      }
      props.push({ start: j, end: j + 1, unfolded: clean });
    } else {
      if (/^BEGIN:/i.test(clean.trim())) depth++;
      else if (/^END:/i.test(clean.trim())) depth--;
    }
  }

  for (const p of props) {
    const m = p.unfolded.match(/^([A-Z0-9-]+)((?:;(?:"[^"]*"|[^:"])*)?):(.*)$/i);
    if (m) {
      p.name = m[1].toUpperCase();
      p.params = m[2] || '';
      p.value = m[3];
    } else {
      p.name = '';
      p.params = '';
      p.value = '';
    }
  }

  const byName = n => props.find(p => p.name === n) || null;
  const uidProp = byName('UID');
  const recProp = byName('RECURRENCE-ID');
  const startProp = byName('DTSTART');
  const endProp = byName('DTEND');
  const durProp = byName('DURATION');
  const rruleProp = byName('RRULE');
  const sumProp = byName('SUMMARY');
  const seqProp = byName('SEQUENCE');
  const modProp = byName('LAST-MODIFIED');
  const stampProp = byName('DTSTAMP');

  const dtstart = startProp ? parseIcsDate(startProp.value, startProp.params) : null;
  const dtend = endProp ? parseIcsDate(endProp.value, endProp.params) : null;
  const rec = recProp ? parseIcsDate(recProp.value, recProp.params) : null;

  return {
    startLine,
    endLine,
    blockLines,
    rawText: blockLines.join(''),
    eol: blockLines[0].endsWith('\r\n') ? '\r\n' : (blockLines[0].endsWith('\n') ? '\n' : null),
    insertAt: firstNested >= 0 ? firstNested : blockLines.length - 1,
    props,
    uid: uidProp ? uidProp.value.trim() : null,
    recProp,
    instead: rec ? +rec.at : null,
    startProp,
    dtstart,
    endProp,
    dtend,
    durProp,
    rruleProp,
    sumProp,
    seqProp,
    modProp,
    stampProp
  };
}

/** Rebuilds one VEVENT block while keeping every untouched line byte-identical. */
function rewriteVevent(ev, edits, extraLines, eol) {
  const byStart = new Map();
  for (const ed of edits) byStart.set(ed.prop.start, ed);
  const out = [];
  for (let j = 0; j < ev.blockLines.length; j++) {
    if (j === ev.insertAt && extraLines.length) {
      for (const l of extraLines) out.push(fold(l, eol) + eol);
    }
    const ed = byStart.get(j);
    if (ed) {
      if (ed.line !== null) out.push(fold(ed.line, eol) + eol);
      j = ed.prop.end - 1;
    } else {
      out.push(ev.blockLines[j]);
    }
  }
  return out;
}

/** Updates SEQUENCE (+1), LAST-MODIFIED, and DTSTAMP inside a VEVENT edit list. */
function addMetaEdits(ev, edits, extras, now) {
  const nextSeq = (ev.seqProp ? (parseInt(ev.seqProp.value.trim(), 10) || 0) : 0) + 1;
  const stamp = fmtUtc(now);
  const setOrAdd = (prop, line) => {
    if (prop) edits.push({ prop, line });
    else extras.push(line);
  };
  setOrAdd(ev.seqProp, `SEQUENCE:${nextSeq}`);
  setOrAdd(ev.modProp, `LAST-MODIFIED:${stamp}`);
  setOrAdd(ev.stampProp, `DTSTAMP:${stamp}`);
}

/** Builds a RECURRENCE-ID override VEVENT cloned from a master VEVENT. */
function buildOverrideVevent(master, { recAt, newStart, newEnd, newTitle, now, eol }) {
  const form = master.dtstart.form;
  const endForm = master.dtend ? master.dtend.form : form;
  const edits = [];
  const extras = [];

  for (const p of master.props) {
    if (p.name === 'RRULE' || p.name === 'EXDATE' || p.name === 'RDATE' || p.name === 'RECURRENCE-ID') {
      edits.push({ prop: p, line: null });
    }
  }

  edits.push({ prop: master.startProp, line: formatDateProp('DTSTART', form, newStart, { keepAllParams: true }) });
  if (master.endProp) {
    edits.push({ prop: master.endProp, line: formatDateProp('DTEND', endForm, newEnd, { keepAllParams: true }) });
  } else if (master.durProp && newEnd) {
    // Keep DURATION if length did not change; otherwise replace with DTEND.
    const oldDur = master.dtstart.day ? 864e5 : 0;
    if (+newEnd - +newStart !== oldDur) {
      edits.push({ prop: master.durProp, line: formatDateProp('DTEND', form, newEnd, { keepAllParams: true }) });
    }
  } else if (newEnd && (!form.kind || form.kind !== 'date' || +newEnd - +newStart !== 864e5)) {
    extras.push(formatDateProp('DTEND', form, newEnd, { keepAllParams: true }));
  }

  if (newTitle !== null) {
    if (master.sumProp) edits.push({ prop: master.sumProp, line: `SUMMARY:${escIcs(newTitle)}` });
    else extras.push(`SUMMARY:${escIcs(newTitle)}`);
  }

  extras.push(formatDateProp('RECURRENCE-ID', form, recAt));
  addMetaEdits(master, edits, extras, now);
  return rewriteVevent(master, edits, extras, eol);
}

/** Updates BYDAY inside a WEEKLY RRULE when moving a repeating series to another weekday. */
function shiftRruleByDay(rruleVal, oldDow, newDow) {
  if (oldDow === newDow) return rruleVal;
  const parts = String(rruleVal).split(';');
  if (!parts.some(p => /^FREQ=WEEKLY$/i.test(p.trim()))) return rruleVal;
  const oldCode = DAY_CODE[oldDow], newCode = DAY_CODE[newDow];
  return parts.map(p => {
    const m = p.match(/^BYDAY=(.+)$/i);
    if (!m) return p;
    const codes = m[1].split(',').map(c => c.trim().toUpperCase());
    if (!codes.includes(oldCode)) return p;
    const next = [...new Set(codes.map(c => (c === oldCode ? newCode : c)))];
    return 'BYDAY=' + next.join(',');
  }).join(';');
}

// --- File safety: validation, backup, atomic rename, read-back verification, rollback ---

function readCalendarRaw(file) {
  const raw = fs.readFileSync(file, 'utf8');
  if (!/^\uFEFF?[ \t]*BEGIN:VCALENDAR[ \t]*\r?$/im.test(raw) || !/^[ \t]*END:VCALENDAR[ \t]*\r?$/im.test(raw)) {
    throw new Error('Not a valid calendar file: missing BEGIN:VCALENDAR or END:VCALENDAR');
  }
  return { raw, eol: raw.includes('\r\n') ? '\r\n' : '\n' };
}

function makeBackup(file, backupDir, now) {
  const dir = backupDir || path.join(path.dirname(file), 'backup');
  fs.mkdirSync(dir, { recursive: true });
  const name = `${path.basename(file)}.${fmtUtc(now)}-${crypto.randomBytes(3).toString('hex')}.bak`;
  const dest = path.join(dir, name);
  fs.copyFileSync(file, dest);
  return dest;
}

function atomicWrite(file, content) {
  const tmp = path.join(path.dirname(file), `.${path.basename(file)}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`);
  try {
    fs.writeFileSync(tmp, content, 'utf8');
    fs.renameSync(tmp, file);
  } catch (err) {
    try { if (fs.existsSync(tmp)) fs.unlinkSync(tmp); } catch { /* ignore */ }
    throw err;
  }
}

function restoreBackup(file, backup) {
  const tmp = path.join(path.dirname(file), `.${path.basename(file)}.restore.${crypto.randomBytes(4).toString('hex')}.tmp`);
  try {
    fs.copyFileSync(backup, tmp);
    fs.renameSync(tmp, file);
  } catch {
    try { if (fs.existsSync(tmp)) fs.unlinkSync(tmp); } catch { /* ignore */ }
    fs.copyFileSync(backup, file);
  }
}

function fingerprint(e) {
  const rule = e.rule ? Object.keys(e.rule).sort().map(k => `${k}=${e.rule[k]}`).join(';') : '';
  const no = [...(e.no || [])].sort((a, b) => a - b).join(',');
  return `${e.uid || ''}|${e.start ? +e.start : ''}|${e.end ? +e.end : ''}|${e.title || ''}|${e.where || ''}|${!!e.day}|${e.instead || ''}|${rule}|${no}`;
}

function countMap(list) {
  const m = new Map();
  for (const e of list) {
    const k = fingerprint(e);
    m.set(k, (m.get(k) || 0) + 1);
  }
  return m;
}

function sameOtherEvents(before, after, excludeFn) {
  const cBefore = countMap(before.filter(e => !excludeFn(e)));
  const cAfter = countMap(after.filter(e => !excludeFn(e)));
  if (cBefore.size !== cAfter.size) return false;
  for (const [k, n] of cBefore) {
    if (cAfter.get(k) !== n) return false;
  }
  return true;
}

function locateTarget(blocks, target) {
  if (!target) return null;
  if (target.uid) {
    const sameUid = blocks.filter(b => b.uid === target.uid);
    if (!sameUid.length) return null;
    const master = sameUid.find(b => !b.recProp) || null;
    const overrides = sameUid.filter(b => !!b.recProp);
    const override = target.instead != null
      ? overrides.find(b => b.instead === +target.instead) || null
      : (target.start instanceof Date ? overrides.find(b => b.instead === +target.start) || null : null);
    return { uid: target.uid, master, overrides, override, sameUid };
  }
  // Fallback for rare UID-less VEVENTs.
  if (target.start instanceof Date) {
    const hit = blocks.filter(b => !b.uid && b.dtstart && +b.dtstart.at === +target.start);
    if (hit.length === 1) return { uid: null, master: hit[0], overrides: [], override: null, sameUid: hit };
  }
  return null;
}

/** Runs an edit transaction with backup, concurrent-change retry (once), verification, and rollback. */
function runTransaction(file, opts, planFn) {
  const now = opts.now || new Date();
  const backupDir = opts.backupDir;

  for (let attempt = 0; attempt < 2; attempt++) {
    let raw, eol;
    try {
      ({ raw, eol } = readCalendarRaw(file));
    } catch (err) {
      return { ok: false, why: err.message };
    }

    const before = read(raw);
    const plan = planFn(raw, eol, before, now);
    if (!plan.ok) return plan;

    if (typeof opts._beforeWrite === 'function') opts._beforeWrite(attempt);

    // Check if the file changed on disk since we read it.
    let currentRaw;
    try {
      currentRaw = fs.readFileSync(file, 'utf8');
    } catch (err) {
      return { ok: false, why: err.message };
    }
    if (currentRaw !== raw) {
      if (attempt === 0) continue; // try once more
      return { ok: false, why: 'Calendar file changed while editing' };
    }

    let backup;
    try {
      backup = makeBackup(file, backupDir, now);
    } catch (err) {
      return { ok: false, why: `Could not back up calendar: ${err.message}` };
    }

    try {
      atomicWrite(file, plan.nextRaw);
      const after = read(fs.readFileSync(file, 'utf8'));
      const problem = plan.verify(before, after);
      if (problem) throw new Error(problem);
      return { ok: true, backup, undo: plan.makeUndo(backupDir) };
    } catch (err) {
      try { restoreBackup(file, backup); } catch { /* best effort */ }
      return { ok: false, why: err.message };
    }
  }
  return { ok: false, why: 'Calendar file changed while editing' };
}

/** Inserts raw VEVENT block strings right before the last END:VCALENDAR. */
function insertBeforeEnd(raw, eol, blockStrings) {
  const ends = [...raw.matchAll(/^[ \t]*END:VCALENDAR[ \t]*\r?$/gim)];
  if (!ends.length) throw new Error('Missing END:VCALENDAR');
  const idx = ends[ends.length - 1].index;
  const lead = idx > 0 && raw[idx - 1] !== '\n' ? eol : '';
  const payload = blockStrings.map(b => (b.endsWith('\n') ? b : b + eol)).join('');
  return raw.slice(0, idx) + lead + payload + raw.slice(idx);
}

/** Replaces a set of line-range operations in file lines while leaving all other lines untouched. */
function spliceLines(lines, ops) {
  // ops: [{ start, end, replacementLines }] sorted by start descending so earlier indices stay valid.
  const out = [...lines];
  const sorted = [...ops].sort((a, b) => b.start - a.start);
  for (const op of sorted) {
    out.splice(op.start, op.end - op.start, ...(op.replacementLines || []));
  }
  return out.join('');
}

/**
 * Removes an event (or one occurrence of a repeating event when only:true).
 * Returns { ok: true, backup, undo() } or { ok: false, why }.
 */
function remove(file, target, opts = {}) {
  const only = opts.only !== false;

  return runTransaction(file, opts, (raw, eol, before, now) => {
    const parsed = parseFileBlocks(raw);
    const loc = locateTarget(parsed.events, target);
    if (!loc) return { ok: false, why: 'Event not found in calendar file' };

    const isSeries = !!(loc.master && loc.master.rruleProp);
    const targetUid = loc.uid;
    const isTargetParsed = e => (targetUid ? e.uid === targetUid : (e.start && target.start && +e.start === +target.start && !e.uid));

    // Case A: Repeating event, remove ONLY this one occurrence.
    if (isSeries && only) {
      if (!(target.start instanceof Date) || isNaN(target.start)) {
        return { ok: false, why: 'Occurrence start date is required' };
      }
      const master = loc.master;
      const evEol = master.eol || eol;
      const exAt = target.instead != null ? new Date(target.instead) : target.start;
      const exLine = formatDateProp('EXDATE', master.dtstart.form, exAt);

      const edits = [];
      const extras = [exLine];
      addMetaEdits(master, edits, extras, now);
      const nextMasterLines = rewriteVevent(master, edits, extras, evEol);
      const nextMasterText = nextMasterLines.join('');

      const ops = [{ start: master.startLine, end: master.endLine, replacementLines: nextMasterLines }];
      const removedOverride = loc.override;
      if (removedOverride) {
        ops.push({ start: removedOverride.startLine, end: removedOverride.endLine, replacementLines: [] });
      }
      const nextRaw = spliceLines(parsed.lines, ops);
      const origMasterText = master.rawText;
      const origOverrideText = removedOverride ? removedOverride.rawText : null;
      const origOverrideInstead = removedOverride ? removedOverride.instead : null;

      return {
        ok: true,
        nextRaw,
        verify(bef, aft) {
          if (!sameOtherEvents(bef, aft, isTargetParsed)) return 'Verification failed: another event changed';
          const mAfter = aft.find(e => e.uid === targetUid && e.rule);
          const mBefore = bef.find(e => e.uid === targetUid && e.rule);
          if (!mAfter) return 'Verification failed: repeating series missing';
          if (!mAfter.no.includes(+exAt)) return 'Verification failed: EXDATE not applied';
          if (calTimes(mAfter, new Date(+exAt - 1), new Date(+exAt + 1)).length) return 'Verification failed: occurrence still present';
          for (const prevEx of mBefore.no) {
            if (!mAfter.no.includes(prevEx) && (!removedOverride || prevEx !== origOverrideInstead)) {
              return 'Verification failed: an existing EXDATE was lost';
            }
          }
          if (removedOverride && aft.some(e => e.uid === targetUid && e.instead === origOverrideInstead)) {
            return 'Verification failed: override occurrence still present';
          }
          return null;
        },
        makeUndo(backupDir) {
          let done = false;
          return (undoOpts = {}) => {
            if (done) return { ok: false, why: 'Already undone' };
            const res = runTransaction(file, { backupDir, ...undoOpts }, (uRaw, uEol) => {
              const uParsed = parseFileBlocks(uRaw);
              const uLoc = locateTarget(uParsed.events, { uid: targetUid });
              if (!uLoc || !uLoc.master || uLoc.master.rawText !== nextMasterText) {
                return { ok: false, why: 'Event was changed by someone else since this edit' };
              }
              if (origOverrideText && uLoc.overrides.some(o => o.instead === origOverrideInstead)) {
                return { ok: false, why: 'Event was changed by someone else since this edit' };
              }
              let restored = spliceLines(uParsed.lines, [{
                start: uLoc.master.startLine,
                end: uLoc.master.endLine,
                replacementLines: [origMasterText]
              }]);
              if (origOverrideText) restored = insertBeforeEnd(restored, uEol, [origOverrideText]);
              return {
                ok: true,
                nextRaw: restored,
                verify(uBef, uAft) {
                  if (!sameOtherEvents(uBef, uAft, isTargetParsed)) return 'Undo verification failed: another event changed';
                  const mAft = uAft.find(e => e.uid === targetUid && e.rule);
                  if (!mAft) return 'Undo verification failed: series missing';
                  if (origOverrideText) {
                    if (!uAft.some(e => e.uid === targetUid && e.instead === origOverrideInstead)) return 'Undo verification failed: override not restored';
                  } else if (mAft.no.includes(+exAt)) {
                    return 'Undo verification failed: EXDATE still present';
                  }
                  return null;
                },
                makeUndo: () => () => ({ ok: false, why: 'Cannot undo an undo' })
              };
            });
            if (res.ok) done = true;
            return res.ok ? { ok: true } : res;
          };
        }
      };
    }

    // Case B: Non-repeating event OR whole repeating series (only:false).
    const toRemove = loc.sameUid;
    const ops = toRemove.map(b => ({ start: b.startLine, end: b.endLine, replacementLines: [] }));
    const nextRaw = spliceLines(parsed.lines, ops);
    const removedTexts = toRemove.map(b => b.rawText);

    return {
      ok: true,
      nextRaw,
      verify(bef, aft) {
        if (!sameOtherEvents(bef, aft, isTargetParsed)) return 'Verification failed: another event changed';
        if (aft.some(isTargetParsed)) return 'Verification failed: event still present after removal';
        const expectedCount = bef.filter(e => !isTargetParsed(e)).length;
        if (aft.length !== expectedCount) return 'Verification failed: unexpected event count';
        return null;
      },
      makeUndo(backupDir) {
        let done = false;
        return (undoOpts = {}) => {
          if (done) return { ok: false, why: 'Already undone' };
          const res = runTransaction(file, { backupDir, ...undoOpts }, (uRaw, uEol) => {
            const uParsed = parseFileBlocks(uRaw);
            if (targetUid && uParsed.events.some(b => b.uid === targetUid)) {
              return { ok: false, why: 'Event was changed by someone else since this edit' };
            }
            const restored = insertBeforeEnd(uRaw, uEol, removedTexts);
            return {
              ok: true,
              nextRaw: restored,
              verify(uBef, uAft) {
                if (!sameOtherEvents(uBef, uAft, isTargetParsed)) return 'Undo verification failed: another event changed';
                if (!uAft.some(isTargetParsed)) return 'Undo verification failed: event not restored';
                return null;
              },
              makeUndo: () => () => ({ ok: false, why: 'Cannot undo an undo' })
            };
          });
          if (res.ok) done = true;
          return res.ok ? { ok: true } : res;
        };
      }
    };
  });
}

/**
 * Changes an event's start/end and/or title (one occurrence when only:true on a repeating event, or the whole series when only:false).
 * Returns { ok: true, backup, undo() } or { ok: false, why }.
 */
function change(file, target, opts = {}) {
  const only = opts.only !== false;
  const hasStart = opts.start instanceof Date && !isNaN(opts.start);
  const hasEnd = opts.end instanceof Date && !isNaN(opts.end);
  const hasTitle = typeof opts.title === 'string' && opts.title.trim().length > 0;
  if (!hasStart && !hasEnd && !hasTitle) {
    return { ok: false, why: 'Nothing to change' };
  }
  const wantTitle = hasTitle ? opts.title.trim() : null;

  return runTransaction(file, opts, (raw, eol, before, now) => {
    const parsed = parseFileBlocks(raw);
    const loc = locateTarget(parsed.events, target);
    if (!loc) return { ok: false, why: 'Event not found in calendar file' };

    const targetUid = loc.uid;
    const isTargetParsed = e => (targetUid ? e.uid === targetUid : (e.start && target.start && +e.start === +target.start && !e.uid));
    const isSeries = !!(loc.master && loc.master.rruleProp);

    // Case A: Repeating event, change ONLY this one occurrence via a RECURRENCE-ID override.
    if (isSeries && only && !loc.override) {
      if (!(target.start instanceof Date) || isNaN(target.start)) {
        return { ok: false, why: 'Occurrence start date is required' };
      }
      const master = loc.master;
      const evEol = master.eol || eol;
      const form = master.dtstart.form;
      const origStart = target.start;
      const parsedMaster = before.find(e => e.uid === targetUid && e.rule);
      const origDur = parsedMaster
        ? (form.kind === 'date'
          ? Math.max(1, Math.round((+parsedMaster.end - +parsedMaster.start) / 864e5))
          : (+parsedMaster.end - +parsedMaster.start))
        : (target.end ? (+target.end - +origStart) : (form.kind === 'date' ? 1 : 36e5));

      const newStart = hasStart ? opts.start : origStart;
      const newEnd = hasEnd
        ? opts.end
        : (form.kind === 'date' ? addDays(midnight(newStart), origDur) : new Date(+newStart + origDur));
      if (!form.kind || form.kind !== 'date') {
        if (hasEnd && newEnd <= newStart) return { ok: false, why: 'Event end must be after start' };
      }

      const overrideLines = buildOverrideVevent(master, {
        recAt: origStart,
        newStart,
        newEnd,
        newTitle: wantTitle,
        now,
        eol: evEol
      });
      const overrideText = overrideLines.join('');
      const recTs = +origStart;
      const expectedTitle = (wantTitle || (parsedMaster ? parsedMaster.title : target.title) || '').replace(/\r?\n/g, ' ').trim().slice(0, 120);

      // Insert the override right after the master VEVENT so every other byte stays untouched.
      const nextRaw = spliceLines(parsed.lines, [{
        start: master.endLine,
        end: master.endLine,
        replacementLines: overrideLines
      }]);

      return {
        ok: true,
        nextRaw,
        verify(bef, aft) {
          if (!sameOtherEvents(bef, aft, isTargetParsed)) return 'Verification failed: another event changed';
          const ov = aft.find(e => e.uid === targetUid && e.instead === recTs);
          if (!ov) return 'Verification failed: override occurrence not read back';
          if (+ov.start !== +newStart) return 'Verification failed: new start mismatch';
          if (master.endProp && +ov.end !== +newEnd) return 'Verification failed: new end mismatch';
          if (ov.title !== expectedTitle) return 'Verification failed: title mismatch';
          const mAfter = aft.find(e => e.uid === targetUid && e.rule);
          if (!mAfter || !mAfter.no.includes(recTs)) return 'Verification failed: master did not exclude overridden time';
          if (aft.length !== bef.length + 1) return 'Verification failed: unexpected event count';
          return null;
        },
        makeUndo(backupDir) {
          let done = false;
          return (undoOpts = {}) => {
            if (done) return { ok: false, why: 'Already undone' };
            const res = runTransaction(file, { backupDir, ...undoOpts }, (uRaw) => {
              const uParsed = parseFileBlocks(uRaw);
              const ov = uParsed.events.find(b => b.uid === targetUid && b.instead === recTs);
              if (!ov || ov.rawText !== overrideText) {
                return { ok: false, why: 'Event was changed by someone else since this edit' };
              }
              const restored = spliceLines(uParsed.lines, [{ start: ov.startLine, end: ov.endLine, replacementLines: [] }]);
              return {
                ok: true,
                nextRaw: restored,
                verify(uBef, uAft) {
                  if (!sameOtherEvents(uBef, uAft, isTargetParsed)) return 'Undo verification failed: another event changed';
                  if (uAft.some(e => e.uid === targetUid && e.instead === recTs)) return 'Undo verification failed: override still present';
                  if (uAft.length !== uBef.length - 1) return 'Undo verification failed: unexpected event count';
                  return null;
                },
                makeUndo: () => () => ({ ok: false, why: 'Cannot undo an undo' })
              };
            });
            if (res.ok) done = true;
            return res.ok ? { ok: true } : res;
          };
        }
      };
    }

    // Case B: Edit an existing VEVENT in place (non-repeating, existing override, or whole repeating series with only:false).
    const ev = (only && loc.override) ? loc.override : loc.master;
    if (!ev || !ev.dtstart) return { ok: false, why: 'Event has no valid DTSTART' };
    const evEol = ev.eol || eol;
    const form = ev.dtstart.form;
    const endForm = ev.dtend ? ev.dtend.form : form;

    const parsedEv = before.find(e => (
      targetUid
        ? (e.uid === targetUid && (ev.recProp ? e.instead === ev.instead : !e.instead))
        : (+e.start === +ev.dtstart.at && !e.uid)
    ));
    const origStart = ev.dtstart.at;
    const origEnd = parsedEv ? parsedEv.end : (ev.dtend ? ev.dtend.at : origStart);
    const origDays = Math.max(1, Math.round((+origEnd - +origStart) / 864e5));
    const origDurMs = +origEnd - +origStart;

    let newStart = origStart;
    let newEnd = origEnd;
    let nextRrule = null;

    if (hasStart) {
      if (isSeries && !only && target.start instanceof Date && +target.start !== +origStart) {
        // Shift master DTSTART by the calendar day delta and apply the new wall-clock time.
        const tP = wallParts(form, target.start);
        const nP = wallParts(form, opts.start);
        const mP = wallParts(form, origStart);
        const dayDelta = Math.round((Date.UTC(nP.y, nP.mo, nP.d) - Date.UTC(tP.y, tP.mo, tP.d)) / 864e5);
        const shiftedDate = new Date(Date.UTC(mP.y, mP.mo, mP.d + dayDelta));
        newStart = momentInZone(
          form.kind === 'utc' ? 'UTC' : (form.kind === 'tzid' ? form.tz : ''),
          shiftedDate.getUTCFullYear(),
          shiftedDate.getUTCMonth(),
          shiftedDate.getUTCDate(),
          form.kind === 'date' ? 0 : nP.h,
          form.kind === 'date' ? 0 : nP.mi
        );
        if (dayDelta !== 0 && ev.rruleProp) {
          const oldDow = new Date(Date.UTC(tP.y, tP.mo, tP.d)).getUTCDay();
          const newDow = new Date(Date.UTC(nP.y, nP.mo, nP.d)).getUTCDay();
          const updatedRule = shiftRruleByDay(ev.rruleProp.value, oldDow, newDow);
          if (updatedRule !== ev.rruleProp.value) nextRrule = updatedRule;
        }
        const explicitDur = hasEnd ? (+opts.end - +opts.start) : null;
        if (form.kind === 'date') {
          const days = explicitDur != null ? Math.max(1, Math.round(explicitDur / 864e5)) : origDays;
          newEnd = addDays(midnight(newStart), days);
        } else {
          newEnd = new Date(+newStart + (explicitDur != null ? explicitDur : origDurMs));
        }
      } else {
        newStart = form.kind === 'date' ? midnight(opts.start) : opts.start;
        if (hasEnd) {
          newEnd = form.kind === 'date' ? midnight(opts.end) : opts.end;
        } else if (form.kind === 'date') {
          newEnd = addDays(newStart, origDays);
        } else {
          newEnd = new Date(+newStart + origDurMs);
        }
      }
    } else if (hasEnd) {
      newEnd = form.kind === 'date' ? midnight(opts.end) : opts.end;
    }

    if (hasEnd && newEnd <= newStart) return { ok: false, why: 'Event end must be after start' };

    const edits = [];
    const extras = [];
    if (hasStart) {
      edits.push({ prop: ev.startProp, line: formatDateProp('DTSTART', form, newStart, { keepAllParams: true }) });
    }
    if (hasStart || hasEnd) {
      if (ev.endProp) {
        edits.push({ prop: ev.endProp, line: formatDateProp('DTEND', endForm, newEnd, { keepAllParams: true }) });
      } else if (hasEnd && ev.durProp) {
        edits.push({ prop: ev.durProp, line: formatDateProp('DTEND', form, newEnd, { keepAllParams: true }) });
      } else if (hasEnd) {
        extras.push(formatDateProp('DTEND', form, newEnd, { keepAllParams: true }));
      }
    }
    if (nextRrule !== null) {
      edits.push({ prop: ev.rruleProp, line: `RRULE:${nextRrule}` });
    }
    if (wantTitle !== null) {
      if (ev.sumProp) edits.push({ prop: ev.sumProp, line: `SUMMARY:${escIcs(wantTitle)}` });
      else extras.push(`SUMMARY:${escIcs(wantTitle)}`);
    }
    addMetaEdits(ev, edits, extras, now);

    const nextLines = rewriteVevent(ev, edits, extras, evEol);
    const nextText = nextLines.join('');
    const origText = ev.rawText;
    const evInstead = ev.instead;
    const isOverride = !!ev.recProp;
    const expectedTitle = (wantTitle || (parsedEv ? parsedEv.title : target.title) || '').replace(/\r?\n/g, ' ').trim().slice(0, 120);
    const nextRaw = spliceLines(parsed.lines, [{ start: ev.startLine, end: ev.endLine, replacementLines: nextLines }]);

    const isOther = e => {
      if (!targetUid) return +e.start === +origStart && !e.uid;
      return e.uid === targetUid && (isOverride ? e.instead === evInstead : !e.instead);
    };

    return {
      ok: true,
      nextRaw,
      verify(bef, aft) {
        if (!sameOtherEvents(bef, aft, isOther)) return 'Verification failed: another event changed';
        const hit = aft.find(e => (
          targetUid
            ? (e.uid === targetUid && (isOverride ? e.instead === evInstead : !e.instead))
            : (+e.start === +newStart && !e.uid)
        ));
        if (!hit) return 'Verification failed: edited event not read back';
        if (+hit.start !== +newStart) return 'Verification failed: start time mismatch';
        if ((ev.endProp || hasEnd) && +hit.end !== +newEnd) return 'Verification failed: end time mismatch';
        if (hit.title !== expectedTitle) return 'Verification failed: title mismatch';
        if (isSeries && !only && !hit.rule) return 'Verification failed: repeat rule missing';
        if (aft.length !== bef.length) return 'Verification failed: unexpected event count';
        return null;
      },
      makeUndo(backupDir) {
        let done = false;
        return (undoOpts = {}) => {
          if (done) return { ok: false, why: 'Already undone' };
          const res = runTransaction(file, { backupDir, ...undoOpts }, (uRaw) => {
            const uParsed = parseFileBlocks(uRaw);
            const cur = uParsed.events.find(b => (
              targetUid
                ? (b.uid === targetUid && (isOverride ? b.instead === evInstead : !b.recProp))
                : (b.rawText === nextText)
            ));
            if (!cur || cur.rawText !== nextText) {
              return { ok: false, why: 'Event was changed by someone else since this edit' };
            }
            const restored = spliceLines(uParsed.lines, [{ start: cur.startLine, end: cur.endLine, replacementLines: [origText] }]);
            return {
              ok: true,
              nextRaw: restored,
              verify(uBef, uAft) {
                if (!sameOtherEvents(uBef, uAft, isOther)) return 'Undo verification failed: another event changed';
                const back = uAft.find(e => (
                  targetUid
                    ? (e.uid === targetUid && (isOverride ? e.instead === evInstead : !e.instead))
                    : (+e.start === +origStart && !e.uid)
                ));
                if (!back || +back.start !== +origStart) return 'Undo verification failed: original event not restored';
                return null;
              },
              makeUndo: () => () => ({ ok: false, why: 'Cannot undo an undo' })
            };
          });
          if (res.ok) done = true;
          return res.ok ? { ok: true } : res;
        };
      }
    };
  });
}

module.exports = { ask, find, remove, change, resolveTo };
