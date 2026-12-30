'use strict';
// Harder days for the calendar: "every second Tuesday", "every first Monday of the month", "from Friday to Sunday", "for three days". Code works out every date; the calendar still asks before saving.
const { parseWhen, addDays, midnight } = require('./dates');
const D = '(?:mon(?:day)?|tue(?:s(?:day)?)?|wed(?:nesday|s)?|thu(?:r(?:s(?:day)?)?)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?)', CODE = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'], num = s => ['su', 'mo', 'tu', 'we', 'th', 'fr', 'sa'].indexOf(s.slice(0, 2).toLowerCase());
const NTH = { first: 1, '1st': 1, second: 2, '2nd': 2, other: 2, third: 3, '3rd': 3, fourth: 4, '4th': 4, last: -1, two: 2, three: 3, four: 4, five: 5, six: 6 }, N = '(first|second|third|fourth|last|other|1st|2nd|3rd|4th)', OF = '(?:of|in) (?:the|every|each|a) month';
const MON = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const ORD = 'first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth thirteenth fourteenth fifteenth sixteenth seventeenth eighteenth nineteenth'.split(' ');
const cut = (s, m, put = ' ') => (s.slice(0, m.index) + put + s.slice(m.index + m[0].length)).replace(/\s+/g, ' ').trim();
/** "every second Tuesday" -> { s: the rest, repeat, repeatDays } or, once a month, { s, repeat, nth: [2, 2] } */
function rule(s) {
  let m;
  const monthly = (n, d, x) => n === 'other' ? null : { s: cut(s, x), repeat: `FREQ=MONTHLY;BYDAY=${NTH[n]}${CODE[num(d)]}`, repeatDays: null, nth: [NTH[n], num(d)] };
  if ((m = s.match(new RegExp(`\\b(?:on )?(?:every |each |the )*${N} (${D})s? ${OF}\\b`, 'i'))) || (m = s.match(new RegExp(`\\b(?:on )?the ${N} (${D}) (?:every|each) month\\b`, 'i'))) || (m = s.match(new RegExp(`\\b(?:on )?(?:every|each) (first|1st|last) (${D})\\b`, 'i')))) return monthly(m[1].toLowerCase(), m[2], m);
  if ((m = s.match(new RegExp(`\\b(?:on )?(?:every|each) (second|2nd|other|third|3rd|fourth|4th) (${D})s?\\b`, 'i')))) return { s: cut(s, m), repeat: `FREQ=WEEKLY;INTERVAL=${NTH[m[1].toLowerCase()]};BYDAY=${CODE[num(m[2])]}`, repeatDays: [num(m[2])] };
  if ((m = s.match(new RegExp(`\\b(?:on )?(?:the )?last day (?:of|in) (?:the|every|each) month\\b`, 'i')))) return { s: cut(s, m), repeat: 'FREQ=MONTHLY;BYMONTHDAY=-1', repeatDays: null, nth: [-1, null] };
  if ((m = s.match(new RegExp(`\\b(?:on )?(?:the )?(\\d{1,2})(?:st|nd|rd|th)? (?:of|in) (?:every|each) month\\b`, 'i'))) && +m[1] > 0 && +m[1] < 29) return { s: cut(s, m), repeat: 'FREQ=MONTHLY', repeatDays: null, nth: [+m[1], null] };
  if ((m = s.match(new RegExp(`\\b(?:on )?(${D})s? (?:every|each) (\\d{1,2}|two|three|four|five|six) weeks\\b`, 'i'))) || (m = s.match(new RegExp(`\\b(?:every|each) (\\d{1,2}|third|3rd|fourth|4th|two|three|four|five|six) weeks? on (?:a )?(${D})s?\\b`, 'i')))) { const a = num(m[1]) >= 0 && /[a-z]/i.test(m[1]) && !NTH[m[1].toLowerCase()], w = (a ? m[2] : m[1]).toLowerCase(), k = NTH[w] || +w, dw = num(a ? m[1] : m[2]); if (k > 1 && k < 53) return { s: cut(s, m), repeat: `FREQ=WEEKLY;INTERVAL=${k};BYDAY=${CODE[dw]}`, repeatDays: [dw] }; }
  if ((m = s.match(new RegExp(`\\b(?:on )?(${D})s? (?:(?:every|each) (?:other|second|2nd|2) weeks?|fortnightly|every fortnight)\\b`, 'i'))) || (m = s.match(new RegExp(`\\b(?:(?:every|each) (?:other|second|2nd|2) weeks?|fortnightly|every fortnight) on (?:a )?(${D})s?\\b`, 'i')))) return { s: cut(s, m), repeat: `FREQ=WEEKLY;INTERVAL=2;BYDAY=${CODE[num(m[1])]}`, repeatDays: [num(m[1])] };
  if ((m = s.match(/\b(?:every|each) (other|second|2nd|third|3rd|fourth|4th|two|three|four|five|six) (day|week|month|year)s?\b/i))) return { s: cut(s, m), repeat: `FREQ=${{ day: 'DAILY', week: 'WEEKLY', month: 'MONTHLY', year: 'YEARLY' }[m[2].toLowerCase()]};INTERVAL=${NTH[m[1].toLowerCase()]}`, repeatDays: m[2].toLowerCase() === 'day' ? [0, 1, 2, 3, 4, 5, 6] : null };
  return null;
}
/** The first day of a monthly rule on or after "from"; at: [hour, minute] when a time is known, so one that is over does not count */
function first([n, d], from, now, at) {
  for (let k = 0; k < 14; k++) { const y = from.getFullYear(), mo = from.getMonth() + k, last = new Date(y, mo + 1, 0).getDate(), one = d === null ? 0 : (d - new Date(y, mo, 1).getDay() + 7) % 7 + 1, day = d === null ? n > 0 ? n : last : n > 0 ? one + (n - 1) * 7 : one + Math.floor((last - one) / 7) * 7, x = new Date(y, mo, day); if (x < midnight(from) || at && new Date(y, mo, day, ...at) <= now) continue; return x; } return null;
}
const day = (t, now) => { const w = parseWhen(t, now); return w && w.hasDay && !w.bad && !w.hasTime && !w.rest ? midnight(w.at) : null; };
/** Several days in a row -> { s: the rest, start, end } with the end one day after the last one, or { s, days } when the start stands elsewhere in the sentence */
function span(s, now) {
  if (/\b(?:every|each|daily|weekly|monthly|yearly)\b/i.test(s)) return null; let m;
  s = s.replace(/\b((?:twenty|thirty|20|30) ?[- ] ?)?(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth|thirteenth|fourteenth|fifteenth|sixteenth|seventeenth|eighteenth|nineteenth)(?= (?:to|until|till|through) |,? of (?:next|this|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec))|\b(twentieth|thirtieth)(?= (?:to|until|till|through) | of )/gi, (_m, t, o, x) => String(x ? (/^tw/i.test(x) ? 20 : 30) : (t ? /^(?:tw|2)/i.test(t) ? 20 : 30 : 0) + ORD.indexOf(o.toLowerCase()) + 1));
  s = s.replace(new RegExp(`\\b(${MON}) (first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth)\\b`, 'gi'), (_m, a, o) => `${a} ${ORD.indexOf(o.toLowerCase()) + 1}`);
  s = s.replace(/\bof (next|this) month\b/i, (_m, w) => 'of ' + new Date(now.getFullYear(), now.getMonth() + (/next/i.test(w) ? 1 : 0), 1).toLocaleDateString('en-GB', { month: 'long' }));
  const DAY = `(?:(?:the )?\\d{1,2}(?:st|nd|rd|th)?(?: of)? ${MON}|${MON} (?:the )?\\d{1,2}(?:st|nd|rd|th)?|(?:(?:this|next|on) )?${D}|today|tomorrow)`, TO = '(?:to|until|till|til|through|\\u2013|-)', NO = '(?! ?(?:[:.]\\d|\\d|am\\b|pm\\b))';
  const get = (a, b, x) => {
    let from = day(a, now), to; if (!from) return null; to = day(b, /^(?:today|tomorrow)$/i.test(b) ? now : from); if (!to) return null; const nx = s.match(/\b(?:of )?next week\b/i); if (nx && new RegExp(`^${D}$`, 'i').test(a) && new RegExp(`^${D}$`, 'i').test(b)) { const mon = addDays(midnight(now), 7 - (now.getDay() + 6) % 7); from = addDays(mon, (num(a) + 6) % 7); to = addDays(mon, (num(b) + 6) % 7); if (to < from) to = addDays(to, 7); s = s.replace(nx[0], ' '); x = { index: s.indexOf(x[0]), 0: x[0] }; if (x.index < 0) return null; } if (+to === +from && new RegExp(`^(?:(?:this|next|on) )?${D}$`, 'i').test(b)) to = addDays(to, 7);
    const past = new Date(from.getFullYear() - 1, from.getMonth(), from.getDate()), end0 = day(b, past); if (new RegExp(MON, 'i').test(a) && +from > +now + 200 * 864e5 && end0 && end0 >= midnight(now) && end0 - past < 60 * 864e5) { from = past; to = end0; } // he is in the middle of it already
    const n = Math.round((to - from) / 864e5); return n > 0 && n < 100 ? { s: cut(s, x), start: from, end: addDays(to, 1) } : null;
  };
  if ((m = s.match(new RegExp(`\\b(?:from )?(?:on )?(${DAY}) ?${TO} ?(${DAY})\\b(?![:.]\\d| \\d{1,2}(?:st|nd|rd|th)?(?: of)? ${MON})`, 'i'))) || (m = s.match(new RegExp(`\\bbetween (${DAY}) (?:and) (${DAY})\\b${NO}`, 'i')))) { const r = get(m[1].replace(/^on /i, ''), m[2], m); if (r) return r; }
  if ((m = s.match(new RegExp(`\\b(?:from )?(?:the )?(\\d{1,2})(?:st|nd|rd|th)?(?: of)? (${MON}) ?${TO} ?(?:the )?(\\d{1,2})(?:st|nd|rd|th)?\\b${NO}(?!(?: of)? ${MON})`, 'i')))) { const r = get(`${m[1]} ${m[2]}`, `${m[3]} ${m[2]}`, m); if (r) return r; }
  if ((m = s.match(new RegExp(`\\b(?:from |between )?(${MON}) (?:the )?(\\d{1,2})(?:st|nd|rd|th)? ?${TO} ?(?:the )?(\\d{1,2})(?:st|nd|rd|th)?\\b${NO}(?! ${MON})`, 'i')))) { const r = get(`${m[2]} ${m[1]}`, `${m[3]} ${m[1]}`, m); if (r) return r; }
  if ((m = s.match(new RegExp(`\\b(?:from |between )?(?:the )?(\\d{1,2})(?:st|nd|rd|th)? ?(?:${TO}) ?(?:the )?(\\d{1,2})(?:st|nd|rd|th)?(?: of)? (${MON})\\b${NO}`, 'i'))) || (m = s.match(new RegExp(`\\bbetween (?:the )?(\\d{1,2})(?:st|nd|rd|th)? and (?:the )?(\\d{1,2})(?:st|nd|rd|th)?(?: of)? (${MON})\\b${NO}`, 'i')))) { const r = get(`${m[1]} ${m[3]}`, `${m[2]} ${m[3]}`, m); if (r) return r; }
  if ((m = s.match(/\bfor the next (\d{1,2}) days\b/i)) && +m[1] > 1) return { s: cut(s, m), start: midnight(now), end: addDays(midnight(now), +m[1]) };
  const mon = addDays(midnight(now), 7 - (now.getDay() + 6) % 7), clocked = /\d[:.]\d\d|\bat (?:\d|noon|mid)|\d ?(?:am|pm)\b|\b(?:morning|afternoon|evening|night)\b/i.test(s);
  if ((m = s.match(/\b(?:for )?(?:all|the whole)(?: of)? next week\b/i))) return { s: cut(s, m), start: mon, end: addDays(mon, 7) };
  if (!clocked && (m = s.match(/\b(?:for |on |at )?(this|next|the) weekend\b/i))) { const sun = now.getDay() === 0, sat = addDays(mon, sun ? -1 : -2); return /next/i.test(m[1]) ? { s: cut(s, m), start: addDays(mon, 5), end: addDays(mon, 7) } : { s: cut(s, m), start: sun ? midnight(now) : sat, end: mon }; }
  s = s.replace(/\bfor a fortnight\b/i, 'for 2 weeks');
  if ((m = s.match(/\bfor (?:(a|1|\d{1,2}) )?(whole )?(days?|nights?|weeks?)\b/i)) && (m[1] || m[2])) { const n = !m[1] || /^a$/i.test(m[1]) ? 1 : +m[1], days = /^w/i.test(m[3]) ? n * 7 : /^n/i.test(m[3]) ? n + 1 : n; if (n > 0 && days > 1 && days < 100) return { s: cut(s, m), days }; }
  return null;
}
/** "every other Tuesday", for the places that can only repeat every week */
const other = t => /\b(?:every|each) (?:other|second|2nd|third|3rd|fourth|4th|first|1st|last|\d{1,2}|two|three|four|five|six) (?:mon|tue|wed|thu|fri|sat|sun|weeks?|months?|days?|years?)|\bfortnight(?:ly)?\b|\bthe (?:first|second|third|fourth|last) (?:mon|tues|wednes|thurs|fri|satur|sun)day (?:of|in) (?:the|every|each) month\b/i.test(t);
/** "this weekend at 10" is the Saturday, and "starting in March" is the first of March: words the date reader does not know */
function plain(s, now) {
  s = s.replace(new RegExp(`\\b(?:starting|beginning)(?: (?:from|in|on))* (${MON})\\b(?! \\d)`, 'i'), 'on 1 $1');
  return s.replace(/\b(?:on |at |for )?(this|next) weekend\b/i, (_m, w) => { const k = now.getDay(), d = k === 0 && /this/i.test(w) ? midnight(now) : addDays(midnight(now), 6 - k + (k === 0 ? 0 : /next/i.test(w) ? 7 : 0)); return `on ${d.getDate()} ${d.toLocaleDateString('en-GB', { month: 'long' })}`; });
}
module.exports = { plain, rule, first, span, other };
