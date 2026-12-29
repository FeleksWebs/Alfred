'use strict';
// Notices habits by plain counting, no AI: programs, what he is asked, music, calendar routines and working times. Everything stays on this PC.
// A habit only becomes a memory after a yes. After ten yes answers in a row for one kind he asks once whether he may save that kind himself.
const DAY = 864e5, KINDS = { apps: 'the programs you open', asks: 'what you ask me', music: 'the music you play', calendar: 'your calendar routines', work: 'how you work', mood: 'your mood', style: 'how you like my answers', tasks: 'how you get your jobs done' };
// he may keep these himself and says so each time; the user can say: forget that
const OWN = new Set(['mood', 'style', 'tasks']), LEARN = require('./learn');
const WEEK = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'], iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, mins = d => d.getHours() * 60 + d.getMinutes(), hm = m => `${Math.floor(m / 60) % 24}:${String(m % 60).padStart(2, '0')}`, half = m => Math.round(m / 30) * 30;
// always his own yes, never saved by itself
const CAREFUL = /\b(?:doctor|dentist|hospital|clinic|therap\w*|medic\w*|pill|tablet|blood|scan|bank\w*|loan|mortgage|rent|salary|wage|tax|invoice|bill|debt|court|police|solicitor|lawyer|church|mosque|temple|union)\b/i, PERSON = /\bwith [A-Z]\w+/;
const NAMES = { __proto__: null, code: 'Visual Studio Code', winword: 'Word', excel: 'Excel', powerpnt: 'PowerPoint', outlook: 'Outlook', msedge: 'Edge', chrome: 'Chrome', firefox: 'Firefox', vlc: 'VLC', spotify: 'Spotify', steam: 'Steam', steamwebhelper: 'Steam', discord: 'Discord', thunderbird: 'Thunderbird', notepad: 'Notepad', calculatorapp: 'Calculator', antigravity: 'Antigravity', claude: 'Claude', photoshop: 'Photoshop', obs64: 'OBS', whatsapp: 'WhatsApp', telegram: 'Telegram', ms_teams: 'Teams', 'ms-teams': 'Teams', acrobat: 'Acrobat', wt: 'Terminal', windowsterminal: 'Terminal' };
const SYSTEM = /^(?:alfred|electron|explorer|searchhost|searchui|searchapp|shellexperiencehost|startmenuexperiencehost|applicationframehost|textinputhost|lockapp|systemsettings|taskmgr|dwm|csrss|svchost|rundll32|conhost|cmd|powershell|pwsh|consent|widgets|nvidia\w*|nvcontainer|gamebar\w*|snippingtool|screenclippinghost|setup\w*|update\w*|uninstall\w*|installer\w*|msiexec|dllhost|sihost|runtimebroker|crashpad\w*)$/i;
/** "C:\...\Code.exe" -> "Visual Studio Code"; null for parts of Windows */
const appName = p => { const b = String(p || '').replace(/^.*[\\/]/, '').replace(/\.exe$/i, ''); if (!b || SYSTEM.test(b)) return null; const n = NAMES[b.toLowerCase()]; if (n) return n; const s = b.replace(/[_-]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/\s*(?:x?64|win32|x86|shipping)$/i, '').trim(); return s ? s[0].toUpperCase() + s.slice(1) : null; };
/** "Artist - Song" in the title of the music program -> the artist. While nothing plays the title is only its own name. */
const artist = t => { const m = String(t || '').match(/^(.{1,60}?) [-\u2013] .+$/); return m && !/^spotify/i.test(m[1]) && !/^(?:advertisement|werbung)$/i.test(m[1]) ? m[1].trim() : null; };
const ASKS = [[/\b(?:my day|what(?:'s| is) on today|today's plan)\b/i, 'your day'], [/\b(?:e-?mails?|inbox|mail)\b/i, 'your emails'], [/\b(?:to-?do|my list|my jobs|my tasks|what do i (?:need|have) to do)\b/i, 'your to-do list'], [/\b(?:reminders?)\b/i, 'your reminders'], [/\b(?:calendar|tomorrow|this week|schedule)\b/i, 'your calendar'], [/\bshopping list\b/i, 'the shopping list'], [/\b(?:korean|practice|practise)\b/i, 'practice'], [/\btimer\b/i, 'a timer'], [/\bjoke\b/i, 'a joke'], [/\b(?:summar\w+)\b/i, 'a summary']];
const askName = t => /^(?:add|put|remind|delete|remove|cancel|move|set (?:a )?reminder)\b/i.test(t) ? null : ASKS.find(x => x[0].test(t))?.[1] || null;
/** Is there one time of day around which most of them fall? -> minutes or null */
function around(l, wide = 50) { if (l.length < 4) return null; const s = [...l].sort((a, b) => a - b), mid = s[s.length >> 1]; return s.filter(m => Math.abs(m - mid) <= wide).length >= l.length * .7 ? mid : null; }
class Habits {
  constructor(store, now = () => new Date()) { this.store = store; this.now = now; const d = store.load('habits', {}); this.d = { seen: {}, asked: {}, trust: {}, may: {}, last: '', ...d }; this.dirty = false; }
  save() { this.dirty = false; this.store.save('habits', this.d); }
  /** One sighting. Per day only the first time and a number are kept. */
  note(kind, key, { add = 1 } = {}) {
    if (!key || !KINDS[kind]) return; key = String(key).slice(0, 60); const n = this.now(), day = iso(n), K = this.d.seen[kind] ||= {}, l = K[key] ||= []; let e = l.at(-1); if (!e || e[0] !== day) l.push(e = [day, mins(n), 0, mins(n)]); e[2] += add; e[3] = mins(n);
    const old = iso(new Date(+n - 35 * DAY)); while (l.length && l[0][0] < old) l.shift(); const keys = Object.keys(K); if (keys.length > 150) for (const k of keys.sort((a, b) => (K[a].at(-1)?.[0] || '') < (K[b].at(-1)?.[0] || '') ? -1 : 1).slice(0, 30)) if (k !== key) delete K[k]; this.dirty = true;
  }
  days(kind, key, back = 21) { const from = iso(new Date(+this.now() - back * DAY)); return (this.d.seen[kind]?.[key] || []).filter(e => e[0] > from); }
  /** Everything that is sure enough. events: single calendar events { title, start, day } of the last weeks */
  found(events = [], jobs = []) {
    const out = [], add = (kind, key, text) => out.push({ id: `${kind}:${key}`, kind, text, careful: CAREFUL.test(text) || PERSON.test(text) }), S = k => Object.keys(this.d.seen[k] || {});
    for (const k of S('apps')) { const l = this.days('apps', k), a = around(l.map(e => e[1])); if (l.length >= 5 && a !== null) add('apps', k, `You often open ${k} around ${hm(half(a))}`); else if (l.length >= 10) add('apps', k, `You use ${k} on most days`); }
    for (const k of S('asks')) { const l = this.days('asks', k), a = around(l.map(e => e[1])); if (l.length >= 5 && a !== null) add('asks', k, `You often ask me for ${k} around ${hm(half(a))}`); else if (l.length >= 9) add('asks', k, `You ask me for ${k} on most days`); }
    for (const k of S('music')) if (this.days('music', k, 30).length >= 4) add('music', k, `You often listen to ${k}`);
    const start = this.days('work', 'pc'), a = around(start.map(e => e[1])); if (start.length >= 6 && a !== null) add('work', 'start', `You usually start at the PC around ${hm(half(a))}`); const z = around(start.map(e => e[3])); if (start.length >= 6 && z !== null && z - (a ?? 0) > 180) add('work', 'end', `You usually finish at the PC around ${hm(half(z))}`);
    const top = S('work').filter(k => k.startsWith('in ')).map(k => [this.days('work', k).reduce((n, e) => n + e[2], 0), this.days('work', k).length, k.slice(3)]).sort((x, y) => y[0] - x[0])[0]; if (top && top[0] >= 600 && top[1] >= 5) add('work', 'in', `You work most of the time in ${top[2]}`);
    const T = new Map(); for (const e of events) { if (e.day || !e.title) continue; const d = new Date(e.start), k = `${e.title.toLowerCase()}|${d.getDay()}`; (T.get(k) || T.set(k, { t: e.title, w: d.getDay(), l: new Map() }).get(k)).l.set(iso(d), mins(d)); }
    for (const [k, x] of T) if (x.l.size >= 3) { const m = around([...x.l.values(), ...x.l.values()], 60); add('calendar', k, `You have ${x.t} on ${WEEK[x.w]}${m === null ? '' : ` around ${hm(m)}`}`); }
    return [...out, ...LEARN.found((k, x, b) => this.days(k, x, b), S, jobs, this.now())];
  }
  /** One question a day at most, never twice about the same thing. known: is it in the memories already? */
  next(events = [], known = () => false, on = () => true, jobs = []) {
    const day = iso(this.now()); if (this.d.last === day) return null; const h = this.found(on('calendar') ? events : [], jobs).find(x => on(x.kind) && !this.d.asked[x.id] && !known(x.text)); if (!h) return null;
    return { ...h, self: (OWN.has(h.kind) ? this.d.may[h.kind] !== false : !!this.d.may[h.kind]) && !h.careful };
  }
  asked(h) { this.d.last = iso(this.now()); this.d.asked[h.id] = { at: +this.now(), text: h.text }; this.save(); }
  /** His answer. -> 'may' when it is time to ask whether he may save this kind himself */
  answer(id, yes) { const a = this.d.asked[id] ||= {}, kind = id.split(':')[0]; a.yes = yes; const n = this.d.trust[kind] = yes ? (this.d.trust[kind] || 0) + 1 : 0; this.save(); return yes && n === 10 && !this.d.may[kind] ? 'may' : null; }
  allow(kind, yes) { this.d.may[kind] = yes; if (!yes) this.d.trust[kind] = 0; this.save(); }
  /** A memory he made himself was thrown away: he asks again for that kind */
  lost(kind) { this.allow(kind, false); }
  /** The last days of a mood, in words */
  mood(back) { return LEARN.week((k, x, b) => this.days(k, x, b), k => Object.keys(this.d.seen[k] || {}), back); }
  drop(kind) { delete this.d.seen[kind]; for (const id of Object.keys(this.d.asked)) if (id.startsWith(kind + ':')) delete this.d.asked[id]; this.save(); }
  wipe() { this.d = { seen: {}, asked: {}, trust: {}, may: {}, last: '' }; this.save(); }
  /** What he has seen so far, in words */
  tell(on = () => true) {
    const l = [], few = (kind, say, n = 3) => { if (!on(kind)) return; const t = Object.keys(this.d.seen[kind] || {}).map(k => [this.days(kind, k, 30).length, k]).filter(x => x[0] && !(kind === 'work')).sort((a, b) => b[0] - a[0]).slice(0, n); if (t.length) l.push(`${say} ${t.map(([c, k]) => `${k} on ${c} ${c === 1 ? 'day' : 'days'}`).join(', ')}.`); };
    few('apps', 'Programs:'); few('music', 'Music:'); few('asks', 'You asked for'); const w = on('work') ? this.days('work', 'pc').length : 0; if (w) l.push(`I saw you at the PC on ${w} ${w === 1 ? 'day' : 'days'}.`);
    return l.length ? `So far, {sir}: ${l.join(' ')} When I am sure about a habit, I shall ask before I remember it.` : 'Not much yet, {sir}. I count for a few days first, and I ask before I remember anything.';
  }
}
const flat = s => String(s).toLowerCase().replace(/\u2019/g, "'").replace(/[^a-z' ]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^(?:(?:okay|ok|alfred|please|now|so|can you|could you|i want you to|i'd like you to) )+/, '').replace(/ (?:please|now|alfred)$/, '');
const which = q => /\b(?:music|songs?|spotify|listen\w*)\b/.test(q) ? 'music' : /\b(?:programs?|programmes?|apps?|open|browser|videos?|games?)\b/.test(q) ? 'apps' : /\b(?:calendar|events?)\b/.test(q) ? 'calendar' : /\b(?:ask\w*|questions?)\b/.test(q) ? 'asks' : /\b(?:work\w*)\b/.test(q) ? 'work' : null;
/** "What have you noticed about me?", "Stop noticing my music" -> { op, kind } or null */
function talk(t) {
  const q = flat(t).replace(/^(?:(?:um|uh|er|hmm|hey|right|please|so basically|basically|i want you to|i want to (?:see|know)|well|actually|yeah|oh|let's see) )+/, '').replace(/^(?:can|could) you /, '').replace(/^i (?:do not|don't) want you (?:to )?/, 'stop ').replace(/ so (?:turn|switch) (?:that|it) off$/, '').replace(/^stop (watch|track|notice|learn|count)\b/, 'stop $1ing'); if (!q || q.split(' ').length > 16 || /\b(?:korean|french|spanish|guitar|chess|remind|reminder|calendar event)\b/.test(q)) return null;
  const N = /\b(?:notic(?:e|ed|ing)|learn(?:ed|ing|t)?|spot(?:ted|ting)?|watch(?:ed|ing)?|track(?:ed|ing)?|observ(?:e|ed|ing)|pick(?:ed|ing)? up|logg(?:ed|ing)|keep(?:ing)? (?:an eye|track)|pay(?:ing)? attention|count(?:ed|ing)?|collect(?:ed|ing)?|seen)\b/, H = /\b(?:habits?|routines?|patterns)\b/, ME = /\b(?:me|my|mine|i)\b/, OBJ = /\b(?:about me|(?:from|on|of) me|me|my \w+|(?:what|which)(?: \w+){0,2} i\b|as i\b|how i\b|(?:when|how often|every time) i\b|habits?|routines?|patterns)\b/, you = /\byou\b|\byou've\b/;
  const n = N.test(q), h = H.test(q); if (!n && !h) return null; const kind = which(q);
  if (/^(?:forget|delete|wipe|clear|reset|erase|remove|throw away|get rid of)\b/.test(q)) return h && !/\b(?:to-?do|list|reminders?)\b/.test(q) || n && you.test(q) ? { op: 'wipe' } : null;
  if (/^(?:please )?(?:stop|quit|don't|do not|never|no more)\b|^(?:turn|switch) off\b|^(?:turn|switch) .+ off$/.test(q)) return (n || h && !/^(?:stop|quit)\b.*\bmy\b.*\bhabit$/.test(q)) && OBJ.test(q) && !/\b(?:film|tv|telly|the news)\b/.test(q) || /^(?:stop|quit) (?:noticing|counting|learning)$/.test(q) ? { op: 'off', kind } : null;
  if (/^(?:start|begin|resume|continue|keep(?! track)|go on|carry on|you (?:can|may)|turn on|switch on)\b|^(?:turn|switch) .+ (?:back )?on\b|^(?:notice|learn|watch|track) (?:my (?:habits|music|programs|routines?)|from what i do|as i work|when i|how often i|what i)\b/.test(q)) return (n || h) && OBJ.test(q) ? { op: 'on', kind } : null;
  if (/^(?:(?:tell|show) me (?:about )?)?(?:what )?my (?:daily )?(?:habits?|routines?)(?: list)?$/.test(q)) return { op: 'tell' };
  if (/^(?:what|which|have|did|do|anything|any|tell me|show me|is there|got any|how many)\b/.test(q) && (h && (you.test(q) && (ME.test(q) || n) || /\b(?:my habits|i have|i've got|do i have|have i got|of mine|i do have)\b/.test(q)) || n && ME.test(q) && !/\bdid you (?:notice|see) (?:how|that|the)\b/.test(q) && /\b(?:notic|spotted|picked up|learn|observ)/.test(q) && (you.test(q) || /^anything|^any\b/.test(q)) && /\b(?:about me|about how i|from me|(?:in|on) me|me doing|i do|i did|about my \w+|from watching me)\b/.test(q))) return { op: 'tell' };
  if (you.test(q) && /^(?:what|anything|something|have|did)\b/.test(q) && /\b(?:noticed|spotted|picked up)(?: (?:anything|something))?(?: new)?(?: so far| lately| recently| today| this week| yet)*$/.test(q)) return { op: 'tell' };
  return null;
}
module.exports = { Habits, KINDS, talk, appName, artist, askName, around };
