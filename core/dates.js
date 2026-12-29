'use strict';
// Dates and times by ordinary code. The AI never works these out.
const { digits } = require('./words');
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const DAYRX = DAYS.map(d => `${d}|${d.slice(0, 3)}`).join('|') + '|tues|weds|thur|thurs';
const MONRX = MONTHS.map(m => `${m}|${m.slice(0, 3)}`).join('|') + '|sept';
const UNIT = { second: 1e3, sec: 1e3, minute: 6e4, min: 6e4, hour: 36e5, hr: 36e5 };
const midnight = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, d.getHours(), d.getMinutes(), d.getSeconds());
const same = (a, b) => midnight(a).getTime() === midnight(b).getTime();
const real = (y, m, d) => { const x = new Date(y, m, d); return x.getMonth() === m && x.getDate() === d ? x : null; };

/**
 * Finds a date or time in a sentence.
 * Returns null when there is none, or { at, hasTime, hasDay, assumed, past, bad, rest }.
 * assumed: "at 5" was read as 17:00, so Alfred must say the time back.
 */
function parseWhen(input, now = new Date()) {
  let s = ' ' + digits(input.replace(/[\u2019]/g, "'")) + ' ', day = null, hasDay = false, time = null, assumed = false, bad = false, part = '', sameDay = false;
  const take = (rx, f) => { const m = s.match(rx); if (!m) return false; if (f(m) === false) return false; s = s.slice(0, m.index) + ' ' + s.slice(m.index + m[0].length); return true; };

  // "five in the afternoon", "Friday 5 this evening", "half past six at night": the word at is missing. "take 2 in the morning" is no time, so only after a day, a comma or the start
  s = s.replace(new RegExp(`(^\\s*|,\\s*|\\b(?:today|tomorrow|${DAYRX}|${MONRX}|\\d(?:st|nd|rd|th)|me|calendar|for|around|about)\\s+)(\\d{1,2})(:\\d\\d)?(?: o'?clock)? (in the (?:early |late )?(?:morning|afternoon|evening)|this (?:morning|afternoon|evening)|at night)\\b`, 'gi'), (m, a, h, mi, p) => +h < 1 || +h > 12 ? m : `${/\b(?:for|around|about)\s+$/i.test(a) ? a.replace(/\w+\s+$/, '') : a}at ${h}${mi || ''} ${p.replace(/ (?:early|late)/, '')}`).replace(/\bat 12(?::00)?(?: o'?clock)? at night\b/i, 'at midnight');

  // in 5 minutes, in an hour and a half, in half an hour, in 2 hours 15 minutes, next hour
  let ms = 0;
  const FAR = 100 * 365 * 864e5; // "in 999999999 hours" must not become a moment that does not exist
  if (take(/\bin (?:half an hour|1\/2 an hour)\b/i, () => { ms = 18e5; }) ||
      take(/\b(?:in (?:the )?)?next half (?:an )?hour\b/i, () => { ms = 18e5; }) ||
      take(/\bin (?:an|1) hour and a half\b/i, () => { ms = 54e5; }) ||
      take(/\bin (?:a )?quarter of an hour\b/i, () => { ms = 9e5; }) ||
      take(/\b(?:in (?:the )?)?next hour\b/i, () => { ms = 36e5; }) ||
      take(/\b(?:in (?:the )?)?next (\d+(?:\.\d+)?) (seconds?|secs?|minutes?|mins?|hours?|hrs?)\b/i, m => {
        const u = x => UNIT[x.toLowerCase().replace(/s$/, '')];
        ms = +m[1] * u(m[2]);
      }) ||
      take(/\bin (?:about )?(an?|\d+(?:\.\d+)?)( and a half)? (seconds?|secs?|minutes?|mins?|hours?|hrs?)(?:,? (?:and )?(\d+) (minutes?|mins?|seconds?|secs?))?\b/i, m => {
        const u = x => UNIT[x.toLowerCase().replace(/s$/, '')];
        ms = ((/^an?$/i.test(m[1]) ? 1 : +m[1]) + (m[2] ? .5 : 0)) * u(m[3]) + (m[4] ? +m[4] * u(m[5]) : 0);
      })) {
    return { at: new Date(now.getTime() + Math.min(FAR, Math.round(ms))), hasTime: true, hasDay: true, assumed: false, past: false, bad: false, exact: true, rest: tidy(s) };
  }
  // days
  const today = midnight(now);
  take(/\bin (a|\d+) (days?|weeks?|months?)\b/i, m => {
    const n = m[1].toLowerCase() === 'a' ? 1 : +m[1];
    if (/^d/i.test(m[2])) day = addDays(today, n);
    else if (/^w/i.test(m[2])) day = addDays(today, n * 7);
    else { const last = new Date(today.getFullYear(), today.getMonth() + n + 1, 0).getDate(); day = new Date(today.getFullYear(), today.getMonth() + n, Math.min(today.getDate(), last)); }
    hasDay = true;
  }) ||
  take(/\b(?:the )?day after tomorrow\b/i, () => { day = addDays(today, 2); hasDay = true; }) ||
  take(/\btomorrow\b/i, () => { day = addDays(today, 1); hasDay = true; }) ||
  take(/\b(?:today|this (?=morning|afternoon|evening))/i, () => { day = today; hasDay = true; }) ||
  take(/\btonight\b/i, () => { day = today; hasDay = true; part = 'evening'; }) ||
  // 15/1, 15/01/2027: always day first
  take(/\b(?:on )?(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?\b/, m => { setDate(+m[1], +m[2] - 1, m[3]); }) ||
  take(new RegExp(`\\b(?:on )?(?:the )?(\\d{1,2})(?:st|nd|rd|th)?(?: of)? (${MONRX})\\b(?:,? (\\d{4}))?`, 'i'), m => { setDate(+m[1], mon(m[2]), m[3]); }) ||
  take(new RegExp(`\\b(?:on )?(${MONRX}) (?:the )?(\\d{1,2})(?:st|nd|rd|th)?\\b(?!:)(?:,? (\\d{4}))?`, 'i'), m => { setDate(+m[2], mon(m[1]), m[3]); }) ||
  take(new RegExp(`\\b(?:on |this |next )?(${DAYRX})\\b`, 'i'), m => {
    // "sun", "mon", "sat" and "wed" are also ordinary words, so the short forms need "on", "this" or "next"
    if (m[1].length === 3 && !/^(on|this|next) /i.test(m[0].trim())) return false;
    const d = DAYS.findIndex(x => x.startsWith(m[1].toLowerCase().slice(0, 3)));
    let n = (d - now.getDay() + 7) % 7; if (n === 0) { n = 7; sameDay = !/^next /i.test(m[0].trim()); }
    day = addDays(today, n); hasDay = true;
  });
  function mon(x) { return MONTHS.findIndex(q => q.startsWith(x.toLowerCase().slice(0, 3))); }
  function setDate(d, m, y) {
    hasDay = true;
    let Y = y ? (String(y).length === 2 ? 2000 + +y : +y) : now.getFullYear();
    let x = m >= 0 && m < 12 ? real(Y, m, d) : null;
    if (!y && (!x || x < today)) { const later = m >= 0 && m < 12 ? [1, 2, 3, 4].map(k => real(Y + k, m, d)).find(Boolean) : null; if (later && (x || (m === 1 && d === 29))) x = later; }
    if (!x) { bad = true; x = today; }
    day = x;
  }
  take(/\b(?:in the |this )?(morning|afternoon|evening)\b/i, m => { part = m[1].toLowerCase(); });
  take(/\bat night\b/i, () => { part = 'evening'; });

  // times
  const put = (h, mi, ap) => {
    if (mi > 59 || h > 24 || (ap && (h < 1 || h > 12))) { bad = true; time = [0, 0]; return; }
    if (ap) h = h % 12 + (/^p/i.test(ap) ? 12 : 0);
    else if (h >= 1 && h <= 12 && part) h = part === 'morning' ? h % 12 : h % 12 + 12;
    else if (h >= 1 && h <= 12) { assumed = true; if (h <= 7) h += 12; }
    time = [h % 24, mi];
  };
  take(/\b(?:at |by )?(?:noon|midday)\b/i, () => { time = [12, 0]; }) ||
  take(/\b(?:at |by )?midnight\b/i, () => { time = [24, 0]; }) ||
  // British "half six" is 6:30
  take(/\b(?:(?:at|by|around|about) half (\d{1,2})|half (\d{1,2})(?= (?:tonight|tomorrow|today|this|in the|on )|\s*(?:am|pm)\b|\s*$))(?:\s*(am|pm|a\.m\.|p\.m\.))?(?![\w:])/i, m => { const h = +(m[1] || m[2]); if (h < 1 || h > 12 || !(m[1] || m[3] || part || day)) return false; put(h, 30, m[3]); }) ||
  take(/\b(?:at |by )?(half|quarter|\d{1,2})( minutes?)? (past|to) (\d{1,2})(?:\s*(am|pm|a\.m\.|p\.m\.))?(?![\w:])(?=(\s+\w+(?: the)?)?)/i, m => {
    const q = /half/i.test(m[1]) ? 30 : /quarter/i.test(m[1]) ? 15 : +m[1]; let h = +m[4];
    if (q > 59 || h < 1 || h > 24) return false;
    // "5 to 10 miles" and "9 to 5" are ranges, "at 5 to 10" and "ten to four tomorrow" are times
    if (/to/i.test(m[3]) && /\d/.test(m[1]) && !m[2] && !(q % 5 === 0 && (!m[6] || /^\s+(?:tomorrow|today|tonight|in the|on|every|each|for|about|to|and|this|so|please)\b/i.test(m[6])))) return false;
    if (/to/i.test(m[3])) { if (/half/i.test(m[1])) return false; h = h === 1 ? 12 : h - 1; put(h, 60 - q, m[5]); } else put(h, q, m[5]);
  }) ||
  take(/\b(?:at |by )?(\d{1,2})[:.](\d{2})\s*(am|pm|a\.m\.|p\.m\.)?(?![\w.]*\d)(?!\w)/i, m => {
    const h = +m[1], p = m[3];
    if (p || part) put(h, +m[2], p); else if (h > 24 || +m[2] > 59) { bad = true; time = [0, 0]; }
    else if (/^\d:/.test(`${m[1]}:`) && h >= 1 && h <= 7) put(h, +m[2]); // "5:30" is probably the afternoon; "05:30" is not
    else time = [h, +m[2]];
  }) ||
  take(/\b(?:at |by )?(\d{1,2})\s*(am|pm|a\.m\.|p\.m\.)(?!\w)/i, m => { put(+m[1], 0, m[2]); }) ||
  take(/\b(?:at |by )?(\d{1,2}) o'?clock\b/i, m => { put(+m[1], 0); }) ||
  take(/\b(?:at|by) (\d{1,2})\b(?!\s*(?:[%£$€/]|\d|pounds?|pence|people|percent))/i, m => { put(+m[1], 0); });

  if (!day && !time && !part) return null;
  const hasTime = !!time;
  if (!time) time = part === 'morning' ? [9, 0] : part === 'afternoon' ? [14, 0] : part === 'evening' ? [19, 0] : [9, 0];
  const make = (d, t) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), t[0], t[1]);
  let at = make(day || today, time);
  if (sameDay && hasTime && make(today, time) > now) at = make(today, time); // "Wednesday at 10", said on Wednesday at 9
  if (at <= now && !bad) {
    // "at 9" said at 14:00 means 21:00 today, not this morning
    if (assumed && time[0] < 12 && (!day || same(day, now)) && make(today, [time[0] + 12, time[1]]) > now) at = make(today, [time[0] + 12, time[1]]);
    else if (!day) at = make(addDays(today, 1), time);
  }
  return { at, hasTime, hasDay, assumed, past: at <= now && !(hasDay && !hasTime && same(at, now)), bad, exact: false, said: time, rest: tidy(s) };
}
const tidy = s => s.replace(/\s+/g, ' ').replace(/\s+([,.!?])/g, '$1').trim().replace(/^[,;]\s*|\s*[,;]$/g, '');
const p2 = n => String(n).padStart(2, '0');
const clock = d => `${p2(d.getHours())}:${p2(d.getMinutes())}`;
const cap = s => s[0].toUpperCase() + s.slice(1);
const longDate = (d, now = new Date()) => `${cap(DAYS[d.getDay()])} ${d.getDate()} ${cap(MONTHS[d.getMonth()])}${d.getFullYear() !== now.getFullYear() ? ' ' + d.getFullYear() : ''}`;
const dayName = (d, now = new Date()) => same(d, now) ? 'today' : same(d, addDays(now, 1)) ? 'tomorrow' : 'on ' + longDate(d, now);
/** "today at 17:00", "tomorrow at 09:00", "on Friday 15 January at 10:00" */
const say = (d, now = new Date()) => `${dayName(d, now)} at ${clock(d)}`;
const iso = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
module.exports = { parseWhen, say, dayName, longDate, clock, iso, addDays, midnight, same };
