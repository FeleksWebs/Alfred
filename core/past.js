'use strict';
// What was: the reminders that rang and the calendar of days that are over. "Did I have any reminders yesterday?"
// Kept on this PC only, in the locked store "past", for 60 days. Nothing here goes online, and code works out every date.
const { clock, longDate } = require('./dates'), { digits } = require('./words'), { yesNo } = require('./answers');
const DAY = 864e5, KEEP = 60, MOST = 400, WD = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const MON = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'], M = MON.join('|');
const at0 = d => new Date(d.getFullYear(), d.getMonth(), d.getDate()), add = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n), cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;
const daysAgo = (d, now) => Math.round((+at0(now) - +at0(d)) / DAY), nameOf = (d, now) => { const k = daysAgo(d, now); return k === 0 ? 'today' : k === 1 ? 'yesterday' : `on ${longDate(d, now)}`; };
const HOURS = { morning: [0, 12], afternoon: [12, 18], evening: [17, 24], night: [17, 24] };

/** The days he means. sure: the words can only mean something that is over. rest: what is left of the sentence. */
function span(q, now) {
  const T = at0(now), dow = (T.getDay() + 6) % 7; let m, s = ` ${digits(q)} `, from, to, name, sure = true, many = false; const cut = r => { m = s.match(r); if (m) s = s.replace(r, ' '); return m; }, one = n => { from = add(T, -n); to = add(from, 1); };
  if (cut(/ (?:the )?day before yesterday(?:'s)?\b/)) one(2);
  else if (cut(/ yesterday(?:'s)?\b/)) one(1);
  else if (cut(/ last night(?:'s)?\b/)) { one(1); from.setHours(17); name = 'last night'; }
  else if (cut(/ (\d{1,2}|a|a couple of|a few) (day|week)s? ago\b/)) { const n = { a: 1, 'a couple of': 2, 'a few': 3 }[m[1]] || +m[1]; one(n * (m[2] === 'week' ? 7 : 1)); }
  else if (cut(/ (?:in |over |during |from |for )?(?:the )?(?:last|past) (\d{1,2}|couple of|few) (day|week)s\b/)) { const n = { 'couple of': 2, few: 3 }[m[1]] || +m[1]; from = add(T, -n * (m[2] === 'week' ? 7 : 1)); to = now; many = true; name = `in the last ${n} ${m[2]}s`; }
  else if (cut(/ (?:recently|lately|(?:in |over |during |from )?the past week)\b/)) { from = add(T, -7); to = now; many = true; name = 'in the last 7 days'; }
  else if (cut(/ (?:in |over |during |from )?last week(?:'s)?\b(?! ?end)/)) { from = add(T, -dow - 7); to = add(T, -dow); many = true; name = 'last week'; }
  else if (cut(/ (?:in |over |during |from )?last month(?:'s)?\b/)) { from = new Date(T.getFullYear(), T.getMonth() - 1, 1); to = new Date(T.getFullYear(), T.getMonth(), 1); many = true; name = 'last month'; }
  else if (cut(new RegExp(` (?:back )?in (?:last )?(${M})\\b`))) { const mo = MON.indexOf(m[1]), y = T.getFullYear() - (mo > T.getMonth() ? 1 : 0); sure = false; from = new Date(y, mo, 1); to = new Date(y, mo + 1, 1); many = true; name = `in ${cap(m[1])}`; }
  else if (cut(/ (?:at |on |in |over |during )?(?:the |last |this |this past )+weekend(?:'s)?\b/)) { sure = /last|past/.test(m[0]); const cur = dow > 4 && !/last|past/.test(m[0]); from = cur ? add(T, 5 - dow) : add(T, -dow - 2); to = cur ? now : add(from, 2); many = true; name = sure ? 'last weekend' : 'at the weekend'; }
  else if (cut(/ (?:in |over |during |so far )?this (week|month)(?: so far)?\b/)) { sure = false; from = m[1] === 'week' ? add(T, -dow) : new Date(T.getFullYear(), T.getMonth(), 1); to = now; many = true; name = `this ${m[1]}`; }
  else if (cut(/ (?:earlier |so far )?(?:today|this (morning|afternoon|evening))(?: so far)?\b/)) { sure = /earlier|so far/.test(m[0]); one(0); if (m[1]) s = ` ${m[1]}${s}`; }
  else if (cut(new RegExp(` (?:on )?(?:the )?(\\d{1,2})(?:st|nd|rd|th)?(?: of)? (${M})\\b`)) || cut(new RegExp(` (?:on )?(${M}) (?:the )?(\\d{1,2})(?:st|nd|rd|th)?\\b`))) {
    sure = false; const d = +(/\d/.test(m[1]) ? m[1] : m[2]), mo = MON.indexOf(/\d/.test(m[1]) ? m[2] : m[1]); from = new Date(T.getFullYear(), mo, d); if (from > T) from = new Date(T.getFullYear() - 1, mo, d); if (from.getDate() !== d) return null; to = add(from, 1);
  } else if (cut(/ (?:on )?the (\d{1,2})(?:st|nd|rd|th)\b/)) { sure = false; const d = +m[1]; from = new Date(T.getFullYear(), T.getMonth(), d); if (from > T) from = new Date(T.getFullYear(), T.getMonth() - 1, d); if (from.getDate() !== d) return null; to = add(from, 1); }
  else if (cut(new RegExp(` (?:on )?((?:this |the )?(?:last|past) )?(${WD.join('|')})(?:'s)?( gone)?\\b`))) { sure = !!(m[1] || m[3]); one((T.getDay() - WD.indexOf(m[2]) + 7) % 7 || 7); }
  else return { rest: s, from: null };
  if (!many && !name) { name = nameOf(from, now); if (cut(/ (?:in the |on the |at )?(morning|afternoon|evening|night)\b/)) { const h = HOURS[m[1]], d = from; name = daysAgo(d, now) === 0 ? `this ${m[1]}` : daysAgo(d, now) === 1 ? `yesterday ${m[1]}` : `${name} in the ${m[1]}`; from = new Date(new Date(+d).setHours(h[0])); to = h[1] === 24 ? add(d, 1) : new Date(new Date(+d).setHours(h[1])); } }
  return { from, to, name, sure, many, rest: s };
}
const REM = /\b(?:reminders?|remind(?:ed)?|alarms?)\b/, CAL = /\b(?:calendar|schedule|agenda|diary|appointments?|events?|meetings?)\b/, WAS = /\b(?:did|was|were|had|missed|rang|reminded|went|passed|gone)\b/, MISS = /\b(?:miss|missed|unanswered|not answer|never answered|ignored|did i ignore|i ignored?)\b/;
// every other word means that he asks something else
const SMALL = /\b(?:what's|whats|what|which|how many|any|anything|something|some|all|the|a|an|my|me|i|i've|you|your|did|do|have|had|has|got|get|was|were|is|are|there|on|in|for|from|of|at|to|that|about|and|show|tell|list|read|give|see|look|check|can|could|please|okay|ok|remind(?:ed)?|reminders?|alarms?|calendar|schedule|agenda|diary|appointments?|events?|meetings?|planned|scheduled|set|busy|free|miss|missed|unanswered|ignored|(?<=i )ignore|not|never|answer|answered|let|didn't|gone|yet|booked|supposed|be|doing|actually|like|back|finish(?:ed)?|go|went|off|rang|ring|ones?|past|old|so|far|already|out|up|back|over)\b/g;
/** { op: 'list' | 'topic' | 'when' | 'wipe', ... } or null */
function ask(text, now = new Date()) {
  let q = String(text).toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/[.!?,]+/g, ' ').replace(/\s+/g, ' ').trim(); if (q.length > 140) return null; let m; q = q.replace(/^(?:wait|er|erm|oh|hey) /, '').replace(/^(?:can|could) you (?:please )?/, '').replace(/^(?:tell me|check|let me know|let me see|see) (?:if|whether) /, '').replace(/ (?:please|would you|while i was (?:out|away|gone|asleep))$/, '').replace(/ while i was (?:out|away|gone|asleep)(?= )/, '').replace(/ sometime(?= )/, '').trim();
  if (/^(?:please )?(?:forget|delete|clear|wipe|erase|remove)\b/.test(q)) return /^(?:please )?(?:forget|delete|clear|wipe|erase|remove) (?:out )?(?:all )?(?:of )?(?:the |my )?(?:(?:past|old) reminders|reminders? history|history of (?:my )?reminders)$/.test(q) ? { op: 'wipe' } : null;
  if (/\b(?:remind me (?:to|at|in|on|every|tomorrow)|set|add|create|put|move|change|cancel|tomorrow|next)\b/.test(q) && !/^(?:did|have|when did) you\b/.test(q)) return null;
  q = q.replace(/^((?:did|have) you (?:already |ever |actually )?remind(?:ed)? me) ((?:yesterday|today|last|on|this|earlier|the day)\b.*?) ((?:about|of|to) .+)$/, '$1 $3 $2');
  if ((m = q.match(/^(?:(?:did|have) )?you (?:already |ever |actually )?remind(?:ed)? me (?:about|of|to) (.+)$/)) || (m = q.match(/^(when) did you (?:last )?remind me (?:last )?(?:about|of|to) (.+)$/))) { const d = span(m[2] || m[1], now), any = d && /^(?:anything|something)$/.test(d.rest.trim()); if (any && d.from) return { op: 'list', miss: false, rem: true, cal: false, from: d.from, to: d.to, name: d.name, many: d.many }; return d && !any ? { op: 'topic', words: words(d.rest), when: !!m[2], ...(d.from ? { from: d.from, to: d.to, name: d.name } : {}) } : null; }
  if ((m = q.match(/^when (?:was|were) (?:my (?:last|latest|most recent|previous)|the last time i (?:had|went to|saw|attended)(?: (?:my|the|a|an))?|the last) (.+)$/)) || (m = q.match(/^when did i last (?:have|go to|see|attend)(?: (?:my|the|a|an))? (.+)$/))) { const w = words(m[1]); return w.length ? { op: 'when', words: w } : /^(?:appointment|event|meeting)$/.test(m[1]) ? { op: 'when', words: [], any: true } : null; }
  const d = span(q, now); if (!d || d.from && +d.from > +now) return null; const rem = REM.test(q.replace(/^remind me (?=what|which|when|if)/, '')), cal = CAL.test(q), miss = MISS.test(q), was = WAS.test(d.rest);
  if (d.rest.replace(SMALL, ' ').replace(/[^a-z0-9]/g, '')) return null;
  if (!d.from) return rem && miss || rem && /\b(?:past|old)\b/.test(q) && !/\b(?:did|do) you\b/.test(q) ? { op: 'list', miss, rem: true, from: add(at0(now), -7), to: now, name: 'in the last 7 days', many: true } : null;
  if (!d.sure && !was) return null; if (miss && !rem) return null; if (!rem && !cal && !/\b(?:did i have|have i had|had i|(?:what|which|anything) i had|was i|didn't i have|was on|was there|was planned|was scheduled|was i supposed|got on|anything on|had on|had planned)\b/.test(q)) return null;
  if (!rem && daysAgo(d.from, now) <= 0 && !d.many) return null; // today belongs to the calendar questions
  return { op: 'list', miss, rem, cal: cal && !rem, from: d.from, to: d.to, name: d.name, many: d.many };
}
const words = s => s.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, ' ').split(/\s+/).filter(w => w.length > 2 && !/^(?:the|and|for|about|time|appointment|session|event|meeting|reminder|last|already|yet|earlier|taking|putting|with|that|this|have|had)$/.test(w));
const has = (text, w) => { const l = text.toLowerCase(); return w.length > 0 && w.every(x => l.split(/[^\p{L}\p{N}]+/u).some(y => y === x || y === x + 's' || x === y + 's')); };

class Past {
  constructor(store, now = () => Date.now()) { this.store = store; this.now = () => +now(); this.d = store.load('past', { since: 0, items: [] }); if (!this.d.since) { this.d.since = this.now(); this.save(); } }
  /** A reminder must ring, also when this list cannot be written */
  save() { try { const old = this.now() - KEEP * DAY; this.d.items = this.d.items.filter(i => i.at > old).slice(-MOST); this.store.save('past', this.d); } catch { /* the list in memory is still right */ } }
  rang(i) { if (i.kind === 'timer' || this.d.items.some(x => x.id === i.id && x.at === i.at)) return; this.d.items.push({ id: i.id, text: String(i.text), at: i.at, ...(i.event ? { event: true } : {}) }); this.save(); }
  /** 'done' or 'later': only for one that rang in the last day */
  mark(id, how) { const i = this.d.items.filter(x => x.id === id).at(-1); if (!i || i.how || this.now() - i.at > DAY) return; i.how = how; this.save(); }
  /** With the ones without an answer from before this list began */
  all(missed = []) { const l = [...this.d.items]; for (const i of missed) if (i.kind !== 'timer' && !l.some(x => x.id === i.id && x.at === i.at)) l.push({ id: i.id, text: i.text, at: i.at, event: !!i.event }); return l.sort((a, b) => a.at - b.at); }
  wipe() { this.d = { since: this.now(), items: [] }; this.save(); try { this.store.save('past', this.d); } catch { /* see save */ } }
  /** k: the Talk object, for his calendar and the open question */
  hear(t, k) {
    const now = new Date(this.now()), a = ask(t, now); if (!a) return null; const l = this.all(k.reminders?.missed()), end = i => i.how === 'done' ? ', done' : i.how === 'later' ? ', put off' : '', cal = k.calendar?.there ? k.calendar : null;
    const what = i => / at \d\d:\d\d$/.test(i.text) ? i.text : `${i.text} at ${clock(new Date(i.at))}`, since = a.from && +a.from < this.d.since && daysAgo(new Date(this.d.since), a.from) !== 0 ? ` I have kept the answered ones only since ${longDate(new Date(this.d.since), now)}.` : '';
    if (a.op === 'wipe') { if (!l.length) return { say: 'There are none, {sir}.' }; k.pending = y => { const z = yesNo(y); if (z === null) return null; if (!z) return { say: 'As you wish, {sir}. I shall keep them.' }; this.wipe(); if (k.reminders) { k.reminders.d.items = k.reminders.d.items.filter(i => i.state !== 'missed'); k.reminders.save(); } return { say: 'Forgotten, {sir}. The reminders still to come stay.', act: 'changed' }; }; return { say: `Shall I forget the ${l.length === 1 ? 'one past reminder' : `${l.length} past reminders`}, {sir}? This cannot be undone.`, choices: ['Yes', 'No'] }; }
    if (a.op === 'when') { const c = cal ? cal.between(new Date(+now - 400 * DAY), now).filter(e => e.start <= now && (a.any ? !e.day : has(e.title, a.words))).at(-1) : null, r = a.any ? null : l.filter(i => i.at <= +now && has(i.text, a.words)).at(-1), x = c && (!r || +c.start >= r.at) ? { text: c.title, at: c.start, day: c.day } : r ? { text: r.text.replace(/ at \d\d:\d\d$/, ''), at: new Date(r.at) } : null; return x ? { say: `${cap(x.text)}: ${nameOf(x.at, now)}${x.day ? '' : ` at ${clock(x.at)}`}, {sir}.` } : null; }
    if (a.op === 'topic') { if (!a.words.length) return null; const i = l.filter(x => has(x.text, a.words) && (!a.from || x.at >= +a.from && x.at < +a.to)).at(-1), nx = k.reminders?.list().find(x => has(x.text, a.words)); if (i) return { say: `${a.when ? '' : 'Yes, {sir}: '}${a.when ? cap(nameOf(new Date(i.at), now)) : nameOf(new Date(i.at), now)} at ${clock(new Date(i.at))}${a.when ? ', {sir}' : ''}.${i.how === 'done' ? ' You said it was done.' : i.how === 'later' ? ' You put it off.' : ''}` }; return { say: `Not that I know of, {sir}.${nx ? ` It is still to come: ${nx.at - +now < DAY && daysAgo(new Date(nx.at), now) === 0 ? 'today' : longDate(new Date(nx.at), now)} at ${clock(new Date(nx.at))}.` : ''}${a.from ? since : ''}` }; }
    const inside = i => i.at >= +a.from && i.at < Math.min(+a.to, +now + 1), R = l.filter(i => inside(i) && (!a.miss || !i.how) && (a.rem || !(i.event && cal))), rows = (x, f) => `${x.slice(0, 6).map(i => `${cap(f(i))}${a.many ? ` ${nameOf(new Date(i.at ?? i.start), now)}` : ''}${end(i)}`).join('. ')}.${x.length > 6 ? ` And ${x.length - 6} more.` : ''}`;
    const E = cal && !a.miss ? cal.between(a.from, new Date(Math.min(+a.to, +now))) : [], ev = e => `${e.title}${e.day ? '' : ` at ${clock(e.start)}`}`, still = a.rem && !a.miss && daysAgo(new Date(+a.to - 1), now) === 0 && !a.many ? (k.reminders?.list() || []).filter(i => i.kind !== 'timer' && daysAgo(new Date(i.at), now) === 0).length : 0, more = still ? ` ${still === 1 ? 'One is' : `${still} are`} still to come today.` : '';
    if (a.rem) { const n = R.length, kind = a.miss ? 'without an answer ' : ''; return { say: `${n ? `${n === 1 ? 'One reminder' : `${n} reminders`} ${kind}${a.name}, {sir}. ${rows(R, what)}` : `No reminders ${kind}${a.name}, {sir}.`}${!n && E.length ? ` Your calendar had: ${rows(E, ev)}` : ''}${more}${since}` }; }
    const parts = []; if (E.length) parts.push(rows(E, ev)); const own = a.cal && E.length ? [] : R; if (own.length) parts.push(`${E.length ? 'And I reminded you: ' : 'I reminded you: '}${rows(own, what)}`);
    return { say: parts.length ? `${cap(a.name)}, {sir}: ${parts.join(' ')}` : `Nothing ${a.name}, {sir}.${cal ? '' : ' I found no calendar on this PC, so I only know my own reminders.'}` };
  }
}
module.exports = { Past, ask, span };
