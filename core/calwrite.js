'use strict';
// Adds or removes one event in local .ics calendar files (Thunderbird-compatible).
// Plain code decides everything: dates, times, file choice, escaping, folding and rollback.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { p2, cap, stripPolite, escIcs, fmtDate, fmtUtc, fold, makeBackup, restoreBackup, fmtLocal } = require('./calfile');
const { read, times: eventTimes } = require('./calendar');
const { parseWhen, longDate, clock, midnight, addDays } = require('./dates');
const { digits, times } = require('./words');
const WHEN = require('./calwhen'), ENDS = require('./ends');

const CODE = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const FULL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const D = '(?:mon(?:day)?|tue(?:s(?:day)?)?|wed(?:nesday|s)?|thu(?:r(?:s(?:day)?)?)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?)';
const dayNum = s => ['su', 'mo', 'tu', 'we', 'th', 'fr', 'sa'].indexOf(s.slice(0, 2).toLowerCase());

// Phrases that reject non-add requests (queries, reminders, lists, deletes, edits)
const NO_LEAD = /^(?:what(?:'s|s)?|when(?:'s|s)?|where(?:'s|s)?|who(?:'s|s)?|why|how|which|is|are|was|were|do|does|did|am|have|has|show|list|read|check|tell|open|view|see|look|find|search|delete|remove|cancel|clear|erase|drop|move|reschedule|change|edit|update|rename|shift|postpone|undo|remind|don't let me forget|do not let me forget|forget|remember)\b/i;
const NO_OBJ = /\b(?:remind me|reminders?|timers?|alarms?)\b/i;
const CAL_REM = /\b(?:calendar|diary|agenda)\s+reminders?\b|\breminders?\s+(?:to|in|into|on|onto)\s+(?:my |the )?(?:calendar|diary|agenda)\b/i;
const NO_LIST = /\b(?:to|on|onto|in|into|with)\s+(?:my |the |our |your )?(?:(?:to-?do|to do|shopping|wish|ideas?|grocer(?:y|ies)|packing|reading|watch|tasks?|jobs?|chores?|notes?|reminders?)\b(?:\s+list)?|list\b)/i;

// Calendar add signals
const CAL_PHRASE = /\b(?:to|in|into|on|onto)\s+(?:my |the )?(?:calendar|diary|agenda|schedule)\b/i;
const CAL_WORD = /\b(?:calendar|diary|agenda)\b/i;
const ADD_VERB = /^(?:add|put(?:\s+in)?|place|stick|pop|save|enter|log|record|insert|create|make|set(?:\s+up)?|book(?:\s+in)?|schedule)\b/i;
const EVENT_ADD = /^(?:add|put(?:\s+in)?|create|make|set(?:\s+up)?|new)\s+(?:a |an |my |the )?(?:new )?(?:calendar\s+(?:event|appointment|meeting|reminder)|event|appointment|meeting)\b/i;
const EVEN_ADD = /^(?:add|put(?:\s+in)?|create|make|set(?:\s+up)?|new)\s+(?:a |an |my |the )?(?:new )?(?:calendar\s+)?even\b(?=(?:\s+for\s+me\b)?(?:\s+(?:for|on|at|in|every|each|tomorrow|today|next|this|about|called|named|titled)\b|\s*:))/i;
const HAS_WHEN = /\b(?:every|each|tomorrow|today|tonight|calendar|diary|agenda|schedule|mon(?:day)?|tue(?:s(?:day)?)?|wed(?:nesday|s)?|thu(?:r(?:s(?:day)?)?)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?)\b|\d{1,2}[:.]\d{2}|\b\d{1,2}\s*[ap]m\b/i;
const LEAD_EVENT = /^(?:add|put(?:\s+in)?|create|make|set(?:\s+up)?|new)\s+(?:a |an |my |the )?(?:new )?(?:calendar\s+(?:event|reminder)|event|even(?=(?:\s+for\s+me\b)?(?:\s+(?:for|on|at|in|every|each|tomorrow|today|next|this|about|called|named|titled)\b|\s*:)))\b(?:\s+for\s+me\b)?(?:\s*(?:for|about|called|named|titled|:)\s*)?/i;
const WHOLE_DAY_WORD = /\b(?:birthday|bday|anniversary|holiday|vacation|day off|bank holiday|public holiday|annual leave|wedding day|name day|christmas|easter)\b/i;

/** Extracts an RRULE string and (when specific weekdays/daily) day numbers 0..6. */
function extractRepeat(s) {
  let m, repeat = null, repeatDays = null;
  const cut = (rx, fn) => {
    m = s.match(rx);
    if (!m) return false;
    const rep = fn(m);
    if (rep === false) return false;
    s = s.slice(0, m.index) + (typeof rep === 'string' ? rep : ' ') + s.slice(m.index + m[0].length);
    return true;
  };
  const byDays = list => {
    const nums = [...new Set([...list.matchAll(new RegExp(`\\b(${D})s?\\b`, 'gi'))].map(x => dayNum(x[1])).filter(n => n >= 0))];
    if (!nums.length) return null;
    nums.sort((a, b) => (a || 7) - (b || 7));
    return { nums, rrule: 'FREQ=WEEKLY;BYDAY=' + nums.map(n => CODE[n]).join(',') };
  };

  if (cut(/\b(?:(?:every|each)\s+(?:(\d+)\s+)?years?|yearly|annually|once a year)\b/i, x => {
    const n = x[1] ? +x[1] : 1;
    repeat = n > 1 ? `FREQ=YEARLY;INTERVAL=${n}` : 'FREQ=YEARLY';
  })) return { s, repeat, repeatDays };

  if (cut(/\b(?:(?:every|each)\s+(?:(\d+)\s+)?months?|monthly|once a month)\b/i, x => {
    const n = x[1] ? +x[1] : 1;
    repeat = n > 1 ? `FREQ=MONTHLY;INTERVAL=${n}` : 'FREQ=MONTHLY';
  })) return { s, repeat, repeatDays };

  if (cut(/\b(?:every\s+other\s+week|fortnightly|bi-?weekly|(?:every|each)\s+(\d+)\s+weeks?)\b/i, x => {
    const n = x[1] ? +x[1] : 2;
    repeat = n > 1 ? `FREQ=WEEKLY;INTERVAL=${n}` : 'FREQ=WEEKLY';
  })) return { s, repeat, repeatDays };

  if (cut(/\b(?:(?:on |for )?(?:every (?:single )?day|each day|daily)|every\s+(morning|afternoon|evening|night)|(?:every|each)\s+(\d+)\s+days?)\b/i, x => {
    const n = x[2] ? +x[2] : 1;
    repeat = n > 1 ? `FREQ=DAILY;INTERVAL=${n}` : 'FREQ=DAILY';
    repeatDays = [0, 1, 2, 3, 4, 5, 6];
    if (x[1]) return ` in the ${x[1].toLowerCase() === 'night' ? 'evening' : x[1].toLowerCase()} `;
  })) return { s, repeat, repeatDays };

  if (cut(/\b(?:on |for )?(?:every |each )?(?:weekdays?|working days?|work days?)\b/i, () => {
    repeat = 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR';
    repeatDays = [1, 2, 3, 4, 5];
  })) return { s, repeat, repeatDays };

  if (cut(/\b(?:on |for )?(?:every |each )?weekends?\b/i, () => {
    repeat = 'FREQ=WEEKLY;BYDAY=SA,SU';
    repeatDays = [0, 6];
  })) return { s, repeat, repeatDays };

  // "every Tuesday and Friday", "each Monday, Wednesday and Friday"
  const listRx = new RegExp(`\\b(?:on\\s+)?(?:every|each)\\s+((?:${D}s?)(?:\\s*(?:,|and|&)\\s*(?:(?:every|each|on)\\s+)?${D}s?)*)\\b(?:\\s+(?:every|each)\\s+week|\\s+weekly)?`, 'i');
  if (cut(listRx, x => {
    const r = byDays(x[1]);
    if (!r) return false;
    repeat = r.rrule;
    repeatDays = r.nums;
  })) return { s, repeat, repeatDays };

  // "on Tuesdays and Fridays" (plural full day names)
  const plurRx = new RegExp(`\\b(?:on\\s+)?((?:${D}s?)(?:\\s*(?:,|and|&)\\s*(?:on\\s+)?${D}s?)*)\\b`, 'i');
  if (cut(plurRx, x => {
    if (!/\b(?:mon|tues|wednes|thurs|fri|satur|sun)days\b/i.test(x[1])) return false;
    const r = byDays(x[1]);
    if (!r) return false;
    repeat = r.rrule;
    repeatDays = r.nums;
  })) return { s, repeat, repeatDays };

  // "on Friday every week" / "Tuesday and Friday weekly"
  const tailRx = new RegExp(`\\b(?:on\\s+)?((?:${D})(?:\\s*(?:,|and|&)\\s*(?:on\\s+)?${D})*)\\s+(?:(?:every|each)\\s+week|weekly)\\b`, 'i');
  if (cut(tailRx, x => {
    const r = byDays(x[1]);
    if (!r) return false;
    repeat = r.rrule;
    repeatDays = r.nums;
  })) return { s, repeat, repeatDays };

  if (cut(/\b(?:(?:every|each)\s+week|weekly|once a week)\b/i, () => {
    repeat = 'FREQ=WEEKLY';
  })) return { s, repeat, repeatDays };

  return { s, repeat, repeatDays };
}

/** Extracts an explicit time range ("from 12 to 1 pm", "between 10 and 11:30", "17.30 to 19.00"). */
function extractRange(s, part) {
  const TM = '(\\d{1,2})(?:[:.](\\d{2}))?(?:\\s*(am|pm))?';
  const rxs = [
    new RegExp(`\\bfrom\\s+${TM}\\s*(to|until|till|til|-|\\u2013)\\s*${TM}\\b`, 'i'),
    new RegExp(`\\bbetween\\s+${TM}\\s*(and)\\s*${TM}\\b`, 'i'),
    new RegExp(`\\b(?:at\\s+)?${TM}\\s*(to|until|till|til|-|\\u2013)\\s*${TM}\\b`, 'i')
  ];
  const to24 = (h, ap) => (h % 12) + (/^p/i.test(ap) ? 12 : 0);

  for (let i = 0; i < rxs.length; i++) {
    const m = s.match(rxs[i]);
    if (!m) continue;
    const [, rh1, rm1, ap1, sep, rh2, rm2, ap2] = m;
    // Bare "10 to 4" without "from" can be British time (3:50), so require minutes, am/pm or hyphen.
    if (i === 2 && !(rm1 || ap1 || rm2 || ap2 || /^[-–]$/.test(sep))) continue;
    const h1 = +rh1, m1 = +(rm1 || 0), h2 = +rh2, m2 = +(rm2 || 0);
    if (m1 > 59 || m2 > 59 || h1 > 24 || h2 > 24) continue;
    if ((ap1 && (h1 < 1 || h1 > 12)) || (ap2 && (h2 < 1 || h2 > 12))) continue;

    let H1 = h1, H2 = h2;
    if (ap1 && ap2) {
      H1 = to24(h1, ap1);
      H2 = to24(h2, ap2);
    } else if (ap2) {
      H2 = to24(h2, ap2);
      if (h1 <= 12) {
        const sameHalf = to24(h1, ap2), otherHalf = to24(h1, /^p/i.test(ap2) ? 'am' : 'pm');
        H1 = sameHalf * 60 + m1 < H2 * 60 + m2 ? sameHalf : otherHalf;
      }
    } else if (ap1) {
      H1 = to24(h1, ap1);
      if (h2 <= 12) {
        const sameHalf = to24(h2, ap1), otherHalf = to24(h2, /^p/i.test(ap1) ? 'am' : 'pm');
        H2 = sameHalf * 60 + m2 > H1 * 60 + m1 ? sameHalf : otherHalf;
      }
    } else {
      if (part) {
        if (h1 >= 1 && h1 <= 12) H1 = part === 'morning' ? h1 % 12 : (h1 % 12) + 12;
        if (h2 >= 1 && h2 <= 12) H2 = part === 'morning' ? h2 % 12 : (h2 % 12) + 12;
      } else {
        if (h1 >= 1 && h1 <= 7 && !/^0/.test(rh1)) H1 = h1 + 12;
        if (h2 >= 1 && h2 <= 7 && !/^0/.test(rh2)) H2 = h2 + 12;
      }
      if (H2 * 60 + m2 <= H1 * 60 + m1 && h2 >= 1 && h2 <= 12 && H2 + 12 <= 24) H2 += 12;
    }

    const rest = s.slice(0, m.index) + ' ' + s.slice(m.index + m[0].length);
    return { s: rest, range: { h1: H1 % 24, m1, h2: H2 % 24, m2 } };
  }
  return { s, range: null };
}

/** Extracts an optional duration ("for 2 hours", "for half an hour", "for 45 minutes"). */
function extractDuration(s) {
  let ms = 0;
  const take = (rx, fn) => {
    const m = s.match(rx);
    if (!m) return false;
    ms = fn(m);
    s = s.slice(0, m.index) + ' ' + s.slice(m.index + m[0].length);
    return true;
  };
  take(/\bfor\s+(?:half an hour|1\/2 an hour)\b/i, () => 18e5) ||
  take(/\bfor\s+(?:an?|1)\s+hour and a half\b/i, () => 54e5) ||
  take(/\bfor\s+(?:a )?quarter of an hour\b/i, () => 9e5) ||
  take(/\bfor\s+(an?|\d+(?:\.\d+)?)( and a half)?\s*(hours?|hrs?|minutes?|mins?)(?:\s*,?\s*(?:and\s+)?(\d+)\s*(minutes?|mins?))?\b/i, m => {
    const base = (/^an?$/i.test(m[1]) ? 1 : +m[1]) + (m[2] ? 0.5 : 0);
    return Math.round(base * (/^h/i.test(m[3]) ? 36e5 : 6e4) + (m[4] ? +m[4] * 6e4 : 0));
  });
  return { s, durMs: ms };
}

/** Cleans leftover prepositions, articles and punctuation from an event title. */
function cleanTitle(s) {
  let t = String(s || '').replace(/\s+/g, ' ').trim();
  t = t.replace(/^[,;:\-–\s]+|[,;:\-–\s]+$/g, '');
  let was;
  do {
    was = t;
    t = t.replace(/^(?:for|about|called|named|titled|that|to|on|at|in|from|of)\s+/i, '');
    t = t.replace(/\s+(?:on|at|in|to|for|from|by|every|each|of|and|with)$/i, '');
    t = t.replace(/^[,;:\-–\s]+|[,;:\-–\s]+$/g, '');
  } while (t !== was);
  t = t.replace(/^(?:a|an|the)\s+/i, '').trim();
  if (/^(?:it|this|that|event|calendar event|new event|something)$/i.test(t)) return '';
  return cap(t);
}

/** Finds the first matching date for a repeating weekday list. */
function nextRepeatDay(repeatDays, now, hasTime, h, mi) {
  const today = midnight(now);
  for (let i = 0; i < 15; i++) {
    const d = addDays(today, i);
    if (!repeatDays.includes(d.getDay())) continue;
    if (!hasTime) return d;
    if (new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, mi) > now) return d;
  }
  return today;
}

