'use strict';
// When he did not understand: he says what he did get and asks for the one thing that is missing. A second miss gets a choice, a third one goes step by step. Never the same line twice in a row.
const flat = t => String(t).toLowerCase().replace(/\u2019/g, "'").replace(/[.!?,;]+/g, ' ').replace(/\s+/g, ' ').trim();
const FRONT = /^(?:(?:hey|okay|ok|so|and|um|uh|well|alfred|please|now|then|just|no|wait|sorry|actually|can you|could you|would you|will you|do you|i want you to|you can) )+/;
const PRO = '(?:it|that|this|them|those|these|the thing|the things|that thing|this thing|something|one|that one|this one|the one|the other one|the usual|stuff)';
// verb -> what he understood, what he asks for, and two examples
const VERBS = { __proto__: null, open: ['something should be opened', 'Which program or file', ['Open my newest PDF', 'Open the calculator']], start: ['something should be started', 'Which program', ['Open the calculator', 'Which programs are open?']], close: ['something should be closed', 'Which window', ['Which programs are open?', 'Go away']], move: ['something should move', 'What, and to which monitor', ['Go to the left monitor', 'Show the monitor numbers']], put: ['something should go somewhere', 'What, and where to', ['Show the monitor numbers', "What's on my list?"]], bring: ['something should come here', 'What shall I bring', ['Go to the main monitor', 'Which programs are open?']], play: ['something should play', 'Which music', ['Play some music', 'Next song']], find: ['something should be found', 'What is it called, or what is it about', ['What is in my downloads folder?', 'Find files from last week']], search: ['something should be found', 'What is it called, or what is it about', ['What is in my downloads folder?', 'Find files from last week']], show: ['you want to see something', 'What shall I show', ["What's on my list?", "What's on today?"]], add: ['something should be noted', 'What, and on which list', ["What's on my list?", 'My reminders']], remove: ['something should go', 'What shall I remove, and from where', ["What's on my list?", 'My reminders']], delete: ['something should be deleted', 'What, and from where', ["What's on my list?", 'My reminders']], cancel: ['something should be cancelled', 'Which one', ['My reminders', "What's on this week?"]], set: ['something should be set', 'A timer, a reminder or the volume', ['Set a timer for 10 minutes', 'My reminders']], turn: ['something should be turned up or down', 'Which one, and up or down', ['Turn the volume up', 'Turn the volume down']], change: ['something should change', 'What, and into what', ['My reminders', "What's on this week?"]], summarize: ['something should be summed up', 'Which file', ['Summarize my newest PDF', 'Summarize the copied text']], swap: ['two things should change places', 'Which two', ['Show the monitor numbers', 'Which programs are open?']] };
const SAME = { __proto__: null, launch: 'start', shut: 'close', quit: 'close', shift: 'move', drag: 'move', summarise: 'summarize', switch: 'swap', erase: 'delete', drop: 'remove', look: 'find' };
const LINES = {
  missing: ['I gather that {got}, {sir}. {ask}?', '{ask}, {sir}?', 'Very good, {sir}. {ask}, if I may ask?', 'Gladly, {sir}. {ask}?'],
  which: ['I lost the thread there, {sir}. {ask}?', '{ask}, {sir}? I am not sure what you mean by \u201c{pro}\u201d.', 'I understood \u201c{verb}\u201d, {sir}, but not what you mean by \u201c{pro}\u201d. {ask}?', '\u201c{pro}\u201d could be several things, {sir}. {ask}?'],
  second: ['I am still missing it, {sir}. One of these, perhaps?', 'My fault, {sir}. Is it something like this?', 'Let me stop guessing, {sir}. Does one of these help?'],
  third: ['We are going in circles, {sir}, and that is my doing.', 'I keep missing it, {sir}. Let us do it another way.'],
  tangled: ['There were several things in that, {sir}, and I would rather not guess.', 'That was a good deal at once, {sir}.', 'I caught pieces of that, {sir}, not the whole.'],
  wrong: ['My mistake, {sir}. I took it as \u201c{cmd}\u201d. What did you want instead?', 'I had that wrong, {sir}. I heard \u201c{cmd}\u201d. What should it be?', 'I am sorry, {sir}. I understood \u201c{cmd}\u201d. What did you want instead?'],
  wrong0: ['My mistake, {sir}. What did you want?', 'Then I had it wrong, {sir}. What should it be?']
};
const WRONG = /^(?:no )*(?:that(?:'s| is| was) not what i (?:meant|said|asked(?: for)?|wanted)|not what i (?:meant|said|asked(?: for)?|wanted)|you (?:got|had|have) (?:that|it|me) (?:all )?wrong|you (?:misunderstood|misheard)(?: me| that)?|you (?:did not|didn't) (?:understand|get|hear)(?: (?:me|that|it))?(?: right)?|i (?:did not|didn't) (?:mean|say|ask for) that|that(?:'s| is| was) the wrong one|wrong (?:one|thing)|not that one)$/;
class Lost {
  constructor(now = () => Date.now()) { this.now = now; this.n = 0; this.at = 0; this.last = {}; }
  line(kind, o) { const l = LINES[kind], i = this.last[kind] = this.last[kind] === undefined ? 0 : (this.last[kind] + 1) % l.length; const c = x => x[0].toUpperCase() + x.slice(1); return c(l[i].replace(/\{(got|ask|pro|verb|cmd)\}/g, (_, k) => o?.[k] ?? '')).replace(/([.?!] )([a-z])/g, (_, a, b) => a + b.toUpperCase()); }
  /** Something was understood again */
  good() { this.n = 0; }
  wrong(t) { return WRONG.test(flat(t)); }
  /** A sentence that nothing understood -> { say, choices, verb, tangled } or null when it is only talk. deep: the small AI did not know it either */
  why(raw, deep = false) {
    const f = flat(raw); if (/^(?:how|why|what|who|when|where|is|are|do|does|did|should)\b/.test(f)) return null;
    const q = f.replace(FRONT, ''), w = q.split(' '), v0 = w[0], v = VERBS[v0] ? v0 : SAME[v0], rest = w.slice(1).join(' ').replace(/ (?:please|for me|now|again|later|then|over|up|down|back|here|there|away)\b/g, ' ').trim(), t = +this.now();
    if (/^(?:how|why|what|who|when|where|is|are|do|does|did|should|would)\b/.test(q)) return null;
    const many = (q.match(/\b(?:open|close|move|put|play|pause|find|add|remove|remind|set|turn|go to|show|bring|swap|send)\b/g) || []).length, tangled = deep && w.length > 16 && many >= 3 && !!v;
    if (!v && !tangled) return null; const [got, ask, ideas] = v ? VERBS[v] : ['', '', []], pro = new RegExp(`^(${PRO})(?: (?:on|to|in|from|and|with|off) .*)?$`).exec(rest), bare = !rest || /^(?:me|my|the|a|some)$/.test(rest) || v === 'turn' && /^(?:up|down)$/.test(rest); if (!tangled && !pro && !bare) return null;
    this.n = t - this.at < 9e4 ? this.n + 1 : 1; this.at = t; if (tangled || this.n >= 3) { this.n = 0; return { say: this.line(tangled ? 'tangled' : 'third'), tangled: true }; }
    if (this.n === 2) return { say: this.line('second'), choices: ideas, verb: v };
    return pro ? { say: this.line('which', { ask, pro: pro[1], verb: v0 }), verb: v } : { say: this.line('missing', { got, ask }), verb: v };
  }
}
/** The answer to "Which one?" together with the verb: "the garden plan" -> "open the garden plan". null: it is a new wish */
function fill(verb, x) { const q = flat(x); if (!q || q.split(' ').length > 9 || new RegExp(`^${PRO}$`).test(q) || /^(?:no|yes|nothing|never ?mind|forget|stop|cancel|i|what|how|why|who|when|where|is|are|can|could)\b/.test(q) || VERBS[q.split(' ')[0]] || SAME[q.split(' ')[0]]) return null; return ['find', 'search'].includes(verb) ? `find the file ${q.replace(/^(?:it(?:'s| is) called|it(?:'s| is) about|the file|my file|the|my) /, '')}` : ['set', 'swap', 'change', 'turn'].includes(verb) && !/^(?:it|a|the|up|down|volume|timer|reminder)/.test(q) ? null : `${verb} ${String(x).trim().replace(/[.!?]+$/, '')}`; }
/** "No, the right one" after "go to the left monitor"; "what about Friday" after "what's on Thursday"; "and Firefox too" after "open Steam" */
function again(raw, cmd) {
  if (!cmd) return null; const q = flat(raw); let m;
  const MON = '(?:the )?((?:far )?(?:left|right)|middle|main|other|biggest|smallest|tv|first|second|third)'; m = new RegExp(`^((?:no|not that one|i meant|i mean|sorry|wait|actually) )*${MON}(?: (one|monitor|screen))?(?: (?:please|instead))?$`).exec(q);
  if (m && (m[1] || m[3])) { const to = `the ${m[2]}${m[2] === 'tv' ? '' : ' monitor'}`, a = /^(go to |put .+? on )(?:the .+|screen \w+|monitor \w+)$/i.exec(cmd); if (a) return a[1] + to; }
  m = /^((?:no|i meant|i mean|sorry|wait|actually) )*(?:monitor|screen|number) (\d|one|two|three|four)(?: (?:please|instead))?$/.exec(q); if (m) { const a = /^(go to |put .+? on )(?:the .+|screen \w+|monitor \w+)$/i.exec(cmd); if (a) return `${a[1]}screen ${m[2]}`; }
  m = /^(?:and |so |okay )*(?:what|how) about (?:on )?((?:today|tomorrow|the weekend|(?:this |next )?(?:mon|tues|wednes|thurs|fri|satur|sun)day))$|^and (?:on )?((?:today|tomorrow|(?:this |next )?(?:mon|tues|wednes|thurs|fri|satur|sun)day))$/.exec(q); if (m && /^what's on |^am i free /i.test(cmd)) return `what's on ${m[1] || m[2]}`;
  m = /^(?:and |also |now )+(?:the |my )?([\p{L}\p{N}][\p{L}\p{N} '-]{1,30}?)(?: (?:too|as well|also))$/u.exec(q); if (m && !VERBS[m[1].split(' ')[0]]) { let a; if ((a = /^(open|close|play) /i.exec(cmd))) return `${a[1]} ${m[1]}`; if ((a = /^(?:add|put) .+ ((?:to|on) (?:my list|the shopping list))$/i.exec(cmd))) return `add ${m[1]} ${a[1].replace(/^on/, 'to')}`; if ((a = /^put .+? on (the .+|screen \w+)$/i.exec(cmd))) return `put ${m[1]} on ${a[1]}`; }
  return null;
}
module.exports = { Lost, fill, again };
