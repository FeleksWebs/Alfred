'use strict';
// Small everyday things, answered by plain code: units, the time elsewhere, coins and dice, timers, the stopwatch, notes, good night.
const { digits } = require('./words');
const clock = d => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const many = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
/** 3725000 -> "1 hour, 2 minutes and 5 seconds" */
function span(ms) { let s = Math.max(0, Math.round(ms / 1000)); const l = []; for (const [w, n] of [['day', 86400], ['hour', 3600], ['minute', 60], ['second', 1]]) { const k = Math.floor(s / n); s -= k * n; if (k) l.push(many(k, w)); } if (!l.length) return '0 seconds'; const two = l.slice(0, 3); return two.length > 1 ? `${two.slice(0, -1).join(', ')} and ${two.at(-1)}` : two[0]; }
// ---------- units ----------
const U = [
  ['length', 'metre', 1, 'metres?|meters?|m'], ['length', 'kilometre', 1000, 'kilomet(?:re|er)s?|kms?'], ['length', 'centimetre', .01, 'centimet(?:re|er)s?|cms?'], ['length', 'millimetre', .001, 'millimet(?:re|er)s?|mms?'],
  ['length', 'mile', 1609.344, 'miles?|mi'], ['length', 'yard', .9144, 'yards?|yds?'], ['length', 'foot', .3048, 'foot|feet|ft'], ['length', 'inch', .0254, 'inch(?:es)?|ins?'],
  ['weight', 'gram', 1, 'grams?|grammes?|g'], ['weight', 'kilo', 1000, 'kilos?|kilograms?|kilogrammes?|kgs?'], ['weight', 'pound', 453.59237, 'pounds?|lbs?'], ['weight', 'ounce', 28.349523125, 'ounces?|oz'], ['weight', 'stone', 6350.29318, 'stones?|st'],
  ['volume', 'millilitre', 1, 'millilit(?:re|er)s?|mls?'], ['volume', 'litre', 1000, 'lit(?:re|er)s?|l'], ['volume', 'pint', 568.26125, 'pints?'], ['volume', 'gallon', 4546.09, 'gallons?'], ['volume', 'cup', 250, 'cups?'], ['volume', 'tablespoon', 15, 'tablespoons?|tbsps?'], ['volume', 'teaspoon', 5, 'teaspoons?|tsps?'],
  ['heat', 'Celsius', 0, '(?:degrees? )?(?:celsius|centigrade|c)'], ['heat', 'Fahrenheit', 0, '(?:degrees? )?(?:fahrenheit|f)']
];
const unit = s => U.find(u => new RegExp(`^(?:${u[3]})$`).test(s.trim())), plural = (u, n) => u[0] === 'heat' ? `degrees ${u[1]}` : n === 1 ? u[1] : { foot: 'feet', inch: 'inches', stone: 'stone' }[u[1]] || u[1] + 's';
const ANY = U.map(u => u[3]).join('|'), short = n => { const a = Math.abs(n), r = a >= 100 ? 0 : a >= 10 ? 1 : a >= .1 ? 2 : 4; return +n.toFixed(r); };
function convert(q) {
  q = digits(q).replace(/(\d),(?=\d{3}\b)/g, '$1').replace(/\ba half\b/g, '0.5').replace(/\b(?:a|an|one) (?=[a-z]+ (?:in|to|into)\b)/, '1 ').replace(/\bminus (?=\d)/g, '-');
  let m = q.match(new RegExp(`^(?:(?:can you )?(?:convert|change|turn) |what(?:'s| is| are) |how much is |how many is )?(-?\\d+(?:\\.\\d+)?) ?(${ANY})(?: is| are)? (?:in|to|into|as) (${ANY})$`)), n, a, b;
  if (m) { n = +m[1]; a = unit(m[2]); b = unit(m[3]); } else if ((m = q.match(new RegExp(`^how many (${ANY}) (?:are |is )?(?:there )?(?:are )?(?:in|to|make) (?:(-?\\d+(?:\\.\\d+)?|a|an) ?)(${ANY})$`)))) { n = /^an?$/.test(m[2]) ? 1 : +m[2]; a = unit(m[3]); b = unit(m[1]); } else return null;
  if (!a || !b || a[0] !== b[0] || a === b) return null;
  const v = a[0] === 'heat' ? a[1] === 'Celsius' ? n * 9 / 5 + 32 : (n - 32) * 5 / 9 : n * a[2] / b[2], r = short(v), exact = Math.abs(r - v) < 1e-9;
  return { say: `${n} ${plural(a, n)} is ${exact ? '' : 'about '}${r} ${plural(b, r)}, {sir}.` };
}
// ---------- the time somewhere else ----------
const Z = Object.create(null); for (const [z, l] of [['Europe/London', 'london|england|scotland|wales|the uk|uk|britain'], ['Europe/Dublin', 'dublin|ireland'], ['Europe/Paris', 'paris|france'], ['Europe/Berlin', 'berlin|munich|hamburg|germany'], ['Europe/Madrid', 'madrid|barcelona|spain'], ['Europe/Rome', 'rome|milan|italy'], ['Europe/Lisbon', 'lisbon|porto|portugal'], ['Europe/Warsaw', 'warsaw|krakow|cracow|gdansk|poland'], ['Europe/Malta', 'malta|valletta'], ['Asia/Nicosia', 'nicosia|cyprus'], ['Europe/Luxembourg', 'luxembourg'], ['Europe/Riga', 'riga|latvia'], ['Europe/Vilnius', 'vilnius|lithuania'], ['Europe/Tallinn', 'tallinn|estonia'], ['Europe/Bucharest', 'bucharest|romania'], ['Europe/Sofia', 'sofia|bulgaria'], ['Europe/Zagreb', 'zagreb|croatia'], ['Europe/Belgrade', 'belgrade|serbia'], ['Europe/Bratislava', 'bratislava|slovakia'], ['Europe/Ljubljana', 'ljubljana|slovenia'], ['Europe/Amsterdam', 'amsterdam|the netherlands|netherlands|holland'], ['Europe/Brussels', 'brussels|belgium'], ['Europe/Vienna', 'vienna|austria'], ['Europe/Zurich', 'zurich|geneva|switzerland'], ['Europe/Stockholm', 'stockholm|sweden'], ['Europe/Oslo', 'oslo|norway'], ['Europe/Copenhagen', 'copenhagen|denmark'], ['Europe/Helsinki', 'helsinki|finland'], ['Europe/Prague', 'prague|czechia|the czech republic'], ['Europe/Budapest', 'budapest|hungary'], ['Europe/Athens', 'athens|greece'], ['Europe/Kyiv', 'kyiv|kiev|ukraine'], ['Europe/Istanbul', 'istanbul|turkey'], ['Europe/Moscow', 'moscow'], ['Atlantic/Reykjavik', 'reykjavik|iceland'],
  ['America/New_York', 'new york|washington|boston|miami|atlanta|florida'], ['America/Chicago', 'chicago|houston|dallas|texas'], ['America/Denver', 'denver|colorado'], ['America/Los_Angeles', 'los angeles|la|san francisco|seattle|las vegas|california'], ['America/Toronto', 'toronto|montreal|ottawa'], ['America/Vancouver', 'vancouver'], ['Pacific/Honolulu', 'honolulu|hawaii'], ['America/Mexico_City', 'mexico city'], ['America/Sao_Paulo', 'sao paulo|rio|rio de janeiro'], ['America/Argentina/Buenos_Aires', 'buenos aires|argentina'],
  ['Asia/Seoul', 'seoul|busan|korea|south korea'], ['Asia/Tokyo', 'tokyo|osaka|kyoto|japan'], ['Asia/Shanghai', 'beijing|shanghai|china'], ['Asia/Hong_Kong', 'hong kong'], ['Asia/Taipei', 'taipei|taiwan'], ['Asia/Singapore', 'singapore'], ['Asia/Bangkok', 'bangkok|thailand'], ['Asia/Ho_Chi_Minh', 'hanoi|vietnam'], ['Asia/Manila', 'manila|the philippines|philippines'], ['Asia/Jakarta', 'jakarta'], ['Asia/Kolkata', 'delhi|new delhi|mumbai|india'], ['Asia/Dubai', 'dubai|abu dhabi'], ['Asia/Jerusalem', 'jerusalem|tel aviv|israel'], ['Africa/Cairo', 'cairo|egypt'], ['Africa/Lagos', 'lagos|nigeria'], ['Africa/Nairobi', 'nairobi|kenya'], ['Africa/Johannesburg', 'johannesburg|cape town|south africa'],
  ['Australia/Sydney', 'sydney|melbourne|canberra'], ['Australia/Brisbane', 'brisbane'], ['Australia/Perth', 'perth'], ['Pacific/Auckland', 'auckland|wellington|new zealand']]) for (const n of l.split('|')) Z[n] = z;