/**
 * Parses a spoken or typed request to ADD an event to the calendar.
 * Returns null when the sentence is not about adding to the calendar.
 */
function ask(text, now = new Date()) {
  if (typeof text !== 'string' || !text.trim()) return null;
  let s = stripPolite(text);
  if (!s) return null;

  const isCalRem = CAL_REM.test(s);
  if (NO_LEAD.test(s) || (NO_OBJ.test(s) && !isCalRem) || NO_LIST.test(s)) return null;

  const hasCal = CAL_PHRASE.test(s) || CAL_WORD.test(s);
  const isSched = /^schedule\b/i.test(s);
  const isBook = /^book(?:\s+in)?\b/i.test(s);
  const isEventAdd = EVENT_ADD.test(s) || (EVEN_ADD.test(s) && HAS_WHEN.test(s));
  if (!((ADD_VERB.test(s) && hasCal) || isSched || isEventAdd || (isBook && (hasCal || /\b(?:appointment|meeting|dentist|doctor|optician|hairdresser|dinner|lunch|restaurant|table)\b/i.test(s))))) {
    return null;
  }

  // Strip the leading add/schedule verb and calendar destination phrase.
  if (LEAD_EVENT.test(s)) {
    s = s.replace(LEAD_EVENT, '');
  } else {
    s = s.replace(/^(?:add|put(?!\s+(?:in|into|on|onto)\s+(?:my |the )?(?:calendar|diary|agenda|schedule)\b)(?:\s+in)?|place|stick|pop|save|enter|log|record|insert|create|make|set up|set|book(?:\s+in)?|schedule)\b\s*/i, '');
  }
  s = s.replace(/\b(?:to|in|into|on|onto)\s+(?:my |the )?(?:calendar|diary|agenda|schedule)\b\s*:?/gi, ' ');
  if (isCalRem) s = s.replace(/^(?:a |an |my |the )?(?:new )?(?:calendar\s+)?reminders?\b(?:\s+for\s+me\b)?(?:\s*(?:for|about|called|named|titled|:)\s*)?/i, '');
  const stop = ENDS.take(s, now); if (stop) s = stop.s; // "for 6 weeks", "until March"
  const several = WHEN.span(digits(s).replace(/\s+/g, ' ').trim(), now); // before times(), which reads "4 to 9" as a clock
  if (several) s = several.s.replace(/\b(?:from )?(\d{1,2}) to (\d{1,2})\b/i, 'from $1 to $2');
  s = WHEN.plain(s, now);
  s = times(digits(s)).replace(/\s+/g, ' ').trim().replace(/^put(?=\s|$)\s*/i, '');

  // Explicit whole-day wording
  let explicitDay = false;
  if (/\b(?:for the )?(?:all|whole|full)[- ]day\b|\bfor the day\b/i.test(s)) {
    explicitDay = true;
    s = s.replace(/\b(?:for the )?(?:all|whole|full)[- ]day\b|\bfor the day\b/gi, ' ');
  }

  // Repeat rule
  const rep = WHEN.rule(s) || extractRepeat(s);
  if (rep.repeat || several) rep.s = rep.s.replace(/\b(?:starting|beginning)(?: (?:from|on))?\s+(?=(?:today|tomorrow|next|this|in)\b)/i, '').replace(/\b(?:starting|beginning)(?: (?:from|on))?\s+/i, 'on ');
  s = rep.s;
  const repeat = rep.repeat, repeatDays = rep.repeatDays;

  // Time range and duration
  const partMatch = s.match(/\b(?:in the |this )?(morning|afternoon|evening)\b|\bat (night)\b/i);
  const part = partMatch ? (partMatch[2] ? 'evening' : partMatch[1].toLowerCase()) : '';
  const rng = extractRange(s, part);
  s = rng.s;
  const range = rng.range;
  const dur = range ? { s, durMs: 0 } : extractDuration(s);
  s = dur.s;

  // Date and single time via core/dates.js
  let w = parseWhen(s, now);
  if (w && !w.hasDay && (repeatDays || rep.nth || several)) w = parseWhen(s, midnight(now)) || w; // "every Monday at 10", said at half past ten, is still the morning
  const bad = !!(w && w.bad);
  let title = cleanTitle(w ? w.rest : s);
  if (several && title && range) title += ` (${p2(range.h1)}:${p2(range.m1)} to ${p2(range.h2)}:${p2(range.m2)})`;
  else if (several && title && w && w.hasTime && !bad) title += ` (${clock(w.at)})`; // whole days have no time of their own
  if (repeat) title = cap(title.replace(/^(?:weekly|daily|monthly) (?=\S)/i, '').replace(/(?<=\S) (?:weekly|daily|monthly)$/i, '').replace(/(?<=\S) event$/i, ''));
  const hasTime = !several && (!!range || (!!w && w.hasTime && !bad));
  const hasDay = !!several?.start || (!!w && w.hasDay && !bad) || !!(repeatDays && repeatDays.length) || !!rep.nth;
  const day = !!several || explicitDay || (!hasTime && WHOLE_DAY_WORD.test(title));

  let need = null;
  if (!title) need = 'title';
  else if (!hasDay || bad) need = 'day';
  else if (!hasTime && !day) need = 'time';

  let start = null, end = null;
  if (hasDay && !bad) {
    const h = range ? range.h1 : (w && w.hasTime ? w.at.getHours() : 0);
    const mi = range ? range.m1 : (w && w.hasTime ? w.at.getMinutes() : 0);
    let base = several?.start || ((w && w.hasDay) ? w.at : rep.nth ? WHEN.first(rep.nth, now, now, hasTime && !day ? [h, mi] : null) : nextRepeatDay(repeatDays, now, hasTime && !day, h, mi));
    if (w && w.hasDay && rep.nth) base = WHEN.first(rep.nth, w.at, now, hasTime && !day ? [h, mi] : null) || base;
    else if (w && w.hasDay && repeatDays && /INTERVAL/.test(repeat)) for (let i = 0; i < 7 && !repeatDays.includes(base.getDay()); i++) base = addDays(base, 1);
    const Y = base.getFullYear(), M = base.getMonth(), D0 = base.getDate();

    if (day) {
      start = new Date(Y, M, D0, 0, 0, 0, 0);
      end = several?.end || new Date(Y, M, D0 + (several?.days || 1), 0, 0, 0, 0);
    } else if (hasTime) {
      if (range) {
        start = new Date(Y, M, D0, range.h1, range.m1, 0, 0);
        end = new Date(Y, M, D0, range.h2, range.m2, 0, 0);
        if (end <= start) end = new Date(Y, M, D0 + 1, range.h2, range.m2, 0, 0);
      } else {
        start = new Date(Y, M, D0, h, mi, 0, 0);
        end = new Date(start.getTime() + (dur.durMs || 36e5));
      }
    } else {
      start = new Date(Y, M, D0, 0, 0, 0, 0);
    }
  }

  let rrule = repeat, over = false;
  if (stop && repeat && start && !need) { // the last real day goes into the rule, so every calendar program stops there
    const R = Object.fromEntries(repeat.split(';').map(x => x.split('='))), e = { start, end, day, no: [], zone: '', w: [start.getFullYear(), start.getMonth(), start.getDate(), start.getHours(), start.getMinutes()], rule: R }, l = eventTimes(e, start, addDays(start, 8000)), on = new Set(l.map(x => +midnight(x))), z = ENDS.last(stop.end, l[0] || start, d => on.has(+d));
    if (z) rrule = `${repeat};UNTIL=${fmtDate(z.day)}${day ? '' : 'T235959'}`; else over = true;
  }
  return { title, start, end, day, repeat: rrule, need, ...(over ? { over } : {}) };
}

