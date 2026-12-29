'use strict';
// What the local AI may ask for. The same tested code does the work, so its dates and sums are right.
const { parseWhen } = require('./dates'), { times } = require('./words'), { yesNo } = require('./answers'), { found } = require('./advice'), { aboutHim } = require('./asked');
const short = (x, n = 160) => String(x || '').replace(/[\r\n]+/g, ' ').trim().slice(0, n);
// Is this the time he proposed? "5:00 pm" is not 5:00 in the morning, but a bare "5:15" may be either.
const sameTime = (at, t) => { const m = at.getHours() * 60 + at.getMinutes(), z = parseWhen(t, at); return found(t).some(x => x.c === m || (!x.sure && x.c < 720 && x.c + 720 === m)) || !!(z?.hasTime && z.at.getHours() * 60 + z.at.getMinutes() === m); };
// And the day: the one that was talked about, otherwise the first time the clock shows it.
const sameDay = (w, texts, now) => { const day = d => d.toDateString(), t = texts.map(x => x && parseWhen(times(x), now)).find(x => x?.hasDay); if (t) return !w.hasDay || day(w.at) === day(t.at); const next = new Date(now); next.setHours(w.at.getHours(), w.at.getMinutes(), 0, 0); if (next <= now) next.setDate(next.getDate() + 1); return day(w.at) === day(next); };
// An address that the user did not say himself is never opened
const site = /(?:^|\/\/|\s)((?:[a-z0-9-]+\.)+[a-z]{2,})(?:[/:?\s]|$)/i;
function makeAct({ opens = null, talk, wishes, now = () => new Date(), noted = () => {}, remembered = () => {}, lack = null }) {
  const byCode = t => { const r = talk().hear(t); talk().pending = null; if (r.act === 'remembered') remembered(r); return { say: r.say || 'That did not work.', card: r.card, final: true }; };
  return {
    // The time comes from what the user really said, not from what the AI made of it. No time said means: ask.
    set_reminder: (a, said = {}) => {
      // "Yes" to a time he proposed himself: that time counts, when it really stands in his own last answer
      if (said.text && yesNo(said.text) === true && said.offer) { const w = parseWhen(times(short(a.when)), now()), all = times(said.offer); if (w?.hasTime && !w.past && !w.bad && sameTime(w.at, all) && sameDay(w, [all, said.before], now())) { const q = `remind me ${times(short(a.when))} to ${short(a.about, 120).replace(/^to /i, '')}`, z = talk().routine(q); return z ? { say: talk().s(z.say), card: z.card, choices: z.choices, final: true } : byCode(q); } return { say: 'Not set. That is not a time you proposed. Ask which time they want.' }; }
      const r = said.text && talk().routine(said.text, short(a.about, 120)); if (r) return { say: talk().s(r.say), card: r.card, choices: r.choices, final: true };
      const mine = [said.text, said.before].map(t => [t, t && parseWhen(t, now())]).find(([, x]) => x && (x.hasTime || x.exact)) || [said.text].map(t => (t || '').match(/\b(\d{1,3}|an?|half an) (seconds?|minutes?|mins?|hours?)\b/i)).filter(Boolean).map(m => [m[0], parseWhen('in ' + m[0], now())]).find(([, x]) => x); if (said.text && !mine) return { say: 'Not set. The user gave no time. Ask only: at what time?' };
      if (mine) { const x = mine[1]; if (x.bad || x.past) return { say: 'Not set. That time does not exist or has passed. Ask for another time.' }; const d = x.at, p = n => String(n).padStart(2, '0'), about = short(a.about, 120).replace(/^to /i, ''), rest = parseWhen(about, now())?.rest?.replace(/\s+(?:at|on|by|in)$/i, '').trim() || about; return byCode(x.exact ? `remind me in ${Math.max(1, Math.round((d - now()) / 1000))} seconds to ${rest}` : `remind me on ${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()} at ${p(d.getHours())}:${p(d.getMinutes())} to ${rest}`); }
      const w = parseWhen(short(a.when), now()); if (!w || w.bad || w.past || !(w.hasTime || w.exact)) return { say: 'Not set. The time is missing or not clear. Ask the user for the time.' }; return byCode(`remind me ${short(a.when, 60)} to ${short(a.about).replace(/^to /i, '')}`); },
    open_thing: (a, said = {}) => { const d = short(a.name, 60).match(site); if (d && !String(said.text || '').toLowerCase().replace(/ dot /g, '.').includes(short(a.name, 60).toLowerCase().replace(/^https?:\/\//, '').replace(/\/$/, ''))) return { say: 'Not opened. The user did not say that address. Ask for the address.' }; const r = opens?.(short(a.name, 60)); return r ? { say: talk().s(r.say), choices: r.choices, final: true } : { say: 'Not opened: that name is not known. Tell the user you do not know it, and that they can say: open, and then its name.' }; },
    show_calendar: a => { const r = talk().agenda(`what do i have ${short(a.when, 40).toLowerCase()}`); return r ? { say: talk().s(r.say), final: true } : { say: 'Not found. Ask which day they mean.' }; },
    show_reminders: () => byCode('show my reminders'), delete_reminder: a => { const r = talk().hear(`delete the ${short(a.which, 80).replace(/^the /i, '')} reminder`); return { say: r.say || 'Not removed. Ask which reminder they mean.', choices: r.choices, final: !!r.say }; },
    add_todo: (a, said = {}) => said.text && aboutHim(said.text) ? { say: talk().s(talk().idea(short(said.text, 300)).say), final: true } : byCode(`add a task: ${short(a.job)}`), show_todo: () => byCode("what's on my list"),
    remember: a => byCode(`remember that ${short(a.fact)}`),
    cannot_do: a => { if (lack) { lack(short(a.wish, 200)); return { say: 'It was NOT done. Tell the user in one short sentence that you do not have this skill yet. Offer nothing and promise nothing: the program asks the user what to do next.' }; } const r = wishes().add(short(a.wish, 200), 'cannot'); if (r?.item) noted(r.item.id, r.item.text); return { say: r?.item ? 'Written down for the builders. It was NOT done. Tell the user you cannot do it yet and that it is on the list.' : 'Not written down.' }; },
    calculate: a => { const r = talk().hear(short(a.sum)); return { say: r.unknown ? 'That sum could not be worked out.' : r.say }; }
  };
}
module.exports = { makeAct, short };
