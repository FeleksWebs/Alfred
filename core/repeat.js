'use strict';
// Reminders that come back every week, and "40 minutes before". Works out days, time, head start and subject from one sentence.
const { parseWhen } = require('./dates'), { digits, times } = require('./words');
const DAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const D = '(?:mon(?:day)?|tue(?:s(?:day)?)?|wed(?:nesday|s)?|thu(?:r(?:s(?:day)?)?)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?)', num = s => ['su', 'mo', 'tu', 'we', 'th', 'fr', 'sa'].indexOf(s.slice(0, 2).toLowerCase());
const LIST = new RegExp(`\\b(?:(?:on|for)\\s+)?(every|each)?\\s*((?:${D}s?)(?:\\s*(?:,|and|&|\\+|or)+\\s*(?:(?:every|each|on)\\s+)?${D}s?)*)\\b(\\s+(?:every|each) week|\\s+weekly)?`, 'i');
const ALL = [[/\b(?:on |for )?(?:every (?:single )?day|each day|daily|every (morning|afternoon|evening|night))\b/i, [0, 1, 2, 3, 4, 5, 6]], [/\b(?:on |for )?(?:every |each |on )?(?:weekdays?|working days?|work days?)\b/i, [1, 2, 3, 4, 5]], [/\b(?:on |for )?(?:every weekend|each weekend|weekends)\b/i, [0, 6]]];
const EARLY = /[,.;]?\s*(?:(?:and|but|then|please)\s+)*(?:(?:remind|tell|warn|nudge) me\s+)?(?:about\s+)?(\d{1,3}|an?|half an)\s*(minutes?|mins?|hours?|hrs?)\s+(?:before(?:hand)?|earlier|early|in advance|ahead)\b(?:\s+(?:it|that|this|then)(?:\s+(?:happens|starts|begins|is))?)?/i;
/** null when it is not about repeating or a head start. Otherwise { days, sure, h, m, hasTime, early, what, at } */
function parse(input, now = new Date()) {
  let t = times(digits(String(input).replace(/[\u2019]/g, "'")).replace(/[.!?]+$/, '')), days = null, sure = false, early = 0, m;
  t = t.replace(/[,.;]?\s*\b(?:so that|so) i (?:can|could|have|do not|don't|will|am)\b.*$/i, ''); // the reason is not a part of the job
  // "choir at 18:15, but remind me at 17:00": two times, and the second is when he should speak
  if (!EARLY.test(t) && (m = t.match(/[,.;]?\s*(?:(?:but|and|so)\s+)?(?:i (?:want|need|would like) you to\s+|please\s+|you should\s+)?(?:remind|tell|warn|nudge|notify) me(?: about it| of it)? (?:at|around|by) ((?:half |quarter )?(?:past |to )?[\w:]+(?: (?:past|to) \w+)?(?: ?[ap]m)?(?: in the (?:morning|afternoon|evening))?)(?: instead)?/i))) { const left = t.replace(m[0], ' '), a = parseWhen('at ' + m[1], now), b = parseWhen(left.replace(/\bfor (?=\d{1,2}(?:[:.]\d\d|\s*(?:am|pm)\b))/gi, 'at '), now); if (a?.hasTime && b?.hasTime) { const d = (b.at.getHours() - a.at.getHours()) * 60 + b.at.getMinutes() - a.at.getMinutes(); if (d > 0) { early = d; t = left; } } }
  if ((m = t.match(EARLY))) { const n = /half/i.test(m[1]) ? .5 : /^an?$/i.test(m[1]) ? 1 : +m[1]; early = Math.round(n * (/^h/i.test(m[2]) ? 60 : 1)); if (early > 8640) return null; t = t.replace(EARLY, ' '); }
  t = t.replace(/^\s*i (?:need|want|would like) (?:you )?to\b/i, ' ');
  // "set a choir reminder" and "add choir to my calendar" name the subject first
  t = t.replace(/^\s*(?:i (?:need|want|would like) )?(?:set up|set|create|make|give me|add|put(?: in)?) (?:a |an |my |the )?(?:repeating |weekly |daily )?(?!(?:timers?|alarms?|reminders?|events?|even|appointments?|a|an|my|the|up|me|in|repeating|weekly|daily)\b)([a-z][^,.]{1,30}?) (?:reminder|alarm|timer)s?\b/i, 'for $1 ').replace(/^\s*(?:add|put) (.{2,40}?) (?:to|in|on|into) (?:my |the )?(?:calendar|schedule|diary|agenda)\b/i, 'for $1 ');
  t = t.replace(/^\s*(?:i (?:need|want|would like) )?(?:(?:set up|set|start|create|make|give|add|put)(?: me)? )?(?:a |an |my )?(?:repeating |weekly |daily )?(?:timer|alarm|reminder|event|even|appointment)s?\b(?: for me)?/i, ' ').replace(/^\s*(?:i (?:need|want|would like) (?:you )?to )?(?:be reminded|remind me|(?:do not|don't) let me forget)\b/i, ' ');
  let part = ''; for (const [r, d] of ALL) if ((m = t.match(r))) { days = d; sure = true; part = m[1] || ''; t = t.replace(r, part ? ` in the ${part === 'night' ? 'evening' : part} ` : ' '); break; }
  if (!days && (m = t.match(LIST))) { const found = [...m[2].matchAll(new RegExp(`\\b(${D})(s?)\\b`, 'gi'))], many = found.some(x => /day$/i.test(x[1]) && x[2]); sure = !!(m[1] || m[3] || many || /\b(?:every|each) (?:week|mon|tue|wed|thu|fri|sat|sun)|\bweekly\b/i.test(input)); if (found.length > 1 || sure) { days = [...new Set(found.map(x => num(x[1])))].sort((a, b) => a - b); t = t.replace(LIST, ' '); } }
  if (!days && !early) return null; t = t.replace(/\b(?:every|each) week\b|\bweekly\b/gi, ' ').replace(/\bfor (?=\d{1,2}(?:[:.]\d\d|\s*(?:am|pm)\b))/gi, 'at ');
  const w = parseWhen(t, days ? new Date(now.getFullYear(), now.getMonth(), now.getDate()) : now), what = (w ? w.rest : t).replace(/[,;]?\s*\b(?:please|and|so)?\s*(?:please )?remind me\b/gi, ' ').replace(/[,;]?\s*\b(?:but|and)?\s*i (?:want|need|would like) you to\b/gi, ' ').replace(/^\s*(?:i|we) (?:go|have|am going|do|play|have got)(?: to)? /i, ' ').replace(/\s+/g, ' ').trim().replace(/^(?:(?:for|to|about|that|of|and|at|on|before|i have|i've got|there is|,)\s+)+/i, '').replace(/^(?:my|the)\s+(?=\S)/i, '').replace(/(?:\s+(?:for|at|on|by|and|to|it|about|is)|\s*,)+$/i, '').trim().replace(/^(.+?)[.,;] (?:my |the )?\1$/i, '$1');
  return { days, sure, h: w ? w.at.getHours() : 0, m: w ? w.at.getMinutes() : 0, hasTime: !!w?.hasTime, exact: !!w?.exact, bad: !!w?.bad, early, what, at: w?.at || null };
}
/** The next moment to speak: the event minus the head start, after "from". The clock change is kept right by building local dates. */
function next(r, from = Date.now()) { const s = new Date(from); for (let i = 0; i < 16; i++) { const d = new Date(s.getFullYear(), s.getMonth(), s.getDate() + i, r.h, r.m); if (!r.days.includes(d.getDay()) || r.skip?.includes(+d)) continue; const a = +d - r.early * 6e4; if (a > from) return a; } return null; }
const join = l => l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' and ' + l.at(-1);
const often = d => d.length === 7 ? 'every day' : d.join() === '1,2,3,4,5' ? 'every weekday' : d.join() === '0,6' ? 'every Saturday and Sunday' : 'every ' + join([...d].sort((a, b) => (a || 7) - (b || 7)).map(i => DAY[i]));
const two = n => String(n).padStart(2, '0'), hm = r => `${two(r.h)}:${two(r.m)}`;
const before = n => n % 60 === 0 && n ? `${n / 60 === 1 ? 'an hour' : n / 60 + ' hours'} before` : `${n} minute${n === 1 ? '' : 's'} before`;
module.exports = { parse, next, often, hm, before, DAY, join };