/** Picks the right .ics file path by basename from a list of full paths. */
function pick(files, title) {
  if (!Array.isArray(files) || !files.length) return null;
  const s = String(title || '').toLowerCase();
  const byName = name => files.find(f => String(f).replace(/^.*[\\/]/, '').toLowerCase() === name) || null;
  const rules = [
    [/\b(?:gym|workout|work out|training|weights|cardio|fitness|crossfit|pilates|yoga|spin class)\b/, 'gym.ics'],
    [/\b(?:dentist|doctor|gp|optician|hairdresser|barber|appointment|clinic|hospital|hygienist|physio\w*|therapist|check-?up|nurse|vet)\b/, 'appointments.ics'],
    [/\b(?:birthday|bday|anniversary|family|mum|mom|mother|dad|father|parents?|sister|brother|son|daughter|wife|husband|partner|gran|grandma|grandmother|granddad|grandad|grandfather|nana|nan|aunt(?:ie)?|uncle|cousin|nephew|niece|kids|children|in-laws?)\b/, 'family.ics'],
    [/\b(?:dinner|restaurant|supper|bistro|steakhouse|pizzeria|dining|table for)\b/, 'restaurant.ics']
  ];
  for (const [rx, name] of rules) {
    if (rx.test(s)) {
      const hit = byName(name);
      if (hit) return hit;
    }
  }
  return byName('calendar.ics') || files[0];
}

