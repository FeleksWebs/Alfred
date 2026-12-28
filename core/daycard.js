'use strict';
// What stands in the pop-up "Your day": the bar, the appointments that hang from it and the free time. Plain code, no AI.
const p2 = n => String(n).padStart(2, '0'), hm = d => `${p2(d.getHours())}:${p2(d.getMinutes())}`, cap = s => s ? s[0].toUpperCase() + s.slice(1) : s, H = 36e5;
const long = ms => { const m = Math.round(ms / 6e4), h = Math.floor(m / 60), r = m % 60; return h ? `${h}h${r ? ` ${r}m` : ''}` : `${r} min`; };
/** events and later from the calendar { title, start, end, day }; reminders { text, at, kind } */
function dayCard({ now, events = [], reminders = [], later = [], most = 4 }) {
  const d0 = new Date(now.getFullYear(), now.getMonth(), now.getDate()), d1 = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1), seen = new Set(), all = [], L = [];
  for (const e of events) { if (e.start >= d1 || (e.end || e.start) <= d0 && +e.start < +d0) continue; if (e.day) all.push(cap(e.title)); else L.push({ a: Math.max(+e.start, +d0), b: Math.min(+(e.end || e.start), +d1), title: cap(e.title), kind: 'event' }); }
  for (const r of reminders) if (r.kind !== 'timer' && r.at >= +d0 && r.at < +d1) L.push({ a: r.at, b: r.at, title: cap(r.text.replace(/ at \d\d:\d\d$/, '')), kind: 'reminder' });
  L.sort((x, y) => x.a - y.a || y.b - x.b); const l = L.filter(x => { const k = x.title.toLowerCase() + x.a; return !seen.has(k) && seen.add(k); }), t = +now, hour = x => (x - d0) / H;
  const from = Math.max(0, Math.min(8, ...l.map(x => Math.floor(hour(x.a))), Math.floor(hour(t)))), to = Math.min(24, Math.max(20, ...l.map(x => Math.ceil(hour(Math.max(x.b, x.a + 6e5)))), Math.ceil(hour(t) + .01))), span = to - from, at = x => Math.round(Math.max(0, Math.min(100, (hour(x) - from) / span * 100)) * 100) / 100;
  const next = l.find(x => x.a > t), run = l.filter(x => x.a <= t && x.b > t).at(-1) || null; let end = t;
  const items = l.map((x, id) => { const over = Math.max(x.b, x.a) < t, live = x.a <= t && x.b > t, gap = x.a - end, free = over ? 'Over' : live ? `Until ${hm(new Date(x.b))}` : gap >= 6e4 ? `${long(gap)} free before` : x.a > t ? 'Right after' : 'Now'; if (!over) end = Math.max(end, x.b); return { id, time: x.b > x.a ? `${hm(new Date(x.a))} \u2013 ${hm(new Date(x.b))}` : hm(new Date(x.a)), title: x.title, free: x.kind === 'reminder' ? `Reminder${over ? ', over' : ''}` : free, left: at(x.a), width: Math.max(.8, Math.round((at(x.b) - at(x.a)) * 100) / 100), anchor: Math.round((at(x.a) + at(Math.max(x.b, x.a))) / 2 * 100) / 100, next: x === next && !run || live, over }; });
  // when there are too many, what is still coming goes first
  const keep = new Set([...items.filter(i => !i.over).slice(0, most), ...items.filter(i => i.over).reverse()].slice(0, most)), step = span <= 13 ? 2 : span <= 18 ? 3 : 4, hours = []; for (let h = from; h <= to; h += step) hours.push({ at: Math.round((h - from) / span * 1e4) / 100, text: `${p2(h)}:00` });
  const tom = later.filter(e => +(e.end || e.start) > +d1).sort((a, b) => b.day - a.day || a.start - b.start)[0], short = s => s.length > 24 ? s.slice(0, 23).trimEnd() + '\u2026' : s;
  return { date: now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }), clock: hm(now), badge: run ? `${short(run.title)} until ${hm(new Date(run.b))}` : next ? `${long(next.a - t)} free until ${short(next.title)}` : l.length ? 'Nothing more today' : 'Nothing planned', free: !run && next ? { left: at(t), width: Math.round((at(next.a) - at(t)) * 100) / 100 } : null, now: at(t), hours, bars: items.map(({ id, left, width, next, over, time, title }) => ({ id, left, width, next, over, tip: `${time} ${title}` })), items: items.filter(i => keep.has(i)), more: items.length - keep.size, count: items.length, all, tomorrow: tom ? `${tom.day ? '' : hm(tom.start) + ' '}${cap(tom.title)}` : null };
}
/** One sentence to say aloud */
function sayDay(c) { const n = c.items.filter(i => !i.over).length + c.more; return n ? `Here is your day, {sir}. ${n === 1 ? 'One thing is' : `${n} things are`} still to come. ${c.badge.replace(/\u2026$/, '')}.` : 'Here is your day, {sir}. Nothing more is planned today.'; }
module.exports = { dayCard, sayDay, long };