const WIDE = { usa: 1, 'the usa': 1, america: 1, 'the us': 1, us: 1, 'the united states': 1, canada: 1, australia: 1, russia: 1, brazil: 1, mexico: 1 }, upper = s => s.replace(/\b(?!de\b)[a-z]/g, c => c.toUpperCase()).replace(/\bThe\b/, 'the').replace(/\bUk\b/, 'UK').replace(/^La$/, 'Los Angeles');
function elsewhere(q, now) {
  const m = q.match(/^(?:what(?:'s| is) the time|what time is it|(?:tell me )?the time|time|what time)(?: is it)?(?: right)?(?: now| currently)? (?:in|over in|at) ([a-z ]+?)(?: (?:right )?now| at the moment)?$/); if (!m) return null;
  if (WIDE[m[1]]) return { say: `${upper(m[1])[0].toUpperCase() + upper(m[1]).slice(1)} has more than one time, {sir}. Name a city, such as New York or Sydney.` }; const z = Z[m[1]]; if (!z) return null;
  const f = o => new Intl.DateTimeFormat('en-GB', { timeZone: z, ...o }).format(now), here = new Intl.DateTimeFormat('en-GB', { weekday: 'long' }).format(now), day = f({ weekday: 'long' });
  return { say: `It is ${f({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })}${day === here ? '' : ` on ${day}`} in ${upper(m[1])}, {sir}.` };
}
// ---------- dates ----------
function isoWeek(d) { const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())), k = (t.getUTCDay() + 6) % 7; t.setUTCDate(t.getUTCDate() - k + 3); const f = new Date(Date.UTC(t.getUTCFullYear(), 0, 4)); return 1 + Math.round(((t - f) / 864e5 - 3 + (f.getUTCDay() + 6) % 7) / 7); }
function dates(q, now) {
  const d = digits(q).replace(/\b(?:a|an) (?=(?:day|week|month|year)s?\b)/, '1 '); let m;
  if (/^(?:what|which) week(?: number)?(?: of the year)?(?: is it| are we in| is this)?(?: now)?$|^what(?:'s| is) the week number$/.test(d)) return { say: `It is week ${isoWeek(now)}, {sir}.` };
  if ((m = d.match(/^(?:what|which) (?:date|day)(?: of the week)? (?:is it|will it be|is that|was it|is)? ?(in )?(\d{1,4}) (day|week|month|year)s?( from (?:now|today)| ago)?$/)) && (m[1] || m[4])) {
    const n = +m[2] * (/ago/.test(m[4] || '') ? -1 : 1), x = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12); if (m[3] === 'day' || m[3] === 'week') x.setDate(x.getDate() + n * (m[3] === 'week' ? 7 : 1)); else { const day = x.getDate(); x.setDate(1); x.setMonth(x.getMonth() + n * (m[3] === 'year' ? 12 : 1)); x.setDate(Math.min(day, new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate())); }
    return { say: `${DAYS[x.getDay()]} ${x.getDate()} ${MONTHS[x.getMonth()]}${x.getFullYear() === now.getFullYear() ? '' : ' ' + x.getFullYear()}, {sir}.` };
  }
  if ((m = d.match(/^how (?:long|much time|many (?:hours|minutes))(?: is it| is there| is left| left)? (?:until|till|til|to|before) (?:(\d{1,2})(?:[:.](\d\d))? ?(am|pm|a\.m|p\.m|o'clock)?|(midnight|noon|midday))$/)) && (m[2] || m[3] || m[4] || +m[1] > 12)) {
    let h = m[4] ? m[4] === 'midnight' ? 24 : 12 : +m[1]; if (/^p/.test(m[3] || '') && h < 12) h += 12; if (/^a/.test(m[3] || '') && h === 12) h = 0; if (h > 24 || +(m[2] || 0) > 59) return null;
    const x = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, +(m[2] || 0)); const next = x <= now; if (next) x.setDate(x.getDate() + 1); return { say: `${span(Math.ceil((x - now) / 6e4) * 6e4)}, {sir}${next ? ', until tomorrow' : ''}.` };
  }
  return null;
}
// ---------- chance ----------
function chance(q, rnd = Math.random) {
  const d = digits(q); let m, pick = (a, b) => a + Math.floor(rnd() * (b - a + 1));
  if (/^(?:flip|toss|throw)(?: me)? a coin$|^heads or tails$|^coin (?:flip|toss)$/.test(d)) return { say: rnd() < .5 ? 'Heads, {sir}.' : 'Tails, {sir}.' };
  if ((m = d.match(/^(?:roll|throw)(?: me)? (?:a |the |some )?(\d )?(?:dice|die)$/))) { const n = m[1] ? Math.max(1, Math.min(6, +m[1])) : 1, l = Array.from({ length: n }, () => pick(1, 6)); return { say: n === 1 ? `A ${l[0]}, {sir}.` : `${l.join(', ')}, {sir}. Together ${l.reduce((a, b) => a + b)}.` }; }
  if ((m = d.match(/^(?:pick|choose|give me|say|think of)(?: me)? (?:a |any )?(?:random )?number(?: (?:between|from) (\d{1,9}) (?:and|to) (\d{1,9}))?$/)) || (m = d.match(/^(?:a )?random number(?: (?:between|from) (\d{1,9}) (?:and|to) (\d{1,9}))?$/))) { const a = m[1] ? +m[1] : 1, b = m[2] ? +m[2] : 100; return { say: `${pick(Math.min(a, b), Math.max(a, b))}, {sir}.` }; }
  return null;
}
// ---------- two requests in one sentence ----------
const FIRST = /^(?:open|close|pause|resume|play|stop the music|turn|set|start|remind me|add|put|show|hide|move|go|mute|unmute|what time is it|what's the time|tell me a joke|flip a coin|roll a di(?:c)?e|lock (?:my |the )?(?:pc|computer|screen)|(?:the )?next song|next track|what(?:'s| is) on (?:my (?:to-?do )?list|today|tomorrow)|what are my reminders|what do i have (?:on|today|tomorrow)|(?:check|read) my e-?mails)\b/i;
const THEN = /^(.+?)(?:[,.;]\s*|\s+)(?:and then|then|and also|and|also|after that)[,\s]+(?:then |also |please )*((?:open|close|pause|resume|play|remind me|set|start|add|put|show|hide|move to|go to|turn (?:it (?=up|down)|up|down|the volume|the music|the sound)|mute|unmute|what time is it|what's the time|tell me)\b.+|pause|mute|unmute|what time is it|what's the time|flip a coin|roll a di(?:c)?e|lock (?:my |the )?(?:pc|computer|screen)|(?:the )?next song|next track|what(?:'s| is) on (?:my (?:to-?do )?list|today|tomorrow)|what are my reminders|what do i have (?:on|today|tomorrow)|(?:check|read) my e-?mails.*)$/i;
/** "Add milk to my list and open YouTube" -> [first, second]. known: is this the name of a program or website? */
function both(t, known = () => false) {
  t = t.trim().replace(/[.!?]+$/, ''); let m = t.match(/^(open|close) (.+?) and (?!open\b|close\b)([\w .+-]{2,30})$/i);
  if (m && /^close$/i.test(m[1]) && known(m[2]) && known(m[3])) return [`${m[1]} ${m[2]}`, `${m[1]} ${m[3]}`];
  if ((m = t.match(/^((?:set|start) (?:a |an )?timer (?:for )?.+?),? and (?:another|a second|one more)(?: one| timer)?(?: for)? (.+)$/i))) return [m[1], `set a timer for ${m[2]}`];
  m = t.match(THEN); if (!m || !FIRST.test(m[1])) return null; const [, a, b] = m, o = b.match(/^(?:open|close)\s+(?:the |my )?(.+)$/i);
  if (/^remind me\b/i.test(b) && /\b(?:before|earlier|ahead|of it|about it|about that)\b/i.test(b)) return null; // one reminder with a head start
  if (o && !known(o[1]) && !/^(?:(?:your|my|alfred'?s) )?(?:day|calendar|settings|memories|windows|tabs|chat)$/i.test(o[1])) return null; // "remind me to call Tom and open the window" is one thing
  if (/^(?:add|put)\b/i.test(a) && !/\b(?:list|to-?do|calendar|diary|schedule)\b/i.test(a)) return null; if (/^(?:add|put)\b/i.test(b) && !/\b(?:list|to-?do|calendar|diary|schedule)\b/i.test(b)) return null;
  if (/^(?:turn|move|go|set|start|play|show|hide|tell me)\b/i.test(b) && /^(?:remind me|add|put)\b/i.test(a) && !/^(?:set (?:a |an )?(?:timer|alarm)|show (?:me )?my|move to (?:the |my )?(?:other|left|right|main|next)|turn (?:up|down|the volume|the music|the sound)|play (?:some )?music)\b/i.test(b)) return null;
  return [a.trim().replace(/[,;]$/, ''), b.trim()];
}
/** Notes he dictates. They stay on this PC, locked like everything else. */
class Notes {
  constructor(store, now = () => new Date()) { this.store = store; this.now = now; this.d = store.load('notes', { next: 1, items: [] }); }
  save() { this.store.save('notes', this.d); }
  add(text) { text = text.trim().replace(/^[:,.\s]+/, ''); const i = { id: this.d.next++, text: text[0].toUpperCase() + text.slice(1), at: +this.now() }; this.d.items.push(i); this.save(); return i; }
  remove(id) { this.d.items = this.d.items.filter(i => i.id !== id); this.save(); }
  put(i) { this.d.items.push(i); this.d.items.sort((a, b) => a.at - b.at); this.save(); }
  find(w) { const l = w.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, '').split(' ').filter(x => x.length > 2); return l.length ? this.d.items.filter(i => l.every(x => i.text.toLowerCase().includes(x))) : []; }
}
module.exports = { convert, elsewhere, dates, isoWeek, chance, both, span, clock, Notes };
