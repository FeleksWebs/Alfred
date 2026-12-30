'use strict';
// Sentences that nothing else understood, from his own list of what he missed. Only asked at the very end, so nothing that works already changes.
const { yesNo } = require('./answers');
const { cutRestart } = require('./listen');
const LIST = "(?:(?:on|in|from|off|of) )?(?:(?:the|my|your) )?(?:to[- ]?do(?:s| list)?|task list|list)", THING = '(?:things?|items?|jobs?|tasks?|ones|stuff|to-?dos?)', DONE = '(?:ticked(?: off)?|finished|completed|crossed(?: off| out)?|done)';
const LEAD = /^(?:(?:hey|okay|ok|so|and|now|please|alfred|well|um|uh|also|sorry|actually|wait|i mean|i meant|do you know|can you tell me|tell me|(?:can|could|would|will|do) you|i want you to|just) )+/;
const tidy = t => cutRestart(String(t || '')).toLowerCase().replace(/[\u2019]/g, "'").replace(/[.!?,]+(?=\s|$)/g, '').replace(/\s+/g, ' ').trim().replace(LEAD, '').replace(/ (?:please|alfred|for me|sir|now)$/, '');
const TICK = new RegExp(`^(?:tick|cross|check|mark) (?:off )?(?:everything|every ${THING}|(?:them )?all(?: (?:of )?(?:it|them|those|these|(?:the |my |those )?${THING}))?)(?: that's| that is)?(?: off)?(?: ${LIST})?(?: off| as (?:done|finished|completed))?$`);
const SWEEP = new RegExp(`^(?:remove|delete|clear|take|get rid of|clean up|tidy up|wipe) (?:off |away |out )?(?:all )?(?:of )?(?:the |my |those |these )?(?:already )?${DONE}(?: ${LIST})?(?: ${THING})?(?: ${LIST})?(?: (?:that )?(?:we|i)(?:'ve| have)? (?:already )?(?:finished|done|did|completed|ticked(?: off)?))?$`);
const OPEN = /^(?:what|which)(?: (?:other|kind of|sort of|all the|of my))? ?(?:programs?|programmes?|apps?|applications?)?(?: all)? (?:can|do|could) you (?:open|start|launch|know(?: how to open)?)(?: on (?:my|this) (?:pc|computer))?$/;
const TV = '(?:the |my )?(?:tv|telly|television)(?: (?:monitor|screen))?', WHERE = new RegExp(`^(?:(?:which|what)(?: one)?(?: (?:of )?(?:my |the |these |those )?(?:monitors?|screens?|displays?))?(?: number)? is ${TV}|where is ${TV}|where's ${TV}|where ${TV} is)$`), GO = new RegExp(`^(?:go|move|come|jump|switch|hop|fly)(?: over| back)? (?:to|on|onto) ${TV}$`);
const MEAN = /^what (?:do|did) you mean(?: by (?:that|it|this))?$|^i (?:do not|don't|didn't) (?:understand|get) (?:you|what you (?:mean|said|just said))$/, NUMBERS = /^(?:show|see)(?: me)?(?: the| my)? (?:molotov|monito|moniter|monitors?'?s?|minotaur|monster|monitory|monetary|monica|mentor|monica's) numbers?(?: again)?$/;
const and = l => l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`, cap = s => s ? s[0].toUpperCase() + s.slice(1) : '';
/** Which of these sentences it is, or null */
const kind = t => { const q = tidy(t); return !q || q.split(' ').length > 16 ? null : TICK.test(q) && !/^(?:check|mark) (?:off )?(?:everything|(?:them )?all(?: (?:it|them|those|these))?)$/.test(q) ? 'tick' : SWEEP.test(q) ? 'sweep' : OPEN.test(q) ? 'open' : WHERE.test(q) ? 'where' : GO.test(q) ? 'go' : MEAN.test(q) ? 'mean' : NUMBERS.test(q) ? 'numbers' : null; };
const COMMON = /^(?:firefox|google chrome|chrome|microsoft edge|discord|steam|spotify|visual studio code|thunderbird|vlc|word|excel|powerpoint|notepad|calculator|paint|sticky notes|settings|file explorer|obs studio|davinci resolve|gimp|blender)\b/i;
/** k is the Talk. Gives an answer or null */
function hear(t, k) {
  const w = kind(t), hand = c => { const r = k.hear1(c); return r.unknown ? null : r; };
  if (w === 'tick' && k.todo) {
    const l = [...k.todo.open]; if (!l.length) return { say: 'Nothing is open on your list, {sir}.' };
    k.pending = x => { const y = yesNo(x); if (y === null) return null; if (!y) return { say: 'As you wish, {sir}. They stay open.' }; const now = l.filter(i => k.todo.finish(i.id)); k.did(now.length === 1 ? 'that job is open again' : 'those jobs are open again', () => { for (const i of now) k.todo.reopen(i.id); }); return { say: `Well done, {sir}. ${now.length === 1 ? `${now[0]?.text} is` : `${now.length === 2 ? 'Both' : `All ${now.length}`} are`} ticked off. Say undo to open ${now.length === 1 ? 'it' : 'them'} again.`, act: 'todo' }; };
    return { say: l.length === 1 ? `One job is open, {sir}: ${l[0].text}. Shall I tick it off?` : `${l.length} jobs are open, {sir}: ${and(l.slice(0, 5).map(i => i.text))}${l.length > 5 ? ' and more' : ''}. Shall I tick them all off?`, choices: ['Yes', 'No'] };
  }
  if (w === 'sweep' && k.todo) return hand('remove the finished jobs');
  if (w === 'numbers') return hand('show me the monitor numbers');
  if (w === 'mean') return k.lastSay?.() ? { say: '', act: 'reword', how: 'in simpler words' } : null;
  if (w === 'open' && k.programs) {
    const p = k.programs(), names = (p.apps || []).map(String), own = (p.own || []).map(cap), seen = new Set(), some = []; for (const n of names) { const c = COMMON.exec(n)?.[0]; if (c && !seen.has(c.toLowerCase())) { seen.add(c.toLowerCase()); some.push(n); } }
    const ex = (some.length ? some : names).slice(0, 6); return { say: `${names.length ? `Any program in your Start menu, {sir}. I see ${names.length}, for example ${and(ex)}.` : 'Any program in your Start menu, {sir}.'}${own.length ? ` You also taught me ${and(own.slice(0, 5))}.` : ''} Websites too. Say \u201copen\u201d and the name.` };
  }
  if ((w === 'where' || w === 'go') && k.whereIs) {
    const at = k.whereIs('tv'); if (at) return w === 'where' ? { say: `Your TV is ${at}, {sir}.` } : null; if (at === undefined) return { say: 'I see only one monitor, {sir}.' }; // undefined: there is no choice
    k.pending = x => { const m = /\b(left|middle|center|centre|right)\b/i.exec(x), of = m && m[1].toLowerCase().replace(/^cent.*/, 'middle'); return of && x.trim().split(/\s+/).length < 9 && !/\b(?:not|open|put|remind|play)\b/i.test(x) ? { say: '', act: 'desk', what: { op: 'learn', list: [{ of, main: false, names: ['tv'], apps: [] }] } } : yesNo(x) === false || /^(?:never ?mind|none|cancel)\b/i.test(x) ? { say: 'As you wish, {sir}.' } : null; };
    const l = k.whereIs('sides') || ['left', 'right']; return { say: `I do not know yet which one is your TV, {sir}. Is it the ${l.slice(0, -1).join(', the ')} or the ${l.at(-1)} one?`, choices: [...l.map(cap), 'Never mind'] };
  }
  return null;
}
module.exports = { kind, hear };
