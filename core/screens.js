'use strict';
// Which screen is which: places ("far right"), the numbers Windows uses, and names the user gives. Plain code, no AI.
const NUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 }, SCREEN = '(?:screens?|monitors?|displays?)';
const FAR = "(?:far|further|farther|furthest|farthest|very|most|extreme)", PLACE = `(?:${FAR} (?:left|right)|left ?most|right ?most|left(?: hand)?|right(?: hand)?|middle|in between|(?:the )?one in between|cent(?:er|re)|big(?:ger|gest)?|large(?:r|st)?|small(?:er|est)?)`;
const NUMBER = '(?:number |no )?(\\d|one|two|three|four|five|six)';
const place = s => { s = s.trim(); return /left/.test(s) ? 'left' : /right/.test(s) ? 'right' : /^(?:middle|cent)|between/.test(s) ? 'middle' : /^(?:big|larg)/.test(s) ? 'biggest' : /^small/.test(s) ? 'smallest' : null; };
const tidy = q => q.toLowerCase().replace(/[\u2019]/g, "'").replace(/[,.!?"\u201c\u201d]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^(?:(?:okay|ok|now|so|and|also|please|alfred|hey|remember|note|save|that|this is important|can you|could you|i want you to(?: remember)?|you(?= (?:go|move|switch|jump|fly|come|shift|set|show|make|use)\b)) )+/, '').replace(/(?: (?:(?:can|could|will|would) you (?:please )?)?(?:remember|note|save|keep|(?:do not|don't) forget)(?: (?:that|this|it))?| (?:please|now|again|real quick|alfred|okay|ok|for me|thanks|thank you))+$/, '').trim();
/** A screen in words: a place, a number, "this", "main" or a name. null when it is no screen at all. */
function which(s, names = []) {
  s = tidy(s).replace(/^(?:the|my|your|a|an) /, ''); let m;
  if ((m = s.match(new RegExp(`^${SCREEN} ${NUMBER}$`)) || s.match(new RegExp(`^${NUMBER}$`)))) return { to: NUM[m[1]] || +m[1] };
  if ((m = s.match(new RegExp(`^(${PLACE})(?: one)?(?: ${SCREEN})?$`)) || s.match(new RegExp(`^(?:${SCREEN}|one) (?:on |to |at |in |)(?:the |my )?(${PLACE})(?: side)?$`)))) return { to: place(m[1]) };
  if ((m = s.match(new RegExp(`^(?:(?:main|primary) ${SCREEN} (?:(?:which|that) is )?)?(?:(?:the |my )?${FAR} (?:one|${SCREEN}) (?:on|to|at|from) (?:the |my )?(left|right)(?: side)?|(?:(?:one|${SCREEN}) )?(?:(?:which|that) is )?all the way (?:over )?(?:on|to|at) (?:the |my )?(left|right)(?: side)?)$`)))) return { to: m[1] || m[2] };
  if (new RegExp(`^(?:main|primary)(?: one| ${SCREEN})?$`).test(s)) return { to: 'main' };
  if (new RegExp(`^this(?: one| ${SCREEN})?$|^${SCREEN} (?:i am|i'm|you are|you're) (?:on|using|looking at)$`).test(s)) return { to: 'here' };
  const n = names.find(x => s === x || s.replace(new RegExp(` ${SCREEN}$`), '') === x.replace(new RegExp(` ${SCREEN}$`), '')); return n ? { to: { name: n } } : null;
}
const BADNAME = /^(?:broken|black|off|on|dirty|new|old|big|small|bright|dark|blue|frozen|flickering|too .*|not .*|very .*|better|bad|good|great|full|empty|fine|nice|slow|gone|a|the|here|there|mine|number|person|guy)$/;
/** "The far right monitor is my main monitor", "Call the left screen the TV", "Which screen is which?", "Go to the TV" */
function screenTalk(raw, names = []) {
  const q = tidy(raw).replace(/\bour\b/g, 'my').replace(/\b(main|primary) (?:computer|pc|desktop|computer screen|desk)\b/g, '$1 screen'), S = SCREEN; let m, w; if (!q || q.split(' ').length > 16) return null;
  if (new RegExp(`^(?:show|tell|give)(?: me| you| us)? (?:the |my |your )?(?:${S} numbers?|numbers? (?:of|on) (?:the |my |all )?(?:the )?${S}|which ${S} is which)$|^(?:identify|number|count) (?:the |my |all )?(?:the |my )?${S}$|^which ${S} is which$|^what (?:are )?(?:the )?numbers? (?:are |do )?(?:my |the )?${S}(?: have)?$|^which ${S} is (?:number )?(?:\\d|one|two|three|four)$`).test(q)) return { op: 'show' };
  if (new RegExp(`^(?:which|what) (?:${S} )?is (?:my|your|the) main(?: ${S}| one)?$|^what ${S} do (?:i|you) (?:have|see|know)$|^how many ${S} (?:do (?:i|you) (?:have|see)|are there)$|^list (?:my |the )?${S}$`).test(q)) return { op: 'list' };
  if (new RegExp(`^(?:forget|reset|clear|remove) (?:the |my |all )?(?:the |my )?(?:${S} (?:names?|numbers?|settings?)|names? of (?:the |my )?${S}|main ${S})$`).test(q)) return { op: 'reset' };
  // my main monitor is the far right one / make the left screen my main monitor / the far right monitor is my (main) monitor
  if ((m = q.match(new RegExp(`^(?:my|the) (?:main|primary) ${S} (?:is|should be|will be) (.+)$`)) || q.match(new RegExp(`^(?:make|set|use|take|treat) (.+?) (?:as |to be |to )?(?:my|your|the) (?:main|primary)(?: ${S}| one)?$`)) || q.match(new RegExp(`^(.+?) (?:is|should be|will be) (?:my|the) (?:(?:main|primary)(?: ${S}| one)?|${S})$`))) && (w = which(m[1], names)) && w.to !== 'main') return { op: 'main', of: w.to };
  // the left monitor is number 2
  if ((m = q.match(new RegExp(`^(.+?) (?:is|should be|has) (?:called |named )?(?:${S} )?(?:number |no )(\\d|one|two|three|four|five|six)$`)) || q.match(new RegExp(`^(.+?) (?:is|should be) ${S} (\\d|one|two|three|four|five|six)$`)) || q.match(new RegExp(`^(?:make|call|name|number) (.+?) (?:${S} )?(?:number )?(\\d|one|two|three|four|five|six)$`))) && (w = which(m[1], names))) return { op: 'number', of: w.to, n: NUM[m[2]] || +m[2] };
  // call the left monitor the TV / the left monitor is called TV / the left monitor is my game monitor
  if ((m = q.match(new RegExp(`^(?:call|name) (.+?${S}(?: ${NUMBER}| (?:on|to) the (?:left|right))?|${PLACE} one|this one|this) (.+)$`)))) { const name = m.at(-1); w = which(m[1], names); if (w && okName(name)) return { op: 'name', of: w.to, name: bare(name) }; }
  if ((m = q.match(/^(.+?) is (?:called|named|the one called|my|the) (.+)$/)) && (w = which(m[1], names)) && (/ (?:called|named) /.test(q) || new RegExp(`${S}|\\btv\\b|television`).test(m[2])) && okName(m[2])) return { op: 'name', of: w.to, name: bare(m[2]) };
  if ((m = q.match(/^(?:go|move|give|get|fly|jump|switch|come|hop|shift|change|swap|slide|travel|head|appear|stand|sit|stay|pop up|show(?: up| yourself)?|be|put yourself|bring yourself|take yourself)(?: (?:yourself|you))?(?: back)?(?: over)?(?: (?:to|on ?to|on|in|at))? (.+)$/)) && (w = which(m[1], names)) && w.to !== 'here' && !/^(?:\d|one|two|three|four|five|six)$/.test(m[1]) && (typeof w.to === 'object' || typeof w.to === 'number' && /^(?:go|move|fly|jump|switch|come|hop|shift|change|be)\b/.test(q) || new RegExp(`\\b${S}\\b`).test(q))) return { op: 'move', of: w.to };
  return null;
}
const bare = n => n.replace(/^(?:the|my|a|an) /, '').trim(), okName = n => { const b = bare(n); return b.length > 1 && b.length < 25 && !BADNAME.test(b) && !new RegExp(`^(?:main|primary|other|next|${PLACE}|${SCREEN}|screen)$`).test(b); };
// ---------- finding the real screen ----------
const key = d => ({ id: d.id, label: d.label || '', w: d.bounds.width, h: d.bounds.height });
/** The saved one again: by its own id, otherwise the only one with the same name and size */
function found(k, all) { if (!k) return null; const a = all.find(d => d.id === k.id); if (a) return a; const l = all.filter(d => k.label && d.label === k.label && d.bounds.width === k.w && d.bounds.height === k.h); return l.length === 1 ? l[0] : null; }
const row = all => [...all].sort((a, b) => a.bounds.x - b.bounds.x || a.bounds.y - b.bounds.y);
/** A number for every screen: what the user said, then what Windows says, then from left to right */
function numbers(all, saved = {}, win = {}) {
  const out = new Map(), used = new Set(); for (const [n, k] of Object.entries(saved.numbers || {})) { const d = found(k, all); if (d && !out.has(d.id)) { out.set(d.id, +n); used.add(+n); } }
  const w = all.map(d => win[d.id]), good = w.every(n => Number.isInteger(n) && n > 0) && new Set(w).size === all.length;
  const rest = row(all).filter(d => !out.has(d.id)); if (good) for (const d of rest) if (!used.has(win[d.id])) { out.set(d.id, win[d.id]); used.add(win[d.id]); }
  for (const d of rest) if (!out.has(d.id)) { let n = 1; while (used.has(n)) n++; out.set(d.id, n); used.add(n); } return out;
}
function pick(to, { all, now = null, primary = null, saved = {}, win = {} }) {
  const r = row(all), k = now ? r.findIndex(d => d.id === now.id) : -1, area = d => d.bounds.width * d.bounds.height * (d.scaleFactor || 1) ** 2;
  if (to === null || to === undefined) return r[(k + 1) % r.length]; if (typeof to === 'number') { const n = numbers(all, saved, win); return r.find(d => n.get(d.id) === to) || null; }
  if (typeof to === 'object') return found(saved.names?.[to.name], all);
  return { main: () => found(saved.main, all) || primary, here: () => now, left: () => r[0], right: () => r.at(-1), middle: () => r[r.length >> 1], biggest: () => r.reduce((a, b) => area(b) > area(a) ? b : a), smallest: () => r.reduce((a, b) => area(b) < area(a) ? b : a) }[to]?.() || null;
}
/** "the far right one" for saying aloud */
function say(d, all) { const r = row(all), k = r.findIndex(x => x.id === d.id); return r.length === 1 ? 'the only one' : r.length === 2 ? (k ? 'the right one' : 'the left one') : k === 0 ? 'the far left one' : k === r.length - 1 ? 'the far right one' : r.length === 3 ? 'the middle one' : `number ${k + 1} from the left`; }
module.exports = { screenTalk, which, pick, numbers, found, key, say, row };
