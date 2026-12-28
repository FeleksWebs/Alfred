'use strict';
// He suggested a time for a reminder. Then "yes" sets exactly that time, worked out by code.
const { parseWhen } = require('./dates'), { digits } = require('./words');
const ASKS = /\b(?:remind|reminder|reminded|alarm|timer)\b/i, WHEN = /\b(?:ideal|best|good|right|perfect|better) (?:time|timer|moment|reminder)\b|\b(?:when|what time|how (?:long|early|much earlier)) (?:should|would|shall|do you think|is)\b/i;
// Every time of day in a text, in minutes. "1.30 hours" and "2.50 miles" are no times of day.
const found = t => [...digits(t).matchAll(/\b([01]?\d|2[0-3])[:.]([0-5]\d)(?!\d)(?!\s*(?:hours?|hrs?|h|minutes?|mins?|miles?|km|percent|%)(?:\W|$))\s*(?:([ap])\.?m\b\.?)?|\b(1[0-2]|[1-9])\s*([ap])\.?m\b/gi)].map(m => { let h = +(m[1] ?? m[4]); const mi = +(m[2] || 0), p = (m[3] || m[5] || '').toLowerCase(); if (p === 'p' && h < 12) h += 12; if (p === 'a' && h === 12) h = 0; return { c: h * 60 + mi, i: m.index, sure: !!p || /^0/.test(m[1] || '') || h > 12 }; });
const clocks = t => found(t).map(x => x.c);
/** What the reminder is about, in the user's own words */
function about(q) {
  const own = q.match(/\bremind(?:ed)? (?:me )?(?:to|about) (?!be\b)(.+?)(?=\s+(?:today|tomorrow|tonight|this|before|after|at|on|by|if|when|every)\b|[,.?!]|$)/i); if (own) return own[1].replace(/^(?:my|the) /i, '').slice(0, 80);
  const f = q.match(/\b(?:for|to|at|before) (?:the |my )(?!house|home|best|time|day)([a-z]+)\b/i); if (f) return `get ready for the ${f[1].toLowerCase()}`; return /\b(?:leave|leaving|set off|go out|get to|be at|travel|drive|walk|bus|train)\b/i.test(q) ? 'get ready to leave' : null;
}
function offer(q, text, now = new Date()) {
  const plain = { text, offer: null }; if (!ASKS.test(q) || !WHEN.test(q)) return { text: text.replace(/\s*Shall I set (?:it|that)\?$/i, ''), offer: null };
  const mine = clocks(q), late = c => mine.length && mine.every(z => z >= 720) && c < 720 && c + 720 <= Math.max(...mine) ? c + 720 : c, l = found(text).filter(x => !mine.includes(x.c)).map(x => ({ ...x, c: x.sure ? x.c : late(x.c) })); // "4:45" beside 17:35 is the afternoon
  // he only says how long before, or nothing at all: plain code works out the time and says it
  if (!l.length && mine.length) { const b = digits(text).match(/\b(?:(\d{1,3})[ -](min|hour|hr)(?:ute)?s?|(half an hour)|(an hour))\b(?: \w+){0,3}? (?:before|earlier|early|beforehand|ahead)\b/i), c = Math.max(0, Math.min(...mine) - (!b || b[3] ? 30 : b[4] ? 60 : +b[1] * (/^h/i.test(b[2]) ? 60 : 1))); text = text.trim().replace(/\s*[^.!?]*\?$/, '') + ` That would be ${String(c / 60 | 0).padStart(2, '0')}:${String(c % 60).padStart(2, '0')}.`; l.push({ c, i: text.length, sure: true }); }
  if (!l.length || l[0].c < 0) return plain;
  // several new times: the one he proposes, not one he only mentions
  const hint = digits(text).search(/\b(?:suggest|recommend|propose|advise|best|ideal|remind(?:er)?|set|alarm)\b/i), first = mine.length ? l.filter(y => y.c < Math.min(...mine)) : l, x = l.length === 1 ? l[0] : (hint >= 0 && first.find(y => y.i > hint)) || first[0]; if (!x) return plain;
  const c = x.c;
  const what = about(q), asks = /\?\s*$/.test(text); if (!what || (asks && !/\b(?:set|remind|reminder|alarm|suit|suits|work for you|sound|would you like|shall I)\b[^.?!]*\?\s*$/i.test(text))) return plain;
  const w = parseWhen(q, now), d = w?.hasDay && !w.past ? w.at : now; let at = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, c); if (at <= now) at = new Date(at.getFullYear(), at.getMonth(), at.getDate() + 1, 0, c);
  return { text: asks ? text : text.trim() + ' Shall I set it?', offer: { at, about: what } };
}
module.exports = { offer, found };