// --- .ics formatting, backup and verification helpers ---

/** Fingerprint count map of events parsed by core/calendar.js read(). */
function counts(list) {
  const m = new Map();
  for (const e of list) {
    const k = `${e.uid || ''}|${e.start ? +e.start : ''}|${e.end ? +e.end : ''}|${e.title || ''}|${e.instead || ''}`;
    m.set(k, (m.get(k) || 0) + 1);
  }
  return m;
}

/** Validates that raw text is a VCALENDAR file and returns it with its line ending. */
function readCalendarFile(file) {
  const raw = fs.readFileSync(file, 'utf8');
  if (!/^\uFEFF?[ \t]*BEGIN:VCALENDAR[ \t]*\r?$/im.test(raw) || !/^[ \t]*END:VCALENDAR[ \t]*\r?$/im.test(raw)) {
    throw new Error('Not a valid calendar file: missing BEGIN:VCALENDAR or END:VCALENDAR');
  }
  return { raw, eol: raw.includes('\r\n') ? '\r\n' : '\n' };
}

/** Writes text to a temp file beside target and renames it into place. */
function atomicWrite(file, content) {
  const tmp = path.join(path.dirname(file), `.${path.basename(file)}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`);
  try {
    fs.writeFileSync(tmp, content, 'utf8');
    fs.renameSync(tmp, file);
  } catch (err) {
    try { if (fs.existsSync(tmp)) fs.unlinkSync(tmp); } catch { /* ignore cleanup error */ }
    throw err;
  }
}

