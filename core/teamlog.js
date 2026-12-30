'use strict';
// What was sent to the online AI team and what came back, one after the other, for the window "ui/team.html".
// Kept on this PC only, locked like the chat. It never sends anything: it only writes down what was sent anyway.
const { yesNo } = require('./answers'), MOST = 40, LONG = 8000, two = n => String(n).padStart(2, '0'), hm = t => { const d = new Date(t); return `${two(d.getHours())}:${two(d.getMinutes())}`; };
const day0 = t => { const d = new Date(t); return +new Date(d.getFullYear(), d.getMonth(), d.getDate()); }, MO = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const day = (t, now) => { const k = Math.round((day0(now) - day0(t)) / 864e5), d = new Date(t); return k === 0 ? 'Today' : k === 1 ? 'Yesterday' : `${d.getDate()} ${MO[d.getMonth()]}`; };
const flat = s => String(s ?? '').replace(/\s+/g, ' ').trim(), short = (s, n) => { s = flat(s); return s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, '') + '\u2026' : s; };
/** One line for the list on the left */
const cap = s => s ? s[0].toUpperCase() + s.slice(1) : '', title = i => i.kind === 'report' ? 'Bug report: ' + (short((/^What went wrong:\s*\n(.+)/m.exec(i.sent) || [])[1] || i.sent, 60) || 'no words') : /^Below is a part of my chat with Alfred/.test(i.sent) ? 'A part of our chat' : cap(short(i.sent, 70));
const SEVERITIES = ['low', 'normal', 'severe'];
function guessSeverity(text, kind = 'ask') {
  const s = String(text || '');
  if (/\b(?:crash(?:es|ed|ing)?|freez(?:e|es|ing)|froze|stuck|broken|corrupt(?:ed)?|data loss|black screen|security|urgent|severe|critical|won'?t start|doesn'?t start|cannot open|unusable)\b/i.test(s)) return 'severe';
  if (/\b(?:cosmetic|polish|minor|tiny|someday|nice to have|later|idea|wish|colour|color|font|spacing|tweak)\b/i.test(s) && kind !== 'report') return 'low';
  return 'normal';
}
const cleanSev = (v, text, kind) => SEVERITIES.includes(v) ? v : guessSeverity(text, kind);
const cleanThread = (arr, text) => Array.isArray(arr)
  ? arr.filter(m => m && typeof m === 'object' && (m.role === 'user' || m.role === 'ai') && typeof m.text === 'string' && Number.isFinite(m.at)).slice(-40)
      .map(m => ({ role: m.role, text: m.text.slice(0, LONG), at: m.at, who: text(m.who), state: ['ok', 'none', 'stopped'].includes(m.state) ? m.state : 'ok', took: text(m.took) }))
  : [];
