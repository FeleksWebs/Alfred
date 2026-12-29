'use strict';
// Small things Alfred decides himself, so he does not ask again and again: how long an event takes, a free hour, a short name, and when he speaks up before it. He says what he chose, and still asks before he saves.
const { parseWhen, clock, longDate, dayName } = require('./dates'), { digits, times } = require('./words'), { yesNo } = require('./answers');
// words in the name -> [minutes, usual hours, minutes he speaks up before it]
const KINDS = [
  [/\b(?:flight|airport)\b/i, 180, [10, 12], 180], [/\b(?:train|bus|ferry|coach)\b/i, 120, [10, 12], 60], [/\b(?:wedding|festival|concert|party|birthday party)\b/i, 240, [18, 19, 15], 60],
  [/\b(?:cinema|film|movie|theatre|play|show|match|game night)\b/i, 150, [19, 18, 20], 60], [/\bbreakfast\b/i, 60, [9, 8, 10], 30], [/\bbrunch\b/i, 90, [11, 12], 30], [/\blunch\b/i, 60, [12, 13], 30], [/\b(?:dinner|supper|restaurant|meal)\b/i, 120, [19, 18, 20], 60], [/\b(?:coffee|tea)\b/i, 60, [11, 15, 14, 10], 30],
  [/\b(?:dentist|doctor|gp|optician|hygienist|physio\w*|vet|nurse|clinic|hospital|check-?up|blood test|jab|vaccine)\b/i, 30, [10, 11, 14, 15, 9], 60], [/\b(?:haircut|hairdresser|barber|nails|massage)\b/i, 45, [11, 14, 15, 16, 10], 60],
  [/\b(?:gym|workout|training|class|choir|practice|rehearsal|lesson|yoga|pilates|swim\w*|football|tennis|run)\b/i, 90, [18, 19, 17, 10], 45], [/\b(?:meeting|interview|appointment)\b/i, 60, [10, 11, 14, 15, 16], 30], [/\b(?:phone|call|ring|zoom|video call)\b/i, 30, [11, 14, 15, 16, 10], 10],
  [/\b(?:deliver\w*|parcel|plumber|electrician|engineer|boiler)\b/i, 120, [10, 9, 13], 15], [/\b(?:shopping|supermarket|groceries|shop)\b/i, 60, [10, 11, 14, 17], 15], [/\b(?:clean\w*|laundry|garden\w*|cook\w*|tidy)\b/i, 60, [10, 11, 14, 16], 10], [/\b(?:study|homework|revision|learn\w*|read)\b/i, 60, [17, 18, 10, 11], 10]
];
const ANY = [60, [11, 14, 15, 10, 16, 17, 12, 13, 18, 9, 19, 20, 21], 30], kindOf = t => { const k = KINDS.find(x => x[0].test(t)); return k ? k.slice(1) : ANY; };
const mins = n => n % 60 === 0 ? n === 60 ? 'an hour' : `${n / 60} hours` : n === 90 ? 'an hour and a half' : n > 60 ? `${Math.floor(n / 60)} hour${n >= 120 ? 's' : ''} and ${n % 60} minutes` : `${n} minutes`;
/** "to go to see the dentist about my tooth because it hurts" -> "Dentist": short, in his own words */
function shortName(t) {
  let s = String(t || '').replace(/\s+/g, ' ').trim().replace(/[,;.]?\s+(?:because|since|so that|so i|otherwise|as i|which|before i forget|i think|if possible)\b.*$/i, '').replace(/^(?:that |also |then |maybe |just )+/i, ''), w;
  do { w = s; s = s.replace(/^(?:i|we) (?:really |also |still |just )*(?:have|need|want|should|must|am going|are going|will|would like|'ve got)(?: got)?(?: to)? /i, '').replace(/^(?:going |go |to go |to )(?:to )?(?=\S)/i, '').replace(/^(?:see|visit|have|attend|do|get|be at) (?:a |an |the |my )(?=\S)/i, '').replace(/^(?:a|an|the|my) (?=\S)/i, ''); } while (w !== s);
  const l = s.split(' '); if (l.length > 7) { const cut = l.slice(0, 7).join(' ').replace(/ (?:and|or|with|for|to|at|the|a|my|about|of|in|on)$/i, ''); s = cut; } return s ? s[0].toUpperCase() + s.slice(1) : '';
}
/** A job keeps its words, only the talk around it goes: "that I really need to call the plumber because it leaks" -> "call the plumber" */
const jobName = t => { const s = String(t || '').trim().replace(/[,;.]?\s+(?:because|since|so that|otherwise|before i forget|if possible|when i (?:have|get) (?:time|a minute))\b.*$/i, '').replace(/^(?:that )?(?:i|we) (?:really |also |still |just )*(?:have|need|want|should|must|'ve got)(?: got)?(?: to)? (?=\S)/i, '').trim(); return s.length > 2 ? s : t; };
/** "Decide it yourself", "Ask me first" -> true, false or null */
const mode = t => { const q = String(t).toLowerCase().replace(/\u2019/g, "'").replace(/[^a-z' ]+/g, ' ').replace(/\s+/g, ' ').trim(); if (/^(?:please )?(?:(?:stop|don't|do not|quit) (?:deciding|choosing|picking|decide|choose|pick)(?: (?:for me|by yourself|yourself|things|small things|times|the time|on your own|everything))*|(?:always )?ask me (?:first|before you (?:decide|choose|pick)(?: anything)?|about (?:the )?(?:times?|details|everything|small things))|i (?:want to|will|'ll|would like to) (?:decide|choose)(?: (?:myself|it myself|the time myself|everything|everything myself))?)$/.test(q)) return false; if (/^(?:please )?(?:(?:you (?:can|may|should) )?(?:decide|choose|pick) (?:(?:small|little|the small|the little|simple|such) (?:things|stuff|details)|things|it|details)?(?: ?(?:yourself|by yourself|on your own|for me|for yourself))+|(?:you (?:can|may|should) )?be more independent|(?:don't|do not|stop) (?:ask|asking) me (?:about )?(?:small things|little things|every ?thing|every small thing|every time|so (?:much|many questions|often))|you (?:can|may) decide(?: (?:small|little) things)?)$/.test(q)) return true; return null; };
/** A free start that day. busy: the events of that day { start, end, day } */
const PART = { morning: [6, 12], afternoon: [12, 18], evening: [17, 23], night: [18, 23.5], tonight: [17, 23.5] }, partOf = t => PART[(String(t).toLowerCase().match(/\b(morning|afternoon|evening|night|tonight)\b/) || [])[1]] || null;
function freeAt(day, title, len, busy, now, not = [], part = null) {
  const [, hours] = kindOf(title), all = part ? Array.from({ length: 36 }, (_, i) => 6 + i / 2).filter(h => h >= part[0] && h < part[1]) : [], l = [...new Set([...hours, ...ANY[1], ...(part ? [...all.filter(h => h % 1 === 0), ...all] : [])])].filter(h => !part || h >= part[0] && h < part[1]), at = h => new Date(day.getFullYear(), day.getMonth(), day.getDate(), Math.floor(h), (h % 1) * 60);
  return l.map(at).find(s => +s > +now + 18e5 && !not.includes(+s) && !busy.some(b => !b.day && +b.start < +s + len * 6e4 && +b.end > +s)) || null;
}
/** Fills in what is missing. e: from calwrite.ask(). -> { e, did: [what he chose], early } or null when he has to ask (no day) */
function fill(e, text, between, now) {
  if (e.need === 'day' || !e.start && e.need !== 'title') return null; const did = [], x = { ...e }; if (!x.start) return null;
  // "a two hour study block": the length is in the name
  let said = 0; { const m = String(x.title || '').match(/^(\d{1,3}|one|two|three|four|half an|half a|an) (hour|minute|min)s? (?=\S)/i); if (m) { const n = /^half/i.test(m[1]) ? .5 : { one: 1, two: 2, three: 3, four: 4, an: 1 }[m[1].toLowerCase()] || +m[1]; said = Math.round(n * (/^h/i.test(m[2]) ? 60 : 1)); x.title = x.title.slice(m[0].length).replace(/^./, c => c.toUpperCase()); } }
  if (!said) { const m = digits(text).match(/\bfor (?:about |around )?(\d{1,3}(?:\.\d)?|an?|half an?)(?: (and a half))? (hour|hr|min|minute)s?\b/i); if (m) said = Math.round(((/^half/i.test(m[1]) ? .5 : +m[1] || 1) + (m[2] ? .5 : 0)) * (/^h/i.test(m[3]) ? 60 : 1)); }
  // dinner at eight is in the evening
  if (x.start.getHours() > 4 && x.start.getHours() < 12 && !x.day && /\b(?:dinner|supper|pub|party|cinema|film|movie|concert|theatre|gig|drinks)\b/i.test(x.title || '') && !/\b(?:am|a\.m|morning)\b|\d ?am\b/i.test(text)) { x.start = new Date(+x.start + 432e5); if (x.end) x.end = new Date(+x.end + 432e5); }
  if (!x.title) { x.title = 'Appointment'; did.push('name'); } else { const s = shortName(x.title); if (s && s.length + 3 < x.title.length) { x.title = s; did.push('name'); } }
  const timed = /\d ?[:.] ?\d\d|\b\d{1,2} ?(?:am|pm)\b|\bat (?:\d|noon|half|quarter|mid)|\bnoon\b|\bo'?clock\b/i.test(times(digits(text))) || !!(e.start.getHours() || e.start.getMinutes()), asked = /\bfor (?:about )?(?:an?|half|\d+|one|two|three|four|five|ten|fifteen|twenty|thirty|forty|sixty|ninety)\b[^,.]{0,14}\b(?:hours?|hrs?|minutes?|mins?)\b|\b(?:from|between)\b.*\b(?:to|until|till|and)\b|\d ?(?:-|\u2013|to|until|till) ?\d/i.test(text);
  if (x.day) return { e: { ...x, need: null }, did, early: 0 };
  const [len, , early] = kindOf(x.title), long = said || (asked && x.end ? Math.round((x.end - x.start) / 6e4) : len); if (!asked && !said) did.push('length');
  if (e.need === 'time' || !timed) { const d0 = new Date(x.start.getFullYear(), x.start.getMonth(), x.start.getDate()), s = freeAt(d0, x.title, long, between(d0, new Date(d0.getFullYear(), d0.getMonth(), d0.getDate() + 1)), now, [], partOf(text)); if (!s) return null; x.start = s; did.push('time'); }
  x.end = new Date(+x.start + long * 6e4); x.need = null; did.push('early'); return { e: x, did, early };
}
/** What he says about it: "I chose the time and the length, and I shall remind you an hour before." */
function told(did, early, e) {
  const l = [did.includes('name') && 'the name', did.includes('time') && 'the time', did.includes('length') && 'the length'].filter(Boolean), a = l.length ? `I chose ${l.length < 2 ? l[0] : l.slice(0, -1).join(', ') + ' and ' + l.at(-1)}` : '', b = early && !e.day ? `I shall remind you ${mins(early)} before` : '';
  return a && b ? `${a}, and ${b}. ` : a || b ? `${a || b}. ` : '';
}
/** Changes while he waits for the yes: "at 3", "make it two hours", "another time", "call it X", "no reminder", "remind me an hour before". -> { set, yes } or null */
function change(t, e, early) {
  let s = times(digits(String(t).replace(/\u2019/g, "'"))).replace(/[.!?]+$/, '').trim(), m; const set = {}, take = (r, f) => { const x = s.match(r); if (!x) return false; if (f(x) === false) return false; s = (s.slice(0, x.index) + ' ' + s.slice(x.index + x[0].length)).replace(/\s+/g, ' ').trim(); return true; }, N = '(\\d+(?:\\.\\d+)?|an?|half an)', val = (n, u) => Math.round((/^half/i.test(n) ? .5 : /^an?$/i.test(n) ? 1 : +n) * (/^h/i.test(u) ? 60 : 1));
  take(/\b(?:without|no|don't (?:set|add|need|want)|do not (?:set|add|need|want)|skip)(?: a| the| any)? reminders?\b|\b(?:don't|do not|no need to) remind me\b(?: (?:about it|before))?/i, () => { set.early = 0; }) || take(new RegExp(`\\b(?:and )?(?:remind|tell|warn) me ${N} (minutes?|mins?|hours?|hrs?) (?:before(?:hand)?|earlier|ahead)\\b|\\b(?:with )?(?:a |the )?reminder(?: to| at| should be)? ${N} (minutes?|mins?|hours?|hrs?) (?:before(?:hand)?|earlier)\\b`, 'i'), x => { set.early = val(x[1] || x[3], x[2] || x[4]); });
  take(/\b(?:call|name) it (.+)$/i, x => { const n = x[1].replace(/ (?:please|instead)$/i, '').trim(); if (!n) return false; set.title = n[0].toUpperCase() + n.slice(1); });
  if (!e.day) { take(new RegExp(`\\b(?:make it|for|it takes|it lasts|it's|only|should be|about)? ?(?:about )?${N}(?: and a half)? (hours?|hrs?|minutes?|mins?)(?: long| instead)?\\b(?! (?:before|earlier|later))`, 'i'), x => { set.len = val(x[1], x[2]) + (/and a half/i.test(x[0]) ? 30 : 0); return set.len >= 5 && set.len <= 1440; });
    take(/\b(?:(?:pick|choose|find|try|give me|i want|maybe) )?(?:another|a different|some other|the next|a new) (?:free )?(?:time|hour|slot|one)\b|\bnot (?:that|at that) time\b|\b(?:pick|choose|find) (?:again|something else)\b/i, () => { set.other = 1; }) || take(/\b(?:a (?:bit|little) )?(later|earlier)\b/i, x => { set.shift = /later/i.test(x[1]) ? 60 : -60; });
    if (!set.other) { const w = parseWhen(/^\d{1,2}(?::\d\d)?$/.test(s) ? 'at ' + s : s.replace(/\bmake it (?=\d{1,2}(?::\d\d)?\b)/i, 'at '), e.start); if (w?.hasTime && !w.bad && !w.exact) { set.at = [w.at.getHours(), w.at.getMinutes()]; s = w.rest; } } }
  if (!Object.keys(set).length) return null;
  const rest = s.toLowerCase().replace(/\b(?:yes|yeah|yep|ok|okay|no|please|but|and|make it|instead|then|save it|that's fine|fine|good|great|with|let's|do|it|at|on|to|for|change|the|time|put|just|actually|rather|better|would be|is|i'd like|can you|could you|sir|alfred|thanks)\b|[,.;!?]/g, ' ').trim(); if (rest.split(/\s+/).filter(Boolean).length > 2) return null; const y = /^(?:yes|yeah|yep|ok|okay|sure|save it|perfect|great)\b/i.test(String(t).trim()) && !set.other && set.shift === undefined; return { set, yes: y };
}
/** Puts the change into the event */
function apply(e, set, busy, now, tried = []) {
  const x = { ...e }, len = set.len || Math.round((e.end - e.start) / 6e4); if (set.title) x.title = set.title; if (e.day) return x; let s = e.start;
  if (set.at) s = new Date(s.getFullYear(), s.getMonth(), s.getDate(), ...set.at); else if (set.shift) s = new Date(+s + set.shift * 6e4); else if (set.other) s = freeAt(s, x.title, len, busy, now, [...tried, +e.start]); if (!s) return null; x.start = s; x.end = new Date(+s + len * 6e4); return x;
}
/** Reminders that belong to an event: when the event moved or is gone, they follow. list: the reminders, find(uid): the next start of that event or null */
function follow(list, find, now) { const out = []; for (const i of list) { if (!i.event || i.state !== 'set') continue; const s = find(i.event.uid); if (s === undefined) continue; if (!s) out.push({ i, gone: true }); else if (i.repeat) continue; else if (+s !== i.event.at) out.push({ i, at: +s - i.event.early * 6e4, start: +s, gone: +s <= +now }); } return out; }
/** "block two hours for the bills sometime friday", "fit a walk into my saturday", "I promised to paint on Friday, so put that in my calendar" -> one plain sentence, or null */
function plain(t) {
  let q = String(t).trim().replace(/[.!?]+$/, '').replace(/^(?:(?:so basically|basically|okay|ok|alfred|please|can you|could you|i want you to|i need you to|i'd like you to)[\s,]+)+/i, ''), m; const D = '(?:(?:on |for |this |next |my |some ?time |somewhere |around )*)((?:next )?(?:mon|tues|wednes|thurs|fri|satur|sun)day|tomorrow|today)';
  if ((m = q.match(new RegExp(`^(?:block(?: out| off)?|reserve|keep|set aside|find|make)(?: me)? ((?:an?|one|two|three|four|half an|\\d+|\\d+(?:\\.\\d)?) (?:hours?|minutes?)) (?:for|to) (.+?) ${D}((?: at .+| in the \\w+| morning| afternoon| evening)?)$`, 'i')))) return `put ${m[2]} in my calendar on ${m[3]}${m[4]} for ${m[1]}`.replace(/ on (?=tomorrow|today)/i, ' ');
  if ((m = q.match(new RegExp(`^(?:fit|squeeze|get)(?: in)? (?:an? |the |my )?(.+?) (?:in |into |in on )?${D}((?: at .+| in the \\w+| morning| afternoon| evening)?)$`, 'i'))) && !/\b(?:me|it|up|to)\b/i.test(m[1])) return `put ${m[1]} in my calendar on ${m[2]}${m[3]}`.replace(/ on (?=tomorrow|today)/i, ' ');
  if ((m = q.match(/^(.+?),? (?:so|and) (?:please )?(?:put|add|write|save|stick) (?:it|that|this) (?:in|on|to|into) (?:my |the )?calendar(?: please)?$/i))) return `put ${m[1].replace(/^(?:i|we) (?:really )?(?:need|have|want|must|should|promised|agreed|am going|are going|will)(?: \w+(?= (?:to|we|i|that)\b))?(?: (?:to|that|we|i))*(?: will)? /i, '').replace(/\b(?:for )?like (?=(?:an?|one|two|three|\d+|half) )/i, 'for ')} in my calendar`;
  return null;
}
/** Is it something with a place and people, or a visit, and not a thing to remember? */
const eventish = t => KINDS.some(k => k[0].test(t)) || /\b(?:with \w+|visit|sync|catch ?-?up|appointment|walk|date|trip|match|game|interview|party|wedding|birthday)\b/i.test(t);
module.exports = { plain, eventish, jobName, mode, shortName, fill, told, change, apply, follow, mins, kindOf, freeAt, words: { clock, longDate, dayName, yesNo } };
