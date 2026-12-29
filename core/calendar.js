'use strict';
// Reads calendar files (.ics) on this PC. It only reads: nothing in them is ever changed.
const fs = require('fs'), path = require('path'), DAY = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const text = s => s.replace(/\\n/gi, ' ').replace(/\\([,;\\])/g, '$1').trim();
// A time in another time zone, as a moment on this PC. Repeats keep the clock of their own zone, also when summer time starts.
const zones = new Map(), HERE = Intl.DateTimeFormat().resolvedOptions().timeZone;
function clockIn(z) { if (!zones.has(z)) { let f = null; try { f = new Intl.DateTimeFormat('en-GB', { timeZone: z, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }); } catch { /* a name Windows made up: treated as the time on this PC */ } zones.set(z, f); } return zones.get(z); }
function moment(z, y, mo, d, h = 0, mi = 0) {
  if (z === 'UTC') return new Date(Date.UTC(y, mo, d, h, mi)); const f = z && z !== HERE ? clockIn(z) : null; if (!f) return new Date(y, mo, d, h, mi);
  const want = Date.UTC(y, mo, d, h, mi); let t = want; for (let k = 0; k < 2; k++) { const o = Object.fromEntries(f.formatToParts(new Date(t)).map(x => [x.type, +x.value])); t += want - Date.UTC(o.year, o.month - 1, o.day, o.hour, o.minute); } return new Date(t);
}
/** 20270104T173000, 20270104T173000Z or 20270104, and the zone from TZID when there is one */
function when(v, tz) { const m = String(v).match(/^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)?(Z)?)?$/); if (!m) return null; const w = [+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0)], zone = m[7] ? 'UTC' : m[4] ? tz || '' : ''; return { at: moment(zone, ...w), day: !m[4], w, zone }; }
function read(ics) {
  const out = []; let e = null, skip = 0;
  for (const l of ics.replace(/\r?\n[ \t]/g, '').split(/\r?\n/)) {
    const m = l.match(/^([A-Z-]+)((?:;(?:"[^"]*"|[^:"])*)?):(.*)$/i); if (!m) continue; const [, k, more, v] = m, K = k.toUpperCase(), tz = more.match(/;TZID="?([^";]+)/i)?.[1];
    if (K === 'BEGIN') { if (v === 'VEVENT') e = { title: '', no: [] }; else if (e) skip++; continue; } if (K === 'END') { if (v === 'VEVENT') { if (e?.start) out.push(e); e = null; skip = 0; } else if (e && skip) skip--; continue; } if (!e || skip) continue;
    if (K === 'SUMMARY') e.title = text(v).slice(0, 120); else if (K === 'LOCATION') e.where = text(v).slice(0, 120); else if (K === 'STATUS') e.status = v; else if (K === 'UID') e.uid = v; else if (K === 'DTSTART') { const w = when(v, tz); if (w) { e.start = w.at; e.day = w.day; e.w = w.w; e.zone = w.zone; } } else if (K === 'DTEND') { const w = when(v, tz); if (w) e.end = w.at; } else if (K === 'EXDATE') e.no.push(...v.split(',').map(x => when(x, tz)).filter(Boolean).map(x => +x.at)); else if (K === 'RECURRENCE-ID') { const w = when(v, tz); if (w) e.instead = +w.at; } else if (K === 'RRULE') e.rule = Object.fromEntries(v.split(';').map(x => x.split('=')));
  }
  for (const x of out) { x.end ||= x.day ? new Date(x.w[0], x.w[1], x.w[2] + 1) : new Date(+x.start); if (!x.day && x.end - x.start >= 864e5 - 36e5 && !x.start.getHours() && !x.start.getMinutes() && !x.end.getHours() && !x.end.getMinutes()) x.day = true; }
  // a cancelled or moved date of a repeating event is taken out of the row
  for (const x of out) if (x.instead) out.filter(y => y.uid === x.uid && y.rule).forEach(y => y.no.push(x.instead)); return out.filter(x => x.status !== 'CANCELLED');
}
/** The end that belongs to one start. Whole days are counted on the calendar, because a day can have 23 or 25 hours. */
const ends = (e, s) => e.day ? new Date(s.getFullYear(), s.getMonth(), s.getDate() + Math.max(1, Math.round((e.end - e.start) / 864e5))) : new Date(+s + (e.end - e.start));
/** The days of one month that a rule means, in order */
function daysOf(r, y, m, usual) {
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate(), first = new Date(Date.UTC(y, m, 1)).getUTCDay(); let l = Array.from({ length: last }, (_, i) => i + 1);
  if (r.BYMONTHDAY) { const w = r.BYMONTHDAY.split(',').map(x => +x < 0 ? last + 1 + +x : +x); l = l.filter(d => w.includes(d)); }
  if (r.BYDAY) { const w = r.BYDAY.split(',').map(x => x.match(/^([+-]?\d+)?([A-Z]{2})$/)).filter(Boolean); l = l.filter(d => w.some(([, n, k]) => (first + d - 1) % 7 === DAY.indexOf(k) && (!n || (+n > 0 ? Math.ceil(d / 7) === +n : Math.ceil((last - d + 1) / 7) === -n)))); }
  if (!r.BYMONTHDAY && !r.BYDAY) l = l.filter(d => d === usual); if (r.BYSETPOS) { const n = l.length, w = r.BYSETPOS.split(',').map(x => +x < 0 ? n + +x : +x - 1); l = l.filter((_, i) => w.includes(i)); } return l;
}
/** Every time an event happens between two moments */
function times(e, from, to) {
  const hit = s => Math.max(+ends(e, s), +s + 1) > +from && +s < +to && !e.no.includes(+s), res = []; if (!e.rule) return hit(e.start) ? [e.start] : [];
  const r = e.rule, step = Math.max(1, +r.INTERVAL || 1), until = r.UNTIL ? +when(r.UNTIL)?.at + (r.UNTIL.length === 8 ? 864e5 - 1 : 0) : Infinity, most = +r.COUNT || Infinity, s = e.start, [Y, M, D, h, mi] = e.w, on = (y, m, d) => moment(e.zone, y, m, d, h, mi), dow = new Date(Date.UTC(Y, M, D)).getUTCDay(), months = r.BYMONTH ? r.BYMONTH.split(',').map(x => x - 1) : null; let n = 0;
  const far = len => Math.max(0, Math.floor((+from - +s - (+e.end - +s)) / (len * step)) - 2); // an old series starts near the days he asks about
  const add = d => { if (d < s) return true; if (+d > until || n >= most || +d >= +to) return false; n++; if (hit(d)) res.push(d); return true; };
  if (r.FREQ === 'DAILY') { const w = r.BYDAY?.split(',').map(x => DAY.indexOf(x.slice(-2))); for (let i = r.COUNT ? 0 : far(864e5), z = i + 20000; i < z; i++) { const x = new Date(Date.UTC(Y, M, D + i * step)); if ((!w || w.includes(x.getUTCDay())) && (!months || months.includes(x.getUTCMonth())) && !add(on(Y, M, D + i * step))) break; if (+x > +to + 2 * 864e5) break; } }
  else if (r.FREQ === 'WEEKLY') { const days = (r.BYDAY ? r.BYDAY.split(',').map(x => DAY.indexOf(x.slice(-2))) : [dow]).map(d => (d + 6) % 7).sort((a, b) => a - b), mon = D - (dow + 6) % 7; let go = true; for (let w = r.COUNT ? 0 : far(6048e5) * step, z = w + 5000; go && w < z; w += step) for (const d of days) if (!(go = add(on(Y, M, mon + w * 7 + d)))) break; }
  else if (r.FREQ === 'MONTHLY' || r.FREQ === 'YEARLY') { const year = r.FREQ === 'YEARLY'; let go = true; for (let i = 0; go && i < 1200; i++) { const y = year ? Y + i * step : Y + Math.floor((M + i * step) / 12), l = year ? months || [M] : [(M + i * step) % 12]; if (+new Date(y, l[0], 1) > +to + 32 * 864e5) break; for (const m of l) if (go && (year || !months || months.includes(m))) for (const d of daysOf(r, y, m, D)) if (!(go = add(on(y, m, d)))) break; } }
  else if (hit(s)) res.push(s);
  return res;
}
class Calendar {
  constructor(dirs = []) { this.dirs = dirs.filter(Boolean); this.seen = new Map(); }
  files() { return this.dirs.flatMap(d => { try { return fs.readdirSync(d).filter(f => /\.ics$/i.test(f)).map(f => path.join(d, f)); } catch { return []; } }); }
  get there() { return this.files().length > 0; }
  all() { return this.files().flatMap(f => { try { const t = fs.statSync(f).mtimeMs, c = this.seen.get(f); if (c?.t === t) return c.l; const l = read(fs.readFileSync(f, 'utf8')).map(e => ({ ...e, file: f })); this.seen.set(f, { t, l }); return l; } catch { return []; } }); }
  /** One event that stands in two calendars is shown once; the other places are kept in "also" */
  between(from, to) { const k = new Map(); return this.all().flatMap(e => times(e, from, to).map(s => ({ title: e.title || 'Something without a name', start: s, end: ends(e, s), day: !!e.day, where: e.where, uid: e.uid, file: e.file, repeats: !!e.rule || !!e.instead, instead: e.instead ?? null }))).sort((a, b) => a.start - b.start).filter(e => { const id = e.title.toLowerCase() + +e.start, was = k.get(id); if (was) { (was.also ||= []).push(e); return false; } k.set(id, e); return true; }); }
}
module.exports = { Calendar, read, times };
