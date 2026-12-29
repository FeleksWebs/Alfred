'use strict';
// Moves a repeating reminder to another day: for good ("move the bins reminder to Friday"), or one time only ("just this week", "tomorrow").
const { parseWhen, midnight, addDays, iso } = require('./dates'), REP = require('./repeat'), ENDS = require('./ends');
const FULL = '(mon|tues|wednes|thurs|fri|satur|sun)days?', num = s => ['su', 'mo', 'tu', 'we', 'th', 'fr', 'sa'].indexOf(s.slice(0, 2).toLowerCase()), ONCE = /\b(?:only|just)? ?(?:this (?:once|time|week)|once|one time|for now)\b|\b(?:tomorrow|today|tonight)\b|\b(?:this|next) (?:mon|tues|wednes|thurs|fri|satur|sun)day\b/i;
/** i: the reminder, to: the words after "to", from: a weekday he wants to replace, or null.
 *  -> { repeat } the new rhythm, { once: Date }, { ask: [weekdays], day } or { say } when it cannot be done, null when no day was said */
function shift(i, to, from, now) {
  const r = i.repeat, t = to.toLowerCase(), wd = t.match(new RegExp(`\\b${FULL}\\b`)), many = t.match(new RegExp(FULL, 'g'))?.length || 0, next = new Date(i.at + (r.early || 0) * 6e4); let m;
  if (many > 1 || /\b(?:every|each|daily|weekly|monthly)\b/.test(t)) return null;
  if (r.rule?.nth && (m = t.match(/^(?:on )?(?:the )?(\d{1,2})(?:st|nd|rd|th)?(?: (?:at|by) .*)?$/)) && /\d(?:st|nd|rd|th)|^the /.test(t) && +m[1] > 0 && +m[1] < 32) return r.rule.nth[1] === null || /\d/.test(m[1]) ? { repeat: { days: [0, 1, 2, 3, 4, 5, 6], rule: { ...r.rule, nth: [+m[1], null] } }, place: true } : null;
  const p = parseWhen(to, now), dated = p?.hasDay && !p.bad && (!wd || /\d(?:st|nd|rd|th)?(?: of)? (?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)|\/\d/.test(t));
  if (p?.hasDay && !p.bad && (ONCE.test(t) || dated)) { const at = p.hasTime ? p.at : new Date(p.at.getFullYear(), p.at.getMonth(), p.at.getDate(), r.h, r.m); return { once: at }; }
  if (!wd) return null; const d = num(wd[1]);
  if (r.rule?.nth) { if (r.rule.nth[1] === null) return { say: `It comes ${REP.tell(r)}, {sir}, and not on a day of the week. Say for example: change it to the first Friday of every month.` }; return { repeat: { days: [d], rule: { ...r.rule, nth: [r.rule.nth[0], d] } }, place: true }; }
  if (r.days.length === 7) return { repeat: { days: [d], rule: null } };
  if (r.days.length > 1 && from === null) return { ask: r.days, day: d };
  if (from !== null && !r.days.includes(from)) return { say: `It does not come on ${REP.DAY[from]}, {sir}. It comes ${REP.tell(r)}.` };
  const days = [...new Set([...r.days.filter(x => x !== (from ?? r.days[0])), d])].sort((a, b) => a - b), rule = r.rule ? { ...r.rule, from: iso(addDays(midnight(next), (d + 6) % 7 - (next.getDay() + 6) % 7)) } : null; // the same week, so "every second week" keeps its rhythm
  const u = r.until && r.days.length === 1 ? ENDS.of(r.until) : null; // the last week stays the last week
  return { repeat: { days, rule, ...(u ? { until: iso(addDays(u, (d + 6) % 7 - (u.getDay() + 6) % 7)) } : {}) } };
}

