'use strict';
// Reminders in a slower rhythm: "every second Friday", "every 3 weeks", "every other day", "the first Monday of every month", "on the 5th of every month". Code works out every date.
// A repeating reminder keeps its weekdays in "days"; "rule" says which of those days count: { unit, n, from } or { nth: [which, weekday or null], from }.
const { parseWhen, iso, midnight } = require('./dates'), W = require('./calwhen');
const DAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], ALL = [0, 1, 2, 3, 4, 5, 6];
const D = '(?:mon(?:day)?|tue(?:s(?:day)?)?|wed(?:nesday|s)?|thu(?:r(?:s(?:day)?)?)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?)s?', DS = `${D}(?:(?:\\s*,\\s*|\\s+)(?:(?:and|&|or)\\s+)?(?:on\\s+)?${D})*`, num = s => ['su', 'mo', 'tu', 'we', 'th', 'fr', 'sa'].indexOf(s.slice(0, 2).toLowerCase());
const N = { other: 2, second: 2, '2nd': 2, third: 3, '3rd': 3, fourth: 4, '4th': 4, 'couple of': 2 }, NW = '(other|second|2nd|third|3rd|fourth|4th|couple of|\\d{1,2})', cut = (s, m) => (s.slice(0, m.index) + ' ' + s.slice(m.index + m[0].length)).replace(/\s+/g, ' ').trim();
const list = s => [...new Set((s.match(new RegExp(`\\b${D}\\b`, 'gi')) || []).map(num))].sort((a, b) => a - b), rx = s => new RegExp(s, 'i'), EV = '(?:every|each)', TH = '(\\d{1,2})(?:st|nd|rd|th)?';
const ORD = 'first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth thirteenth fourteenth fifteenth sixteenth seventeenth eighteenth nineteenth'.split(' '), OW = `(?:(?:twenty|thirty|20|30)[- ])?(?:${ORD.join('|')})|twentieth|thirtieth`, MON = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const ord = w => { const t = /^(?:tw|20)/i.test(w) && !/^twelfth/i.test(w) ? 20 : /^(?:thirt(?:y|ieth)|30)/i.test(w) ? 30 : 0; return t + ORD.indexOf(w.toLowerCase().split(/[- ]/).pop()) + 1; };
// "the monthly report" is a thing, "monthly" alone is a rhythm
const word = (s, w, put) => s.replace(rx(`(?<!\\b(?:the|a|an|my|our|this|that|your|his|her|their)\\s)\\b(?:${w})\\b|\\b(?:${w})\\b(?= (?:reminder|alarm)s?\\b)`), put);
// what is left over shows that he asked for more than one day, or for a day this file does not know
const MORE = rx(`\\b(?:first|second|third|fourth|last|1st|2nd|3rd|4th) (?:${D}|(?:working|business|work|week) ?day)\\b|\\b(?:on )?the (?:\\d{1,2}(?:st|nd|rd|th)|${OW}),? (?:and|or)\\b`);
/** The rhythm in a sentence -> { s: the rest, rule, days } or null. need: "day", "month" or "date" when that is missing; no: true when it is a rhythm he cannot do. */
function take(s) { const r = find(s); if (!r) return null; if (MORE.test(r.s)) return { ...r, no: true };
  const e = r.s.match(rx(`,?\\s*\\b(?:until|till) (?:the )?(?:end of )?(?:(?:next|this) )?(?:(?:\\d{1,2}(?:st|nd|rd|th)?(?: of)? )?${MON}(?: \\d{1,2}(?:st|nd|rd|th)?)?|${D}|tomorrow|week|month|year|spring|summer|autumn|winter|christmas|easter)\\b|,?\\s*\\bfor (?:the next )?(?:\\d{1,3}|a) (?:weeks?|months?|years?|days|times)\\b`)); return e ? { ...r, s: cut(r.s, e), end: true } : r; }