/**
 * Inserts one VEVENT into an .ics file right before the last END:VCALENDAR.
 * Backs up first, writes via temp + rename, verifies via core/calendar.js read(), rolls back on any mismatch.
 */
function write(file, event, { now = new Date(), backupDir } = {}) {
  const { raw, eol } = readCalendarFile(file);
  if (!event || !event.title || !(event.start instanceof Date) || isNaN(event.start)) {
    throw new Error('Event needs a title and a valid start Date');
  }
  const day = !!event.day;
  const start = day
    ? new Date(event.start.getFullYear(), event.start.getMonth(), event.start.getDate(), 0, 0, 0, 0)
    : new Date(event.start.getFullYear(), event.start.getMonth(), event.start.getDate(), event.start.getHours(), event.start.getMinutes(), event.start.getSeconds(), 0);
  let end = event.end instanceof Date && !isNaN(event.end)
    ? (day
      ? new Date(event.end.getFullYear(), event.end.getMonth(), event.end.getDate(), 0, 0, 0, 0)
      : new Date(event.end.getFullYear(), event.end.getMonth(), event.end.getDate(), event.end.getHours(), event.end.getMinutes(), event.end.getSeconds(), 0))
    : (day ? addDays(start, 1) : new Date(+start + 36e5));
  if (day && end <= start) end = addDays(start, 1);
  if (!day && end <= start) throw new Error('Event end must be after start');

  const uid = String(event.uid || `alfred-${fmtUtc(now)}-${crypto.randomBytes(6).toString('hex')}@local`).replace(/[\r\n]+/g, '');
  const before = read(raw);
  if (before.some(e => e.uid === uid)) throw new Error(`UID already exists in calendar: ${uid}`);

  const lines = [
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${fmtUtc(now)}`,
    day ? `DTSTART;VALUE=DATE:${fmtDate(start)}` : `DTSTART:${fmtLocal(start)}`,
    day ? `DTEND;VALUE=DATE:${fmtDate(end)}` : `DTEND:${fmtLocal(end)}`,
    `SUMMARY:${escIcs(event.title)}`
  ];
  if (event.where) lines.push(`LOCATION:${escIcs(event.where)}`);
  if (event.repeat) lines.push(`RRULE:${String(event.repeat).replace(/^RRULE:/i, '').replace(/[\r\n]+/g, '').trim()}`);
  lines.push('END:VEVENT');

  const block = lines.map(l => fold(l, eol)).join(eol);
  const ends = [...raw.matchAll(/^[ \t]*END:VCALENDAR[ \t]*\r?$/gim)];
  const lastEnd = ends[ends.length - 1];
  const idx = lastEnd.index;
  const lead = idx > 0 && raw[idx - 1] !== '\n' ? eol : '';
  const nextRaw = raw.slice(0, idx) + lead + block + eol + raw.slice(idx);

  const backup = makeBackup(file, backupDir, now);
  try {
    atomicWrite(file, nextRaw);
    const after = read(fs.readFileSync(file, 'utf8'));
    const added = after.find(e => e.uid === uid);
    const wantTitle = String(event.title).replace(/\r?\n/g, ' ').trim().slice(0, 120);
    if (!added || added.title !== wantTitle || +added.start !== +start || !!added.day !== day) {
      throw new Error('Verification failed: new event not read back cleanly');
    }
    if (event.repeat && !added.rule) throw new Error('Verification failed: repeat rule missing');
    if (after.length !== before.length + 1) throw new Error('Verification failed: unexpected event count');
    const cBefore = counts(before), cAfter = counts(after);
    for (const [k, n] of cBefore) {
      if ((cAfter.get(k) || 0) < n) throw new Error('Verification failed: an existing event is missing');
    }
    return { uid, backup };
  } catch (err) {
    restoreBackup(file, backup);
    throw err;
  }
}

/** Extracts top-level unfolded UID from an array of raw lines belonging to one VEVENT. */
function veventUid(rawLines) {
  const unfolded = [];
  for (const raw of rawLines) {
    const clean = raw.replace(/\r?\n$/, '');
    if (/^[ \t]/.test(clean) && unfolded.length) unfolded[unfolded.length - 1] += clean.slice(1);
    else unfolded.push(clean);
  }
  let depth = 0;
  for (let i = 1; i < unfolded.length - 1; i++) {
    const l = unfolded[i];
    if (/^BEGIN:/i.test(l)) { depth++; continue; }
    if (/^END:/i.test(l)) { if (depth > 0) depth--; continue; }
    if (depth === 0) {
      const m = l.match(/^UID(?:;[^:]*)?:(.*)$/i);
      if (m) return m[1].trim();
    }
  }
  return null;
}

/**
 * Removes only the VEVENT with the given UID from an .ics file.
 * Same backup, atomic write, read-back verification and rollback guarantees as write().
 */
function undo(file, uid, { now = new Date(), backupDir } = {}) {
  const target = String(uid || '').trim();
  if (!target) throw new Error('UID is required');
  const { raw } = readCalendarFile(file);
  const before = read(raw);

  // Split preserving each line's exact ending so untouched lines stay byte-identical.
  const lines = raw.match(/[^\r\n]*(?:\r\n|\n|\r)?/g).filter(Boolean);
  const keep = [];
  let inEvent = false, depth = 0, buf = [], removedBlocks = 0;

  for (const line of lines) {
    const trimmed = line.replace(/\r?\n$/, '').trim();
    if (!inEvent) {
      if (/^BEGIN:VEVENT$/i.test(trimmed)) {
        inEvent = true;
        depth = 0;
        buf = [line];
      } else {
        keep.push(line);
      }
      continue;
    }
    buf.push(line);
    if (/^BEGIN:/i.test(trimmed)) depth++;
    else if (/^END:VEVENT$/i.test(trimmed) && depth === 0) {
      if (veventUid(buf) === target) removedBlocks++;
      else keep.push(...buf);
      inEvent = false;
      buf = [];
    } else if (/^END:/i.test(trimmed) && depth > 0) {
      depth--;
    }
  }
  if (inEvent) keep.push(...buf);
  if (!removedBlocks) throw new Error(`Event UID not found: ${target}`);

  const backup = makeBackup(file, backupDir, now);
  try {
    atomicWrite(file, keep.join(''));
    const after = read(fs.readFileSync(file, 'utf8'));
    if (after.some(e => e.uid === target)) throw new Error('Verification failed: event still present');
    const keptBefore = before.filter(e => e.uid !== target);
    if (after.length !== keptBefore.length) throw new Error('Verification failed: unexpected event count after undo');
    const cBefore = counts(keptBefore), cAfter = counts(after);
    for (const [k, n] of cBefore) {
      if ((cAfter.get(k) || 0) < n) throw new Error('Verification failed: another event was lost');
    }
    return { uid: target, backup };
  } catch (err) {
    restoreBackup(file, backup);
    throw err;
  }
}

/** Formats an RRULE string into plain English for confirmation prompts. */
function sayRepeat(rrule) {
  if (!rrule) return ''; const u = String(rrule).match(/;UNTIL=(\d{4})(\d\d)(\d\d)[^;]*/i); if (u) return `${sayRepeat(String(rrule).replace(u[0], ''))}, until ${ENDS.day(new Date(+u[1], u[2] - 1, +u[3]))}`;
  const r = Object.fromEntries(String(rrule).replace(/^RRULE:/i, '').split(';').map(x => x.split('=')));
  const n = Math.max(1, +r.INTERVAL || 1);
  if (r.FREQ === 'YEARLY') return n === 1 ? 'every year' : `every ${n} years`;
  if (r.FREQ === 'MONTHLY' && /^-?\d[A-Z]{2}$/.test(r.BYDAY || '')) return `every ${{ '-1': 'last', 1: 'first', 2: 'second', 3: 'third', 4: 'fourth' }[r.BYDAY.slice(0, -2)] || ''} ${FULL[CODE.indexOf(r.BYDAY.slice(-2))]} of the month`;
  if (r.FREQ === 'MONTHLY' && r.BYMONTHDAY === '-1') return 'on the last day of every month';
  if (r.FREQ === 'MONTHLY') return n === 1 ? 'every month' : `every ${n} months`;
  if (r.FREQ === 'DAILY') return n === 1 ? 'every day' : `every ${n} days`;
  if (r.FREQ === 'WEEKLY') {
    if (r.BYDAY) {
      const codes = r.BYDAY.split(',').map(x => x.trim().toUpperCase());
      const key = codes.join(',');
      if (key === 'MO,TU,WE,TH,FR') return 'every weekday';
      if (key === 'SA,SU') return 'every weekend';
      const names = codes.map(c => FULL[CODE.indexOf(c)]).filter(Boolean);
      if (names.length) {
        const joined = names.length < 2 ? names[0] : names.slice(0, -1).join(', ') + ' and ' + names.at(-1);
        return (n === 1 ? 'every ' : `every ${n} weeks on `) + joined;
      }
    }
    return n === 1 ? 'every week' : `every ${n} weeks`;
  }
  return '';
}

/** Human-readable confirmation line: "Dentist, Friday 1 January at 10:00". */
function describe(event, now = new Date()) {
  if (!event) return '';
  const title = event.title || 'Event';
  if (!(event.start instanceof Date) || isNaN(event.start)) return title;
  const datePart = longDate(event.start, now);
  let when = datePart;
  if (event.day) {
    const last = event.end instanceof Date && !isNaN(event.end) ? addDays(midnight(event.end), -1) : null;
    when = last && last > event.start ? `${datePart} until ${longDate(last, now)}, all day` : `${datePart}, all day`;
  } else if (event.need !== 'time') {
    const hasCustomEnd = event.end instanceof Date && !isNaN(event.end) && (+event.end - +event.start !== 36e5) && event.end > event.start;
    when = hasCustomEnd
      ? `${datePart} from ${clock(event.start)} to ${clock(event.end)}`
      : `${datePart} at ${clock(event.start)}`;
  }
  const rep = sayRepeat(event.repeat);
  return `${title}, ${when}${rep ? ', ' + rep : ''}`;
}

module.exports = { ask, pick, write, undo, describe };
