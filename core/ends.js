'use strict';
// When does something that repeats stop? "for 6 weeks", "until March", "6 times". Code works out the last day, and Alfred says it back.
const { parseWhen, midnight, addDays, iso } = require('./dates'), { digits } = require('./words');
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'], MON = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)', DAY = '(?:mon|tues|wednes|thurs|fri|satur|sun)day';
const AGAIN = /\b(?:every|each|daily|weekly|monthly|yearly|annually|quarterly|fortnightly|bi-?weekly|once a (?:day|week|month|year)|weekdays|weekends|(?:mon|tues|wednes|thurs|fri|satur|sun)days)\b/i, UNTIL = "(?:only |but only |but |and )?(?:until|till|'?til|up to|up until|through(?: to)?|ending|(?:and )?(?:ends?|stop(?:s|ping)?|finish(?:es|ing)?)(?: it)?(?: (?:on|in|at|by|after))?)";
const cut = (s, m) => (s.slice(0, m.index) + ' ' + s.slice(m.index + m[0].length)).replace(/\s+/g, ' ').replace(/ ([,.])/g, '$1').trim().replace(/[,;]$/, ''), rx = s => new RegExp(s, 'i');
const easter = y => { const a = y % 19, b = Math.floor(y / 100), c = y % 100, h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30, l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - c % 4) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114; return new Date(y, Math.floor(n / 31) - 1, n % 31 + 1); };
/** The last day that still counts. "until March" stops at the end of February, "until the end of March" and "until 5 March" include it. */
function lastDay(x, now) {
  const s = digits(x).toLowerCase().replace(/^(?:on |the )+/, '').trim(), T = midnight(now), Y = T.getFullYear(), coming = f => f(Y) >= T ? f(Y) : f(Y + 1); let m;
  if ((m = s.match(/^end of (?:the |this )?(week|month|year)$|^this (week|month|year)$/))) { const u = m[1] || m[2]; return u === 'week' ? addDays(T, (7 - T.getDay()) % 7) : u === 'month' ? new Date(Y, T.getMonth() + 1, 0) : new Date(Y, 11, 31); }
  if ((m = s.match(/^(end of )?next (week|month|year)$/))) { const k = m[1] ? 1 : 0; return m[2] === 'week' ? addDays(T, (7 - T.getDay()) % 7 + 7 * k) : m[2] === 'month' ? new Date(Y, T.getMonth() + 1 + k, 0) : new Date(Y + k, 11, 31); }
  if ((m = s.match(rx(`^(end of |start of |beginning of |middle of |mid-?)?(?:next |this )?(${MON})(?: (20\\d\\d))?$`)))) { const k = MONTHS.indexOf(m[2].slice(0, 3)), f = y => /^end/.test(m[1] || '') ? new Date(y, k + 1, 0) : /^mid/.test(m[1] || '') ? new Date(y, k, 15) : new Date(y, k, 0); return m[3] ? f(+m[3]) : coming(f); }
  if ((m = s.match(/^(christmas(?: day| eve)?|new year(?:'s)?(?: day| eve)?|easter|spring|summer|autumn|fall|winter)$/))) { const w = m[1]; return coming(y => /^christmas eve/.test(w) ? new Date(y, 11, 24) : /^chr/.test(w) ? new Date(y, 11, 25) : /^new/.test(w) ? new Date(y, 11, 31) : w === 'easter' ? easter(y) : w === 'spring' ? new Date(y, 2, 0) : w === 'summer' ? new Date(y, 5, 0) : w === 'winter' ? new Date(y, 11, 0) : new Date(y, 8, 0)); }
  if ((m = s.match(/^(\d{1,2})(?:st|nd|rd|th)$/))) { const d = +m[1]; for (let i = 0; i < 12; i++) { const x = new Date(Y, T.getMonth() + i, d); if (x.getDate() === d && x >= T) return x; } return null; }
  const w = parseWhen(s, now); return w && w.hasDay && !w.hasTime && !w.bad && !w.rest ? midnight(w.at) : null;
}
/** -> { s: the sentence without it, end: { n, unit } | { times } | { date } } or null. Only for something that repeats. */
function take(input, now = new Date(), sure = false) {
  let s = digits(String(input).replace(/\u2019/g, "'")).replace(/[.!?]+$/, ''), m; if (!sure && !AGAIN.test(s) && !/\b(?:for|on) the next \d+ \w+days\b/i.test(s)) return null;
  if ((m = s.match(rx(`\\b(?:for|on) (?:the next )?(\\d{1,3}) (${DAY})s\\b`)))) return { s: cut(s, m) + ` every ${m[2]}`, end: { times: +m[1] } };
  s = s.replace(/,?\s*\b(?:and|that|which|then|but)?\s*(?:(?:stops?|ends?|finish(?:es)?)(?: it)?) after (?=(?:\d{1,3}|an?) (?:times|days?|weeks?|months?|years?)\b)/i, ' for ');
  if ((m = s.match(/,?\s*\b(?:(?:only |but only )?for (?:the next )?(\d{1,3}) times(?: in total| only)?|(?:only )?(\d{1,3}) times (?:in total|altogether|only|and then stop)|(?:and )?stop after (\d{1,3}) times)\b/i))) { const n = +(m[1] || m[2] || m[3]); return n ? { s: cut(s, m), end: { times: n } } : null; }
  if ((m = s.match(/,?\s*\b(?:only |but only |but )?(?:for|over|during) (?:the )?(?:next )?(?:(\d{1,3}|a|an|1|a couple of|half a) )?(days?|weeks?|fortnights?|months?|years?)\b(?! (?:old|ago|before))/i)) && (m[1] || /\bnext\b/i.test(m[0]))) { const u = m[2].toLowerCase().replace(/s$/, ''), n = !m[1] || /^an?$/i.test(m[1]) ? 1 : /couple/i.test(m[1]) ? 2 : /half/i.test(m[1]) ? .5 : +m[1]; if (n === .5 && u !== 'year') return null; const end = n === .5 ? { n: 6, unit: 'month' } : u === 'fortnight' ? { n: 2 * n, unit: 'week' } : { n, unit: u }; return end.n ? { s: cut(s, m), end } : null; }
  if (sure && (m = s.match(/\b(?:after|in) (\d{1,3}|a|an) (day|week|month|year)s?\b/i))) return { s: cut(s, m), end: { n: /^a/i.test(m[1]) ? 1 : +m[1], unit: m[2].toLowerCase() } };
  const X = `(?:the )?(?:end of |start of |beginning of |middle of |mid-?)?(?:the )?(?:(?:next|this) (?:week|month|year)|(?:the )?(?:week|month|year)|(?:on )?(?:the )?\\d{1,2}(?:st|nd|rd|th)?(?: of)? ${MON}(?:,? 20\\d\\d)?|(?:next |this )?${MON}(?: (?:the )?\\d{1,2}(?:st|nd|rd|th)?(?!\\w|:))?(?:,? 20\\d\\d)?|the \\d{1,2}(?:st|nd|rd|th)|\\d{1,2}\\/\\d{1,2}(?:\\/\\d{2,4})?|(?:next |this |on )?${DAY}|tomorrow|christmas(?: day| eve)?|new year(?:'s)?(?: day| eve)?|easter|spring|summer|autumn|fall|winter)`;
  if ((m = s.match(rx(`,?\\s*\\b${UNTIL} (${X})\\b`)))) { const d = lastDay(m[1], now); if (d) return { s: cut(s, m), end: { date: d } }; }
  return null;
}
/** The day after which nothing comes any more, counted from the first time */
function limit(end, first) {
  if (end.date) return midnight(end.date); const d = midnight(first), n = end.n; if (end.unit === 'day' || end.unit === 'week') return addDays(d, n * (end.unit === 'week' ? 7 : 1) - 1);
  const k = end.unit === 'year' ? 12 * n : n, x = new Date(d.getFullYear(), d.getMonth() + k, 1), top = new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate(); return addDays(new Date(x.getFullYear(), x.getMonth(), Math.min(d.getDate(), top)), -1);
}
/** The last real day of the row and how often it comes. on(day) says whether a day belongs to it. null: nothing is left before the end. */
function last(end, first, on) {
  let n = 0, l = null; const stop = end.times ? null : limit(end, first);
  for (let d = midnight(first), i = 0; i < 8000; d = addDays(d, 1), i++) { if (stop && d > stop) break; if (!on(d)) continue; l = d; if (++n === end.times) break; } return l ? { day: l, n } : null;
}
const day = d => d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', ''), of = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
module.exports = { take, last, lastDay, day, of, iso };