// ---------- reading a whole sentence about a reminder that is there already ----------
const NOW = "(?:mon|tues|wednes|thurs|fri|satur|sun)day", flat = s => String(s).toLowerCase().replace(/\u2019/g, "'").replace(/[.!?]+$/, '').replace(/\s+/g, ' ').trim();
const plain = w => w.replace(/'s$/, '').replace(/(?:ing|es|s)$/, ''), SMALL = new Set('the a an my to of in on at out for and up it off'.split(' '));
/** t: what he said, list: his reminders. -> { i, end } stop it later, { i, when: true } he must say when, { i, to, from } another day, or null */
function read(t, list, now) {
  let s = flat(t); if (/^(?:what|when|which|who|how|why|where|is|are|does|do|did|should|shall|must|has|have (?:i|you|we|they))\b/.test(s)) return null; const quiet = s.match(/^(?:please )?(?:don't|do not) remind me (?:to |about )?(.+?) (?:any ?more )?(?:after|from) (.+)$/);
  s = s.replace(/^(?:please )?(?:don't|do not) (?:change|touch|move) (?:the )?(?:weekly |whole |normal )?(?:schedule|rest|others?|row)[^,]*, (?:but )?/, ''); if (!quiet && /\b(?:don't|do not|never) \w+/.test(s)) return null;
  const said = s.split(/[^a-z0-9']+/).map(plain), hits = list.filter(i => i.repeat && (l => l.length && l.every(w => said.includes(w)) || /\breminders?\b/.test(s) && l.some(w => said.includes(w)))(i.text.replace(/ at \d\d:\d\d$/, '').toLowerCase().split(/[^a-z0-9']+/).filter(w => w && !SMALL.has(w)).map(plain))); if (hits.length !== 1) return null;
  const [i] = hits, named = /\breminders?\b/.test(s), r = i.repeat;
  // when does it stop?
  const END = /\b(?:stop|stops|end|ends|finish|finishes|turn off|switch off|cut off|cancel|delete|remove|end date)\b/.test(s) || !!quiet || /^(?:only )?keep\b|^let\b.*\b(?:run|go|continue)\b/.test(s);
  if (END) {
    const m = s.match(/\b(?:after|for|in) (?:the next )?(?:another )?(\d{1,3}|a|an|one|two|three|four|five|six|seven|eight|nine|ten|twelve) (?:more )?(times|days?|weeks?|months?|years?)\b/), n = m && (/^an?$/.test(m[1]) ? 1 : +require('./words').digits(m[1])); if (m) return { i, end: /^times/.test(m[2]) ? { times: n } : { n, unit: m[2].replace(/s$/, '') } };
    const x = s.replace(/\bonce (\w+) (?:starts|begins|comes)\b/, 'until $1').replace(/\bend date (?:of|on|to|for|is)?\b/, 'until').replace(/\b(?:any ?more )?(?:at|by|on|in|after|from|before)(?: the)? (?=end of|beginning of|start of|middle of|\d|january|february|march|april|may\b|june|july|august|september|october|november|december|mon|tues|wed|thu|fri|sat|sun|next (?:week|month|year)|christmas|easter|spring|summer|autumn|winter|new year)/g, 'until ').replace(/\buntil until\b/g, 'until'), z = x.includes('until') && ENDS.take(x.slice(x.indexOf('until')), now, true); if (z) return { i, end: z.end };
    if (/\b(?:after|once|until|till|as soon as|at the end|when)\b/.test(s)) return { i, when: true }; if (!/\b(?:move|change|switch|shift|push)\b/.test(s)) return null;
  }
  // another day?
  if (!/\b(?:move|change|switch|shift|push|bump|slide|reschedule|update|make|do|put|swap)\b/.test(s) && !/\binstead\b|\bfrom now on\b/.test(s) || /^remind me\b/.test(s) && !/\binstead\b|\bfrom now on\b/.test(s) || !named && !/\binstead\b|\bfrom now on\b|^(?:please |can you |could you )?(?:move|change|switch|shift|push|bump|slide|reschedule|swap)\b|\bmove\b/.test(s)) return null;
  const from = s.match(new RegExp(`\\b(?:from|instead of|not) (?:on )?(${NOW})s?\\b`)), rest = s.replace(new RegExp(`\\b(?:from|instead of|not) (?:on )?${NOW}s?\\b`, 'g'), ' ').replace(new RegExp(`,? (?:but|and|then) (?:keep|back|leave|after)\\b.*$`), ' ').replace(new RegExp(`\\b(?:this |next |my |the |weekly )*(${NOW})(?:'s)?(?= (?:\\w+ )*?reminder)`, 'g'), (m, d) => r.days.includes(num(d)) ? ' ' : m);
  const day = rest.match(new RegExp(`\\b(?:(this|next|every|each) )?(${NOW})s?\\b`)), named2 = rest.match(/\b(tomorrow|today|tonight|new year's day|christmas day|(?:the )?\d{1,2}(?:st|nd|rd|th)?(?: of)? (?:january|february|march|april|may|june|july|august|september|october|november|december)|(?:january|february|march|april|may|june|july|august|september|october|november|december) \d{1,2}(?:st|nd|rd|th)?)\b/), time = rest.match(/\bat (?:half |quarter )?(?:past |to )?[\d:]+(?: ?[ap]m)?\b/)?.[0] || '';
  if (!day && !named2 || (rest.match(new RegExp(NOW, 'g')) || []).length > 1) return null;
  const once = !!named2 || day?.[1] === 'this' || /\b(?:just|only) (?:for )?(?:this|once|one)\b|\bthis (?:once|(?:one|1) time|time|week)\b|\b(?:one|1) time\b|\bthis week's\b|\bupcoming\b|\bnext (?:\w+ ){1,6}reminder\b|\bonce\b/.test(s) || new RegExp(`\\bthis ${NOW}'s\\b`).test(s);
  const to = named2 ? named2[1].replace("new year's day", '1 january').replace('christmas day', '25 december') : `${once ? 'this ' : ''}${day[2]}`; return { i, to: `${to} ${time}`.trim(), weekly: !once && /^(?:every|each)$/.test(day?.[1] || '') ? num(day[2]) : null, from: from && r.days.length > 1 && r.days.includes(num(from[1])) ? num(from[1]) : null };
}
module.exports = { shift, read, num, FULL };