function find(s) {
  s = word(s.replace(/\b(?:(?:once|1 time) (?:a|every|each) fortnight|(?:every|each) fortnight)\b/i, 'every 2 weeks'), 'fortnightly|bi-?weekly', 'every 2 weeks'); s = word(s.replace(/\bonce (?:a|every|each) month\b/i, 'every month'), 'monthly', 'every month').replace(/\bonce (?=every )/i, '').replace(/\bevery single (?=month|year)/i, 'every ').replace(/\b(?:at|by) the end of (?:every|each) month\b/i, 'on the last day of every month');
  s = word(s.replace(/\bonce a year\b|\beach year\b|\bevery 12 months\b/i, 'every year'), 'yearly|annually', 'every year'); s = word(s.replace(/\b(?:every|each) quarter\b(?! (?:past|to|of)\b)|\bonce a quarter\b/i, 'every 3 months'), 'quarterly', 'every 3 months').replace(/\b(?:twice a year|every half[- ]year|half[- ]yearly)\b/i, 'every 6 months');
  s = s.replace(/\b(every|each) (other|second|2nd|third|3rd) (morning|afternoon|evening|night)\b/i, (_m, a, b, c) => `every ${b} day in the ${/night/i.test(c) ? 'evening' : c}`).replace(/\b(every|each) alternate\b/i, 'every other');
  let m, n; const DM = `(?:${EV} (?:${NW} )?months?)`;
  // spoken numbers: "on the fifth of every month", "every month on the second day"
  s = s.replace(rx(`\\b(the )(${OW})(?: day)?(?= (?:of|in) ${DM}\\b| ${DM}\\b)`), (_m, a, w) => a + ord(w) + 'th').replace(rx(`(\\b${DM},? (?:on )?the )(${OW})(?: day\\b|\\b(?! (?:${D})\\b))`), (...x) => x[1] + ord(x[3]) + 'th');
  // every so many months: the same words as every month, with a number
  if ((m = s.match(rx(`\\b${EV} ${NW} months?\\b`))) && (n = N[m[1].toLowerCase()] || +m[1]) > 1 && n < 13) { const r = find(s.slice(0, m.index) + 'every month' + s.slice(m.index + m[0].length)); return r?.rule && 'nth' in r.rule ? { ...r, rule: { ...r.rule, m: n } } : null; }
  // once a month
  s = s.replace(rx(`\\b${EV} month,? (?:on )?(?:the )?((?:first|second|third|fourth|last|1st|2nd|3rd|4th) (?:day|${D})|\\d{1,2}(?:st|nd|rd|th))\\b`), 'on the $1 of every month').replace(rx(`\\b(?:on )?the ((?:first|second|third|fourth|last|1st|2nd|3rd|4th) (?:day|${D})|\\d{1,2}(?:st|nd|rd|th)) ${EV} month\\b`), 'on the $1 of every month').replace(rx(`\\b(?:on )?(?:the )?(?:first|1st)(?: day)? (?:of|in) ${EV} month\\b`), 'on the 1st of every month');
  if ((m = s.match(rx(`\\b(?:on )?(?:the )?${TH} (?:of|in) ${EV} month\\b`))) && +m[1] > 0 && +m[1] < 32) return { s: cut(s, m), rule: { nth: [+m[1], null] }, days: ALL };
  const c = W.rule(s); if (c?.nth) return { s: c.s, rule: { nth: c.nth }, days: c.nth[1] === null ? ALL : [c.nth[1]] };
  if ((m = s.match(rx(`\\b${EV} year\\b`)))) return { s: cut(s, m), rule: { nth: null, m: 12 }, days: ALL, need: 'date' };
  // every so many weeks or days
  const every = (n, d) => n > 1 && n < 53 ? { s: cut(s, m), rule: { unit: 'week', n }, days: d ? list(d) : null, ...(d ? {} : { need: 'day' }) } : null, many = x => N[x.toLowerCase()] || +x;
  if ((m = s.match(rx(`\\b${EV} ${NW} weekends?\\b`)))) return every(many(m[1]), 'sat sun');
  if ((m = s.match(rx(`\\b(?:on )?(?:a )?(${DS}),? ${EV} ${NW} weeks?\\b`))) && (/^on /i.test(m[0]) || !/^(?:sun|sat|wed)$/i.test(m[1]))) return every(many(m[2]), m[1]);
  if ((m = s.match(rx(`\\b${EV} ${NW} weeks?,? (?:on )?(?:a )?(${DS})\\b`)))) return every(many(m[1]), m[2]);
  if ((m = s.match(rx(`\\b(?:on )?${EV} ${NW} (${DS})\\b`))) && !/^\d+$/.test(m[1])) return every(many(m[1]), m[2]);
  if ((m = s.match(rx(`\\b${EV} ${NW} weeks?\\b`)))) return every(many(m[1]), null);
  if ((m = s.match(rx(`\\b${EV} ${NW} days?\\b`))) && (n = many(m[1])) > 1) return { s: cut(s, m), rule: { unit: 'day', n }, days: ALL };
  if ((m = s.match(rx(`\\b${EV} month\\b`)))) return { s: cut(s, m), rule: { nth: null }, days: ALL, need: 'month' };
  return null;
}
/** "starting next week" -> { s, start }, and "starting on Friday" becomes "on Friday" for the date reader */
function begin(s, now) {
  let m, start = null; const mon = k => new Date(now.getFullYear(), now.getMonth(), now.getDate() - (now.getDay() + 6) % 7 + k * 7);
  if ((m = s.match(/,?\s*\b(?:(?:starting|beginning|start|begin|from)(?: (?:from|on|in))? )?(?:the )?(next week|this week|week after next|next month)\b/i))) { start = /month/i.test(m[1]) ? new Date(now.getFullYear(), now.getMonth() + 1, 1) : /^next/i.test(m[1]) ? mon(1) : /^this/i.test(m[1]) ? midnight(now) : mon(2); s = cut(s, m); }
  s = s.replace(rx(`\\bfrom (?=(?:${MON}|tomorrow|today)\\b)`), 'starting ');
  if (/\b(?:starting|beginning)\b/i.test(s)) s = W.plain(s, now).replace(/,?\s*\b(?:starting|beginning)(?: (?:from|on))?\s+(?=(?:today|tomorrow|next|this|in|on)\b)/i, ' ').replace(/,?\s*\b(?:starting|beginning)(?: (?:from|on))?\s+/i, ' on ');
  return { s, start };
}
/** The answer to "On which day?" */
function fill(p, x, now) {
  let w = parseWhen(x, now); const clock = w => { if (w?.hasTime) Object.assign(p, { h: w.at.getHours(), m: w.at.getMinutes(), hasTime: true }); p.need = null; return true; };
  if (p.need === 'date') { if (!w?.hasDay || w.bad) return false; Object.assign(p, { rule: { ...p.rule, nth: [w.at.getDate(), null] }, start: midnight(w.at) }); return clock(w); }
  if (p.need === 'month') { const t = (w?.hasTime && !w.hasDay ? w.rest : x).trim().replace(/[.!?]+$/, '').replace(/^(?:on )?(?:the )?/i, ''), r = take(`on the ${/^\d{1,2}$/.test(t) ? t + 'th' : t} of every month`); if (!r || r.need || r.no || r.s) return false; Object.assign(p, { rule: { ...p.rule, ...r.rule }, days: r.days }); return clock(w); }
  const b = begin(x, now), d = list(b.s); w = parseWhen(b.s, now); if (b.start) p.start = b.start; if (w?.hasDay && !w.bad && (!d.length || /\d(?! ?(?:[ap]m|:))[a-z ]|\bnext\b/i.test(b.s) && w.at > now)) { p.start = midnight(w.at); p.days = d.length ? d : [w.at.getDay()]; } else if (d.length) p.days = d; else return false; return clock(w);
}
const count = d => Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5), week = d => Math.floor((count(d) + 3) / 7), date = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
/** Is this day one of the rhythm? Weeks begin on Monday. */
function on(r, d) {
  const u = r.rule; if (!r.days.includes(d.getDay()) || r.until && midnight(d) > date(r.until)) return false; if (!u) return true; if (u.from && midnight(d) < date(u.from)) return false;
  if (u.nth) { if (u.m > 1 && u.from) { const f = date(u.from); if (((d.getFullYear() - f.getFullYear()) * 12 + d.getMonth() - f.getMonth()) % u.m) return false; }
    const [n, w] = u.nth, last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(), k = d.getDate(); return w === null ? k === (n < 0 ? last : Math.min(n, last)) : n < 0 ? k > last - 7 : Math.ceil(k / 7) === n; }
  if (!u.from) return true; const f = date(u.from); return (u.unit === 'day' ? count(d) - count(f) : week(d) - week(f)) % u.n === 0;
}
/** Fixes the first day, so the rhythm counts from there. p: { rule, days, h, m, start } */
function place(p, now) {
  const { from, ...rule } = p.rule, a = p.start && p.start > now ? p.start : now, probe = rule.m > 1 && p.start && p.start <= now ? { ...rule, from: iso(p.start) } : rule;
  for (let i = 0; i < 400; i++) { const d = new Date(a.getFullYear(), a.getMonth(), a.getDate() + i, p.h, p.m); if (+d - (p.early || 0) * 6e4 > +now && on({ days: p.days, rule: probe }, d)) return { ...rule, from: iso(d) }; } return { ...rule, from: iso(a) };
}
const join = l => l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' and ' + l.at(-1), th = n => n + (n > 10 && n < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
function tell({ rule: u, days }) {
  if (u.nth) { if (u.m === 12 && u.from) { const f = date(u.from); return `every year on ${u.nth[0]} ${f.toLocaleDateString('en-GB', { month: 'long' })}`; }
    const M = u.m === 2 ? 'every second month' : u.m > 1 ? `every ${u.m} months` : 'every month', [n, w] = u.nth, o = { 1: 'first', 2: 'second', 3: 'third', 4: 'fourth', [-1]: 'last' }[n]; return w === null ? n < 0 ? `on the last day of ${M}` : `on the ${th(n)}${n > 28 ? ', or the last day,' : ''} of ${M}` : `on the ${o} ${DAY[w]} of ${M}`; }
  if (u.unit === 'day') return u.n === 2 ? 'every second day' : `every ${u.n} days`; const l = [...days].sort((a, b) => (a || 7) - (b || 7)).map(i => DAY[i]); return u.n === 2 && l.length === 1 ? `every second ${l[0]}` : `every ${u.n === 2 ? 'second week' : u.n + ' weeks'} on ${join(l)}`;
}
module.exports = { take, begin, fill, on, place, tell };
