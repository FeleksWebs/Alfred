'use strict';
// How Alfred behaves: softer when the user is cross, dry only when the user jokes, a word about progress, a kind word about a job that waits too long, one small surprise a week.
// The mood is read from the sentence itself, used once and never saved. Nothing about the user is written here.
const { iso, midnight } = require('./dates'), { joke } = require('./jokes'), { digits } = require('./words'), { work } = require('./sums');
const GRAVE = /\b(?:kill (?:myself|me)|suicid\w*|end (?:my life|it all)|(?:do not|don't) want to (?:live|be here any ?more|be alive)|hurt(?:ing)? myself|self[- ]harm\w*|better off without me|no reason to live)\b/i;
const CROSS = /\b(?:annoying|irritating|useless|frustrat\w+|fed up|sick of (?:this|it|you)|for (?:god|heaven|goodness)'?s? sake|you (?:never|don't|do not) listen|how many times|(?:still|again) (?:not|does not|doesn't|isn't|is not) work\w*|(?:it|this|that|nothing) (?:never works|does not work|doesn't work|isn't working|is not working|didn't work|did not work|keeps (?:breaking|crashing|failing))|broken again|waste of (?:my )?time|what (?:on earth|the hell)|bloody|damn\w*|stupid (?:thing|computer|program|pc)|(?:you|you've|you have) (?:got it|got that|done it|did it|did that) wrong(?: again)?|ugh+|argh+)\b/i;
const TIRED = /\b(?:i'm|i am|im|feeling|been) (?:so |very |really |quite |absolutely |completely |a bit )?(?:tired|exhausted|knackered|shattered|worn out|stressed(?: out)?|overwhelmed|burn(?:t|ed) out)\b|\b(?:long|hard|rough|tough|awful|terrible|horrible) (?:day|week|night)\b/i;
const SAD = /\b(?:i'm|i am|im|i feel|feeling) (?:so |very |really |a bit |quite )?(?:sad|lonely|down|upset|miserable|low|heartbroken|worried|anxious|scared|nervous)\b|\b(?:passed away|has died|died (?:today|yesterday|last)|funeral|broke up with|split up with)\b/i;
const JOKING = /\b(?:ha(?:ha)+|hehe+|lol|lmao|just kidding|only joking|i'm joking|jk)\b|\u{1f602}|\u{1f923}|\u{1f604}|\b(?:do you (?:sleep|eat|dream|snore|get (?:bored|tired|days off)|have (?:a girlfriend|a wife|friends|legs|a body))|are you (?:single|married|ticklish|drunk|jealous)|will you marry me|make me a (?:sandwich|cup of tea|coffee|tea)|bring me (?:a )?(?:tea|coffee|beer|snack\w*)|who (?:is|'s) a good (?:butler|boy))\b/iu;
const GLAD = /\b(?:i (?:did it|made it|passed|won|got the job|finished it|finally (?:did|finished|fixed|got|made|managed)\b)|it (?:finally )?works(?: now)?!?$|good news|guess what|we won|i'm (?:so )?(?:happy|proud|pleased|excited))\b/i;
const HOW = /^(?:(?:so|and|hey|hello|hi|well|good (?:morning|afternoon|evening)),? )*(?:how (?:are|r) you|how(?:'s| is) (?:life|your day|it going|things|everything)|how do you (?:feel|do)|how have you been|are you (?:ok|okay|well|alright|all right|happy|there for me)|what have you been (?:up to|doing)|did you (?:sleep|have a good) .{2,12}|what(?:'s| is) (?:on your mind|new|up)|(?:tell me|say something) (?:about yourself|nice)|who are you(?: really)?|what are you(?=\s*\??$))/i;
const PLAN = /\b(?:should i|i'm going to|i am going to|i think i(?:'ll| will)|i'm thinking (?:of|about)|i might|would it be (?:ok|okay|wise|smart|bad)|is it (?:a good|a bad|worth|ok|okay|wise|smart)|good idea|bad idea|what do you think|your opinion|do you agree)\b/i;
const REAL = /\bare you (?:real|human|a (?:real )?(?:person|human|man|robot|machine|bot)|an ai|alive|conscious)\b/i;
/** What the sentence sounds like, or null. The heavier one wins. */
const mood = t => { const s = String(t).replace(/[\u2019]/g, "'"); return GRAVE.test(s) ? 'grave' : SAD.test(s) ? 'sad' : CROSS.test(s) ? 'cross' : TIRED.test(s) ? 'tired' : GLAD.test(s) ? 'glad' : JOKING.test(s) ? 'joking' : null; };
const SAY = {
  grave: 'The user may be in danger. Be warm, calm and serious, in three or four short sentences. No jokes, no advice about work. Say that you are glad they told you, ask whether they are safe right now, and ask them to talk to someone they trust today, or to call the emergency number or a crisis line (in the UK: Samaritans, 116 123, day and night). Never give a method.',
  sad: 'The user has a heavy heart. One or two warm, quiet sentences. No jokes, no list of tips, no cheering up. Say that you understand, and ask one gentle question or simply stay with it.',
  cross: 'The user is irritated. At most two short sentences, calm and plain. No jokes and no cheerfulness. Agree first, in a few words, that it is annoying, then say the one thing that helps most, or ask the one thing you need to know. If you made the mistake, say sorry once.',
  tired: 'The user is tired. At most two short, gentle sentences. No jokes. You may suggest leaving the rest for tomorrow, or a short break, once.',
  glad: 'The user has good news. One or two warm sentences that name what they managed. Dignified, not gushing, no exclamation marks, and never the word sensible.',
  joking: 'The user is joking. Answer in kind with one dry, polite, slightly old-fashioned remark, as a butler with a straight face. Clean and kind. No explanation of the joke.',
  how: 'Small talk about you. One or two sentences, light and a little dry, as Alfred the butler who lives in this PC. Say something different each time. You may give the question back.',
  real: 'Say plainly that you are a computer program with the manners of a butler, not a person, in one or two friendly sentences.',
  plan: 'The user is thinking about doing something. Give your honest opinion first. If you think it is a mistake, say so softly, with the reason and a better way, and leave the decision to them.'
};
/** The kind of answer this sentence asks for, for the local AI */
function kind(t) { const m = mood(t), s = String(t).replace(/[\u2019]/g, "'").trim(); return m || (REAL.test(s) ? 'real' : HOW.test(s) ? 'how' : PLAN.test(s) ? 'plan' : null); }
const note = t => SAY[kind(t)] || '';
/** Small talk and jokes may be freer than facts */
const warmth = t => ['joking', 'how', 'glad'].includes(kind(t)) ? .8 : .3;
const FACTS = ['an octopus has three hearts', 'the national animal of Scotland is the unicorn', 'a banana is a berry, and a strawberry is not', 'a day on Venus is longer than its year', 'a group of flamingos is called a flamboyance', 'Oxford had students before the Aztecs had their capital', 'the shortest war on record, in 1896, was over in less than an hour', 'there are more ways to shuffle a pack of cards than there are atoms on Earth', 'the Romans had no sign for zero', 'if you add up odd numbers from one, you always get a square: 1 + 3 + 5 is 9', 'sea otters hold paws while they sleep, so they do not drift apart', 'Big Ben is the name of the bell, not of the tower', 'the Eiffel Tower grows by some centimetres on a hot day'];
const NUMS = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'], word = n => NUMS[n] || String(n), DAY = 864e5;
class Manner {
  /** words: () => [{ ko, ro, en: [..] }], for a word of another language now and then */
  constructor(store, { todo = null, now = () => new Date(), rnd = Math.random, words = null } = {}) { Object.assign(this, { store, todo, now, rnd, words }); this.d = { off: false, surprise: '', turn: 0, nudge: '', told: {}, late: '', ...store.load('manner', {}) }; this.low = 0; }
  save() { this.store.save('manner', this.d); }
  /** "No more remarks" and "you may make remarks again" */
  ask(q) {
    const s = q.replace(/[.!?,]+/g, '').trim();
    if (/^(?:(?:please )?(?:no more|stop (?:making|with)|stop (?:the|your|those)|skip the|leave out the) (?:the |your |those |little |small |personal |extra )*(?:remarks?|comments?|extras|chit ?chat|small talk)|just the facts(?: from now on)?|be (?:more )?(?:serious|business ?like|formal)(?: from now on)?)$/.test(s)) return this.set(true);
    if (/^(?:(?:you (?:can|may) )?(?:make|start making|bring back|have) (?:the |your |those |little |small )*(?:remarks?|comments?|extras|small talk)(?: again| back)?|be yourself(?: again)?|be (?:more )?(?:relaxed|friendly|yourself)(?: again)?)$/.test(s)) return this.set(false); return null;
  }
  set(off) { this.d.off = off; this.save(); return { say: off ? 'Very good, {sir}. Only what is needed from now on. Say: be yourself again, and I shall.' : 'With pleasure, {sir}. I am myself again.' }; }
  /** Looks at the answer and adds at most one sentence. t: what the user said */
  after(r, t) {
    const n = this.now(), today = iso(n), m = mood(t); if (['cross', 'tired', 'sad', 'grave'].includes(m)) this.low = +n + 18e5;
    if (this.d.off || !r?.say || r.unknown || r.choices?.length || /\?\s*$/.test(r.say) || r.card && r.act !== 'todo') return r; const add = x => { r.say = `${r.say.trim()} ${x}`; this.save(); return r; }, low = +n < this.low;
    if (/^Well done, /.test(r.say)) { const k = (this.todo?.d.items || []).filter(i => i.done && iso(new Date(i.done)) === today).length; if (k > 1) return add(k > 4 ? `That is number ${k} today, a fine day\u2019s work.` : `That makes ${word(k)} today.`); return r; }
    if (low || this.heavy?.(n)) return r; const h = n.getHours();
    if (/^Good morning, /.test(r.say) && !/^good night/i.test(t)) { const x = this.surprise(n, today); if (x) return add(x); }
    if (r.act === 'todo' && /^(?:One thing|Two things|Three things|\w+ things?|On your list|Your list)\b/i.test(r.say)) { const x = this.waiting(n, today); if (x) return add(x); }
    if ((h > 23 || h < 4 || h === 23 && n.getMinutes() >= 30) && /^(?:changed|todo|remembered|wished)$/.test(r.act || '') && this.d.late !== iso(new Date(+n - 6 * 36e5))) { this.d.late = iso(new Date(+n - 6 * 36e5)); return add('It is getting late, {sir}. The rest will still be there tomorrow.'); }
    return r;
  }
  /** Once a week, in the morning: a fact, a word or a joke, in turn */
  surprise(n, today) {
    if (this.d.surprise && midnight(n) - midnight(new Date(this.d.surprise + 'T12:00')) < 7 * DAY) return null; const first = !this.d.surprise; this.d.surprise = today; if (first) { this.save(); return null; } // not on the very first morning
    const k = this.d.turn++ % 3, pick = l => l[Math.min(l.length - 1, Math.floor(this.rnd() * l.length))], w = k === 1 && this.words?.(); if (w?.length) { const x = pick(w); return `And a word for the week: ${x.ko}, ${x.ro}, which means ${x.en[0]}.`; }
    return k === 2 ? joke(this.rnd) : `By the way: ${pick(FACTS)}.`;
  }
  /** One job that has waited too long, at most once a day, and the same job at most once a week */
  waiting(n, today) {
    if (this.d.nudge === today) return null; const age = i => Math.round((midnight(n) - midnight(new Date(i.day ? i.day + 'T12:00' : i.made || +n))) / DAY), l = (this.todo?.open || []).filter(i => age(i) >= (i.day ? 3 : 7) && !(this.d.told[i.id] && +n - this.d.told[i.id] < 7 * DAY)).sort((a, b) => age(b) - age(a)); if (!l.length) return null;
    const i = l[0], d = age(i); this.d.nudge = today; this.d.told = Object.fromEntries(Object.entries({ ...this.d.told, [i.id]: +n }).filter(([, x]) => +n - x < 30 * DAY)); const long = d < 14 ? `${word(d)} days` : `${word(Math.floor(d / 7))} weeks`;
    return this.rnd() < .5 ? `If I may, {sir}: \u201c${i.text}\u201d has waited ${long}. Five minutes on it today might be enough.` : `\u201c${i.text}\u201d has been patient for ${long}, {sir}. It would be a good one to be rid of.`;
  }
}
/** Takes the empty offer off the end: "Would you like to know anything else?" The rest of the answer has to stay. */
const OFFER = /\s+(?:(?:would you like|do you (?:want|need)|shall I|may I|can I|could I|should I|is there anything|how (?:may|might|can|else) I|what else|let me know if|please let me know|feel free to|if you (?:need|want|would like))\b[^.!?]*[.!?]|(?:please tell me )?(?:which|what) (?:model|make) of (?:computer|pc)\b[^.!?]*[.!?])\s*$/i;
function trim(text, asked = '') { let t = String(text || ''); if (['sad', 'grave', 'cross'].includes(mood(asked))) return t; for (let i = 0; i < 2; i++) { const m = t.match(OFFER); if (!m || m.index < 12 || /shall i set/i.test(m[0]) || /[\u201c"][^\u201d"]*$/.test(t.slice(0, m.index)) || !/[.!?:\u201d"]$/.test(t.slice(0, m.index).trim())) break; t = t.slice(0, m.index).trimEnd(); } return t; }
/** "Two plus two times two is eight, right?": the code works it out, never the AI. -> what to say, or null */
function checkSum(t) {
  const s = digits(String(t).toLowerCase().replace(/[\u2019]/g, "'")), m = s.match(/((?:\d+(?:\.\d+)?) ?(?:(?:plus|minus|times|divided by|multiplied by|[-+*/x]) ?\d+(?:\.\d+)? ?)+)(?:is|equals|makes|=|gives) (-?\d+(?:\.\d+)?)\b(?!\s*(?:%|percent))/); if (!m || !/\b(?:right|correct|true|think|sure|isn't it|yes)\b|\?/.test(s) || /\b(?:remind|list|calendar)\b/.test(s)) return null;
  const v = work(m[1].trim()); if (!v) return null; const got = Number(String(v.text).replace(/,/g, '')); if (!Number.isFinite(got)) return null; if (Math.abs(got - +m[2]) < 1e-9) return `Quite right, {sir}. It is ${v.text}.`; return `Not quite, {sir}. It is ${v.text}${/(?:plus|minus|[-+])/.test(m[1]) && /(?:times|divided|multiplied|[*/x])/.test(m[1]) ? ', because times and divided go before plus and minus' : ''}.`;
}
module.exports = { trim, checkSum, Manner, mood, kind, note, warmth, FACTS };
