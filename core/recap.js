'use strict';
// "What did I ask you today?", "Recap what I asked", "What were the last three things I asked you?" Read from the talks that are kept on this PC, without the AI.
const { iso, longDate } = require('./dates'), { digits } = require('./words'), { span } = require('./past');
const MOST = 5, two = n => String(n).padStart(2, '0'), hm = t => { const d = new Date(t); return `${two(d.getHours())}:${two(d.getMinutes())}`; };
const flat = t => digits(String(t || '').toLowerCase().replace(/\u2019/g, "'").replace(/[.!?,]+/g, ' ')).replace(/\s+/g, ' ').trim().replace(/^(?:(?:okay|ok|hey|so|and|now|well|um|uh|please|alfred|can you|could you|would you|will you|do you (?:know|remember)|remind me|tell me|i want to know) )+/, '').replace(/(?: (?:please|alfred|again|sir))+$/, '');
const YOU = '(?: (?:you|of you|from you|alfred))?', END = '(?: (?:to do|for))?', DO = '(?:recap|repeat|sum up|summari[sz]e|list|go (?:over|through)|run through|show me|read(?: me)?(?: out)?|give me)';
const FORMS = [
  new RegExp(`^what (?:(?:did|have) )?i(?:'ve| have)? (?:just |already |last )?(?:ask|asked|request|requested)${YOU}${END}$`),
  new RegExp(`^${DO} (?:me )?(?:what|(?:all )?(?:the )?things|everything|all) (?:that )?i(?:'ve| have| had)? (?:just |already )?(?:asked|ask|requested)${YOU}${END}$`),
  new RegExp(`^(?:what (?:were|are|was)|what's|${DO}) (?:the |my )?(?:last|latest|recent|most recent) (?:(\\d{1,2}|few|couple of) )?(?:things|requests|questions|commands|orders)(?: (?:that )?i(?:'ve| have)? (?:asked|gave|requested)${YOU}${END}| (?:to|for) you)$`),
  new RegExp(`^(?:what (?:were|are)|${DO}) my (?:last|latest|recent|most recent) (?:(\\d{1,2}|few|couple of) )?(?:requests|questions|commands)$`),
  new RegExp(`^what(?:'s| is| was) the (?:last|latest) (thing|question|request) (?:that )?i(?:'ve| have)? (?:just )?(?:asked|requested) (?:you|of you|from you)${END}$`)];
const TIMED = [/^what (?:did|have) i (?:(?:say|said)(?: to you)?|(?:tell|told) you(?: to do)?|(?:want|wanted) (?:from you|you to do))$/, new RegExp(`^(?:what (?:were|are)|${DO}) (?:all )?(?:of )?my (?:requests|questions|commands)(?: (?:to|for) you)?$`)];
const num = m => /^couple/.test(m[1] || '') ? 2 : m[1] === 'few' ? 3 : /^(?:thing|question|request)$/.test(m[1]) ? 1 : +m[1] || 0;
/** -> { op: 'asked', from, to, name, n } or null. from is null when he named no time */
function ask(t, now = new Date()) {
  let q = flat(t); if (!q || q.split(' ').length > 16 || !/\b(?:i|i've|my|last|latest|recent)\b/.test(q)) return null;
  q = q.replace(/ (?:just now|so far|earlier(?! today)|before|recently)$/, ''); const whole = FORMS.map(r => r.exec(q)).find(Boolean); if (whole) return { op: 'asked', from: null, to: null, name: '', n: num(whole) };
  const d = span(q, now); if (!d?.from || +d.from > +now) return null; const rest = d.rest.replace(/\s+/g, ' ').trim().replace(/ (?:on|in|from|of|so far)$/, ''), m = [...FORMS, ...TIMED].map(r => r.exec(rest)).find(Boolean);
  return m ? { op: 'asked', from: +d.from, to: Math.min(+d.to, +now + 1), name: d.name, n: num(m) } : null;
}
const W = "(?:yes|yeah|yep|yup|no|nope|ok|okay|sure|please|thanks?|thank you|cheers|hi|hello|hey|alfred|stop|cancel|never ?mind|that's all|go on|good|great|nice|right|correct|exactly|the|first|second|third|one|two|three|left|middle|\\d+)", SMALL = new RegExp(`^[\\s,.!?]*${W}(?:[\\s,.!?]+${W})*[\\s,.!?]*$`, 'i');
/** l: [{ at, me, text }], oldest first, without the question itself. The same wish twice counts once, the newest stays */
function tell(l, d, now = new Date()) {
  const seen = new Map(); for (const x of l) { const s = String(x.text || '').replace(/\s+/g, ' ').trim(); if (!x.me || !s || /^\(.*\)$/.test(s) || SMALL.test(s) || ask(s, now) || d.from && (x.at < d.from || x.at >= d.to)) continue; const k = s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim(), o = seen.get(k); seen.delete(k); seen.set(k, { at: x.at, text: s.replace(/[.]+$/, ''), times: (o?.times || 0) + 1 }); }
  const all = [...seen.values()], today = iso(now), when = d.name ? ` ${d.name}` : ''; if (!all.length) return `You asked me nothing${when || ' yet'}, {sir}, as far as I wrote it down.`;
  const rows = all.slice(-Math.min(d.n || MOST, 10)), days = new Set(rows.map(x => iso(new Date(x.at)))), far = days.size > 1 || !d.name && !days.has(today), cut = s => s.length > 90 ? s.slice(0, 90).replace(/\s+\S*$/, '') + '\u2026' : s;
  const line = x => `${far ? `${longDate(new Date(x.at), now)}, ` : ''}${hm(x.at)}: ${cut(x.text)}${x.times > 1 ? ` (${x.times} times)` : ''}`;
  if (rows.length === 1 && (d.n === 1 || all.length > 1)) return `The last thing you asked me${when}, {sir}. ${line(rows[0])}.`;
  if (all.length === 1) return `One thing${when}, {sir}. ${line(rows[0])}.`;
  return `${rows.length < all.length ? d.n ? `The last ${rows.length} things you asked me${when}, {sir}` : `You asked me ${all.length} things${when}, {sir}. The last ${rows.length}` : `You asked me ${all.length} things${when}, {sir}`}:\n${rows.map(x => '- ' + line(x)).join('\n')}`;
}
/** j: the Journal. The newest line of the user is the question itself and does not count */
function from(j, d, now = new Date()) {
  let l = []; if (d.from) { const lo = iso(new Date(d.from)), hi = iso(new Date(d.to - 1)); for (const k of [...new Set([...Object.keys(j.d.days).filter(k => !j.d.days[k].gone), iso(now)])].filter(k => k >= lo && k <= hi).sort().slice(-31)) l.push(...j.lines(k)); } else l = [...j.lines(iso(now))];
  const drop = x => { const i = x.map(y => y.me).lastIndexOf(1); return i < 0 || iso(new Date(x[i].at)) !== iso(now) ? x : x.filter((_, k) => k !== i); }; l = drop(l);
  if (!d.from) { const enough = l.filter(x => x.me && !SMALL.test(x.text) && !ask(x.text, now)).length >= (d.n || 1); if (!enough) l = [...Object.keys(j.d.days).filter(k => k < iso(now) && !j.d.days[k].gone).sort().slice(-2).flatMap(k => j.lines(k)), ...l]; else if (!d.n) d = { ...d, name: 'today' }; }
  return tell(l, d, now);
}
module.exports = { ask, tell, from };