class TeamLog {
  constructor(store, now = () => Date.now()) {
    this.store = store; this.now = now; const d = store.load('team', { items: [] }), text = x => typeof x === 'string' ? x : '';
    this.items = (d.items || []).filter(i => i && typeof i === 'object' && typeof i.sent === 'string' && Number.isFinite(i.at)).slice(-MOST).map((i, n) => {
      const kind = i.kind === 'report' ? 'report' : 'ask', thread = cleanThread(i.thread, text);
      return { id: n + 1, kind, at: i.at, sent: i.sent, state: ['ok', 'none', 'stopped'].includes(i.state) ? i.state : 'stopped', who: text(i.who), got: text(i.got), done: Number.isFinite(i.done) ? i.done : null, thread, sev: cleanSev(i.sev, i.sent, kind), mentions: Number.isInteger(i.mentions) && i.mentions >= 1 ? i.mentions : (1 + thread.filter(m => m.role === 'user').length) };
    }); // still waiting when he was closed: no answer can come any more
    this.next = this.items.length + 1;
  }
  save() { try { this.store.save('team', { items: this.items }); return true; } catch { return false; } } // a full disk must never stop the question itself
  /** Something goes out now. Returns its number */
  sent(text, kind = 'ask') { const s = String(text).slice(0, LONG), i = { id: this.next++, kind, at: this.now(), sent: s, state: 'wait', who: '', got: '', done: null, thread: [], sev: guessSeverity(s, kind), mentions: 1 }; this.items.push(i); if (this.items.length > MOST) this.items = this.items.slice(-MOST); this.save(); return i.id; }
  asking(id, who) { const i = this.get(id); if (i?.state === 'wait') i.who = String(who || ''); }
  /** Sets severity ('low' | 'normal' | 'severe') for a thread. */
  setSeverity(id, sev) {
    const i = this.get(id);
    if (!i || !SEVERITIES.includes(sev)) return false;
    i.sev = sev;
    this.save();
    return true;
  }
  /** Appends a user follow-up message inside an existing thread. */
  followUp(id, text) {
    const i = this.get(id), clean = String(text || '').trim().slice(0, LONG);
    if (!i || !clean || i.state === 'wait') return false;
    if (!Array.isArray(i.thread)) i.thread = [];
    i.thread.push({ role: 'user', text: clean, at: this.now(), who: '', state: 'ok', took: '' });
    if (i.thread.length > 40) i.thread = i.thread.slice(-40);
    i.mentions = (Number.isInteger(i.mentions) ? i.mentions : 1) + 1;
    i.state = 'wait';
    i.followAt = this.now();
    this.save();
    return true;
  }
  got(id, { text = '', who = '', state = text ? 'ok' : 'none', why = '' } = {}) {
    const i = this.get(id); if (!i || i.state !== 'wait') return false;
    const now = this.now();
    if (Array.isArray(i.thread) && i.thread.length) {
      const startAt = Number.isFinite(i.followAt) ? i.followAt : (i.thread.at(-1)?.at || now);
      const ansWho = who || (state === 'ok' ? i.who : '');
      i.thread.push({ role: 'ai', text: String(text || why).slice(0, LONG), at: now, who: ansWho, state, took: state === 'ok' ? took(now - startAt) : '' });
      if (i.thread.length > 40) i.thread = i.thread.slice(-40);
      i.state = state;
      if (ansWho) i.who = ansWho;
      i.done = now;
      delete i.followAt;
      this.save();
      return true;
    }
    Object.assign(i, { state, who: who || (state === 'ok' ? i.who : ''), got: String(text || why).slice(0, LONG), done: now }); this.save(); return true;
  }
  /** Builds a concise multi-turn conversation prompt so the online AI continues the exact issue. */
  contextPrompt(id) {
    const i = this.get(id); if (!i) return '';
    const lines = ['Continuing our earlier thread about this specific topic/issue.', '', `User (original): ${i.sent.slice(0, 1800)}`];
    if (i.got) lines.push(`${i.who || 'AI'} (original reply): ${i.got.slice(0, 1800)}`);
    const recent = (i.thread || []).slice(-10);
    for (const m of recent) {
      lines.push(m.role === 'user' ? `User: ${m.text.slice(0, 1500)}` : `${m.who || i.who || 'AI'}: ${m.text.slice(0, 1500)}`);
    }
    lines.push('', 'Reply directly to the user\'s latest message above, keeping the full context in mind.');
    return lines.join('\n').slice(0, 7600);
  }
  /** Builds a focused build specification from a thread for Developer Mode Build & Test. */
  buildSpec(id) {
    const i = this.get(id); if (!i) return '';
    const parts = [`Issue (${i.sev || 'normal'}): ${i.sent.slice(0, 500)}`];
    const recent = (i.thread || []).slice(-6);
    for (const m of recent) {
      parts.push((m.role === 'user' ? 'User: ' : `${m.who || 'AI'}: `) + m.text.slice(0, 300));
    }
    return parts.join('\n').slice(0, 1200);
  }
  /** Deletes one thread by id (refuses while actively waiting for a reply). */
  remove(id) {
    const idx = this.items.findIndex(i => i.id === id);
    if (idx < 0 || this.items[idx].state === 'wait') return false;
    this.items.splice(idx, 1);
    this.save();
    return true;
  }
  get(id) { return this.items.find(i => i.id === id) || null; }
  get last() { return this.items.at(-1) || null; }
  clear() { const old = this.items.filter(i => i.state !== 'wait'); this.items = this.items.filter(i => i.state === 'wait'); this.save(); return old.length; }
  /** Everything the window shows, the newest first */
  view(name = 'online team', open = null) {
    const now = this.now(), rev = [...this.items].reverse();
    const items = rev.map(i => ({
      id: i.id, kind: i.kind, title: title(i), day: day(i.at, now), time: hm(i.at), sent: i.sent, state: i.state, who: i.who, got: i.got,
      took: i.done && i.state === 'ok' && !(i.thread && i.thread.length) ? took(i.done - i.at) : '',
      answered: i.done ? hm(i.done) : '',
      ...(i.thread && i.thread.length ? { thread: i.thread.map(m => ({ role: m.role, text: m.text, who: m.who, state: m.state, day: day(m.at, now), time: hm(m.at), took: m.took || '' })) } : {})
    }));
    const meta = Object.fromEntries(rev.map(i => [i.id, { sev: i.sev || 'normal', mentions: Number.isInteger(i.mentions) ? i.mentions : 1 }]));
    return { name: name[0].toUpperCase() + name.slice(1), items, meta, open: items.some(i => i.id === open) ? open : null };
  }
  /** The sentence that goes with the window */
  say(name = 'online team') {
    const l = this.last; if (!l) return `Nothing has gone to the ${name} yet, {sir}. Say \u201cask the ${name}\u201d and your question.`;
    return l.state === 'wait' ? `Here is the log, {sir}. The ${name} is still busy with the last one.` : l.state === 'ok' ? `Here it is, {sir}. The last answer came ${day(l.done || l.at, this.now()).toLowerCase().replace(/^(?=\d)/, 'on ')} at ${hm(l.done || l.at)}.` : 'Here is the log, {sir}. The last one got no answer.';
  }
}
const took = ms => { const s = Math.max(1, Math.round(ms / 1000)); return s < 90 ? `${s} seconds` : `${Math.round(s / 60)} minutes`; };
// ---------- how he is asked for it ----------
const TEAM = "(?:(?:(?:the |your )?team|(?:the |my |your |our )?(?:(?:ai|a\\.i\\.?|online) )+team|(?:the |my |your |our )?(?:(?:ai|a\\.i\\.?|online|other) )*(?:ais|a\\.i\\.?s))(?:'?s)?|(?:gemini|chat ?gpt|codex|co-?pilot|claude)(?:'?s)?)", LOG = '(?:(?:chat|message|conversation|answer|question) ?)?(?:logs?|chats?|history|answers?|repl(?:y|ies)|responses?|messages?|conversations?|communication|window|panel)';
const AIT = "(?:(?:the |my |your |our )?(?:(?:ai|a\\.i\\.?|online) )+team|(?:the |my |your |our )?(?:online )?(?:ai|a\\.i\\.?|ais|a\\.i\\.?s))";
const SHOW = "(?:(?:you(?:'re| are) )?show(?:ing)?(?: me)?|let me see|see|check|open(?: up)?|view|look at|bring up|display|pull up|read(?: me)?|give me|go to)", END = '(?: (?:again|now|please|window|page|on (?:the|my) screen))*$';
const ASK = [
  new RegExp(`^(?:${SHOW} )?(?:all )?(?:the )?(?:last |latest |newest |recent |old )?${TEAM} (?:last |latest |newest |recent |old )?${LOG}${END}`),
  new RegExp(`^(?:${SHOW} )?(?:all )?(?:the |my )?(?:last |latest |newest |recent |old )?${LOG} (?:from|of|with|between) ${TEAM}${END}`),
  new RegExp(`^(?:${SHOW} )?(?:all )?(?:the |my )?(?:last |latest |newest |recent |old )?${LOG} between ${AIT}${END}`),
  new RegExp(`^${SHOW} ${AIT}${END}`),
  new RegExp(`^(?:the |my )?(?:(?:ai|a\\.i\\.?) (?:online )?team|online (?:(?:ai|a\\.i\\.?) )?team)${END}`),
  new RegExp(`^(?:${SHOW} |tell me )?what (?:did ${TEAM} (?:say|answer|write|reply|find|come back with|send back|send)|${TEAM} (?:said|answered|wrote|replied|found|came back with|sent back|sent))(?: (?:back|to me|me|again|last|last time|just now|earlier|today|yesterday))*$`),
  new RegExp(`^(?:${SHOW} )?what (?:did (?:i|we|you) (?:ask|send|tell)|(?:i|we|you) (?:asked|sent|told)|(?:was|is|got) sent)(?: to)? ${TEAM}(?: (?:last|last time|just now|earlier|today|yesterday))*$`),
  new RegExp(`^(?:(?:did|has|have)|check (?:if|whether)) ${TEAM} (?:answer|answered|reply|replied|respond|responded|get back|got back|come back|gotten back|finish|finished)(?: (?:to me|to us|to you|yet|already|back|now))*$`),
  new RegExp(`^what(?:'s| is| was) (?:(?:the |my )?(?:last |latest |newest |recent )?(?:answers?|repl(?:y|ies)|responses?) (?:from|of) ${TEAM}|(?:the )?${TEAM} (?:last |latest |newest |recent )?(?:answers?|repl(?:y|ies)|responses?))${END}`)
];
const BOT = "(?:gemini|chat ?gpt|codex|co-?pilot|claude)(?:'?s)?", GRP = TEAM.split('|(?:gemini')[0] + ')';
const WIPE = new RegExp(`^(?:clear|delete|empty|erase|wipe|remove) (?:all )?(?:of )?(?:the )?(?:old )?${GRP} (?:chat ?)?(?:logs?|history|answers|messages|chats?)${END}`), SHUT = new RegExp(`^(?:close|hide|shut|put away|dismiss) ${GRP}(?: ${LOG})?${END}`);
const tidy = t => String(t || '').toLowerCase().replace(/[\u2019]/g, "'").replace(/[.!?,]+(?=\s|$)/g, '').replace(/\s+/g, ' ').trim().replace(/^(?:(?:hey|okay|ok|so|and|now|please|alfred|well|um|uh|also|(?:can|could|would|will) you|can i|could i|i want to|i'd like to|let's) )+/, '').replace(/ (?:please|alfred|thanks|thank you|for me)$/, '');
/** 'show', 'clear', 'shut' or null */
function ask(t) { const q = tidy(t); if (!q || q.split(' ').length > 14) return null; return WIPE.test(q) ? 'clear' : SHUT.test(q) ? 'shut' : ASK.some(r => r.test(q)) && !new RegExp(`^${TEAM} (?:chats?|window|messages?)$`).test(q) && !new RegExp(`^(?:${SHOW} )?(?:the )?${BOT} (?:chat ?)?(?:chats?|window|panel|history|messages?)${END}`).test(q) ? 'show' : null; }
/** What Talk does with it. open: is the window open? */
function hear(t, log, { open = false, name = 'online team' } = {}) {
  const op = ask(t); if (!op || op === 'shut' && !open) return null; if (op === 'show') return { say: log.say(name), act: 'teamlog', on: true }; if (op === 'shut') return { say: 'Very good, {sir}.', act: 'teamlog', on: false };
  const n = log.items.filter(i => i.state !== 'wait').length; if (!n) return { say: 'The log is empty already, {sir}.' };
  return { say: `Shall I delete ${n === 1 ? 'the one entry' : `all ${n} entries`} in the log of the ${name}, {sir}? That cannot be undone.`, choices: ['Yes', 'No'], pending: x => { const y = yesNo(x); return y === true ? (log.clear(), { say: 'The log is empty, {sir}.', act: 'teamlog', on: null }) : y === false || /^(?:never ?mind|cancel|leave it)\b/i.test(x) ? { say: 'As you wish, {sir}.' } : null; } };
}
module.exports = { TeamLog, ask, hear, title, MOST, SEVERITIES, guessSeverity };
