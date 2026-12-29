'use strict';
// What is still coming today, for the desktop: few things, the next one first. Plain code, no AI.
const cap = s => s ? s[0].toUpperCase() + s.slice(1) : s, hm = d => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
/** events: from the calendar { title, start, end, day }. reminders: { text, at, kind }. jobs: open to-dos { text, day } */
function today({ now, events = [], reminders = [], jobs = [] }) {
  const d0 = new Date(now.getFullYear(), now.getMonth(), now.getDate()), d1 = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1), iso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`, seen = new Set(), L = [], all = [];
  for (const e of events) { if (e.start >= d1 || (e.end || e.start) < d0) continue; if (e.day) { all.push(cap(e.title)); continue; } L.push({ at: +e.start, end: +(e.end || e.start), text: cap(e.title), cal: true }); }
  for (const r of reminders) if (r.kind !== 'timer' && !(r.event && events.length) && r.at >= +d0 && r.at < +d1) L.push({ at: +r.at, end: +r.at, text: cap(r.text.replace(/ at \d\d:\d\d$/, '')), cal: false });
  const l = L.sort((a, b) => a.at - b.at || b.cal - a.cal).filter(x => { const k = x.text.toLowerCase() + x.at; return !seen.has(k) && seen.add(k); }), row = x => x && { time: hm(new Date(x.at)), text: x.text, cal: x.cal };
  const next = l.filter(x => x.at > +now || x.end > +now), past = l.filter(x => !next.includes(x)), first = row(next[0]); if (first && next[0].at <= +now) first.time = 'Now';
  const todo = jobs.filter(j => !j.done && (!j.day || j.day <= iso)).map(j => j.text);
  const top = all.length ? { time: 'Today', text: all[0] + (all.length > 1 ? `, and ${all.length - 1} more` : ''), cal: true } : past.length ? { ...row(past.at(-1)), over: true } : null;
  if (!l.length && !all.length && !todo.length) return null;
  return { top, next: first || null, then: row(next[1]) || null, more: Math.max(0, next.length - 2), clear: !next.length && !!l.length, todo: todo.slice(0, 3), todoMore: Math.max(0, todo.length - 3) };
}
module.exports = { today };
