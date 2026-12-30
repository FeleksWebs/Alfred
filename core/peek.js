'use strict';
// The small window in the middle of the main screen when he answers about the calendar or the emails. Pure data: what it shows and how large it is.
const DAY = 864e5, day0 = d => { const x = new Date(d); return +new Date(x.getFullYear(), x.getMonth(), x.getDate()); }, hm = t => { const d = new Date(t); return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; }, cap = s => s ? s[0].toUpperCase() + s.slice(1) : '';
const WD = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], MO = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const dayName = (t, now) => { const k = Math.round((day0(t) - day0(now)) / DAY), d = new Date(t); return k === 0 ? 'Today' : k === 1 ? 'Tomorrow' : k === -1 ? 'Yesterday' : k > 1 && k < 7 ? WD[d.getDay()] : `${d.getDate()} ${MO[d.getMonth()]}`; };
const shortDate = (t, label) => { const d = new Date(t), wd = WD[d.getDay()].slice(0, 3); return /^(?:Today|Tomorrow|Yesterday)$/.test(label) ? `${wd} ${d.getDate()}` : WD.includes(label) ? `${d.getDate()} ${MO[d.getMonth()].slice(0, 3)}` : wd; };
const gapLabel = (afterKey, count) => { const w = n => WD[new Date(afterKey + n * DAY).getDay()].slice(0, 3); return count === 1 ? `${w(1)} free` : count === 2 ? `${w(1)} \u2013 ${w(2)} free` : `${count} free days`; };
/** Groups multi-day calendar items into day columns with free-day gap metadata between non-consecutive days. */
function groupDays(items) {
  const byDay = new Map();
  for (const item of items) {
    const key = item.dayKey;
    if (!byDay.has(key)) byDay.set(key, { key, day: item.day, shortDate: item.shortDate || '', next: false, over: true, items: [], gapBefore: null });
    const col = byDay.get(key);
    col.items.push(item);
    if (item.next) col.next = true;
    if (!item.over) col.over = false;
  }
  const cols = [...byDay.values()];
  for (let i = 1; i < cols.length; i++) {
    const gap = Math.round((cols[i].key - cols[i - 1].key) / DAY) - 1;
    if (gap > 0) cols[i].gapBefore = { count: gap, label: gapLabel(cols[i - 1].key, gap) };
  }
  return cols;
}
const span = ms => { const m = Math.max(1, Math.round(ms / 6e4)); return m < 60 ? `${m} minute${m === 1 ? '' : 's'}` : m < 1440 ? `${Math.floor(m / 60)} hour${m < 120 ? '' : 's'}${m % 60 && m < 360 ? ` ${m % 60} min` : ''}` : `${Math.round(m / 1440)} day${m < 2160 ? '' : 's'}`; };
const inferRange = name => { const s = String(name || '').toLowerCase(); return /^today\b|^this (?:morning|afternoon|evening)|^tonight\b/.test(s) ? 'today' : /30 days|month/.test(s) ? '30d' : /7 days|week/.test(s) ? '7d' : null; };
/** l: { at, end, day, text, _ev?, canRemove? } from the agenda */
function calendar(name, l, now, many = false, opt = {}) {
  const n = +now, items = l.slice(0, 24).map((x, id) => { const over = (x.end || x.at) < n && !(x.day && x.end > n), on = !x.day && x.at <= n && x.end > n, day = dayName(x.at, now), canRemove = !!(x.canRemove || (x._ev && x._ev.file && x._ev.uid)); return { id, big: x.day ? 'All day' : hm(x.at), small: x.day ? '' : x.end && x.end - x.at > 6e4 && day0(x.end) === day0(x.at) ? `until ${hm(x.end)}` : '', day, dayKey: day0(x.at), shortDate: shortDate(x.at, day), title: cap(x.text), note: over ? 'over' : on ? `now, ${span(x.end - n)} left` : !x.day && x.at - n < 12 * 36e5 && x.at > n ? `in ${span(x.at - n)}` : '', over, now: on, at: x.day ? null : x.at, ...(canRemove ? { canRemove: true } : {}) }; });
  const next = items.find(i => !i.over); if (next) next.next = true; const one = new Set(items.map(i => i.dayKey)).size <= 1, days = many && !one && items.length > 0;
  const range = opt?.range !== undefined ? opt.range : inferRange(name);
  return { kind: 'cal', title: cap(name), sub: items.length ? `${items.length} ${items.length === 1 ? 'thing' : 'things'}` : 'Nothing scheduled', days, ...(range ? { range } : {}), ...(days ? { dayCols: groupDays(items) } : {}), items };
}
/** l: { from, subject, at }; ago: says how old */
const mails = (name, l, ago, now) => ({ kind: 'mail', title: cap(name), sub: `${l.length} ${l.length === 1 ? 'email' : 'emails'}`, days: false, items: l.slice(0, 24).map((m, id) => { const day = dayName(m.at, now); return { id, big: m.from || 'Somebody', small: '', day, dayKey: day0(m.at), time: hm(m.at), title: m.subject || '(no subject)', note: cap(ago(m.at)), at: m.at, next: id === 0 }; }) });
const example = now => { const d = day0(now), T = h => d + h * 36e5; return { ...calendar('An example', [{ at: T(9), end: T(9.5), text: 'Breakfast with the ducks' }, { at: T(13), end: T(14), text: 'Tea at the lighthouse' }, { at: T(18.25), end: T(20), text: 'Choir of whales' }], new Date(T(12.5))), sub: 'nothing real' }; };
const PER = { cards: 4, line: 6, one: 1, combo: 4 };
/** How large the window must be */
const size = (look, v) => {
  if (v.kind === 'quiz') return { width: 640, height: v.opts ? 352 : 316 };
  if (look === 'one') return { width: 560, height: 268 };
  if (look === 'line') return { width: 900, height: 340 };
  if (v.kind === 'mail') return { width: 880, height: 420 };
  if (v.kind === 'cal' && v.days && v.dayCols?.length) {
    const p = PER[look] || 4, vis = v.dayCols.slice(0, p), cols = Math.max(2, vis.length), gaps = vis.slice(1).filter(d => d.gapBefore).length, maxEv = Math.max(1, ...v.dayCols.map(d => d.items.length)), extraH = Math.min(2, maxEv - 1) * 62;
    return { width: 48 + cols * 218 + gaps * 94, height: (look === 'combo' ? 316 : 264) + extraH + (v.dayCols.length > p ? 42 : 0) };
  }
  return look === 'combo' ? { width: 48 + Math.max(2, Math.min(4, v.items.length)) * 218, height: (v.days ? 304 : 284) + (v.items.length > PER.combo ? 42 : 0) } : { width: 48 + Math.max(2, Math.min(4, v.items.length)) * 218, height: (v.days ? 252 : 228) + (v.items.length > PER.cards ? 42 : 0) };
};
/** In the middle of the screen, but never over Alfred himself: then under him, over him or beside him. a: the screen, r: his ring { x, y, R } */
function place(s, a, r = null) {
  const w = Math.min(s.width, a.width - 20), h = Math.min(s.height, a.height - 20), mid = { x: Math.round(a.x + (a.width - w) / 2), y: Math.round(a.y + (a.height - h) / 2), width: w, height: h }; if (!r) return mid;
  const G = 14, hit = b => b.x < r.x + r.R + G && b.x + b.width > r.x - r.R - G && b.y < r.y + r.R + G && b.y + b.height > r.y - r.R - G, inside = b => b.x >= a.x && b.y >= a.y && b.x + b.width <= a.x + a.width && b.y + b.height <= a.y + a.height; if (!hit(mid)) return mid;
  const c = [{ ...mid, y: Math.ceil(r.y + r.R + G) }, { ...mid, y: Math.floor(r.y - r.R - G - h) }, { ...mid, x: Math.ceil(r.x + r.R + G) }, { ...mid, x: Math.floor(r.x - r.R - G - w) }].filter(b => inside(b) && !hit(b)).sort((p, q) => Math.hypot(p.x - mid.x, p.y - mid.y) - Math.hypot(q.x - mid.x, q.y - mid.y)); return c[0] || mid;
}
/** Long enough to read, and longer for more */
const stay = v => Math.min(40, 11 + (v?.items?.length || 0) * 2.5) * 1000;
const flat = s => String(s).toLowerCase().replace(/\u2019/g, "'").replace(/[^a-z' ]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^(?:(?:okay|ok|alfred|please|now|and|thanks|thank you|can you|could you) )+/, '').replace(/ (?:please|now|alfred|thanks|thank you)$/, '');
/** Short words while it is open: { op: 'shut' | 'step' | 'keep', by? } or null */
function talk(t, v) {
  const q = flat(t), W = '(?:it|that|this|the (?:small |little )?(?:pop ?up|window|box|card)|this (?:pop ?up|window|box))';
  if (new RegExp(`^(?:close|hide|shut|remove|dismiss|put away|get rid of) ${W}(?: down| away)?$|^(?:put|take) ${W} away$|^(?:close|got it|i (?:have )?(?:seen|read) (?:it|that|them)|that's (?:all|enough))$`).test(q)) return { op: 'shut', quiet: /^(?:got|i |that's)/.test(q) };
  if (new RegExp(`^(?:leave|keep) ${W}(?: open| there| up| on)?$|^(?:don't|do not) (?:close|hide) ${W}$|^(?:hold on|not so fast|wait|i'm (?:still )?reading)$`).test(q)) return { op: 'keep' };
  if (v?.items?.length > 1) { if (/^(?:next|the next|next one|the next one|go on|more|show more|what else|and then|after that|then|forward|next page)$/.test(q)) return { op: 'step', by: 1 }; if (/^(?:back|go back|previous|the previous one|previous one|the one before|the last one|before that)$/.test(q)) return { op: 'step', by: -1 }; }
  return null;
}
module.exports = { calendar, mails, example, size, place, stay, talk, PER, dayName, shortDate, groupDays, span };
