'use strict';
// Several wishes in one sentence: "open Firefox, pause the music and add bread to my list" -> three parts, done one after another.
// Careful on purpose: every part must begin like something he can do. "Remind me to buy bread and milk" stays one wish.
const A = require('./arrange'), Y = require('./arrangesay'), M = require('./music');

const CONN = '(?:oh and|after that|afterwards|and|then|also|plus|finally|lastly)';
const BREAK = new RegExp(` ?[.;!?]+ (?:${CONN} )*| ?, (?:${CONN} )*| (?:oh and|after that|afterwards|and|then|also|plus|as well as) (?:${CONN} )*`, 'gi');
const LEAD = /^(?:(?:hey|hi|ok|okay|alright|alfred|um|uh|oh|so|well|please(?: to)?|and|also|then|next(?! (?:song|track)\b)|first(?:ly)?|second(?:ly)?|third(?:ly)?|fourth|last(?! (?:song|track)\b)(?:ly)?|finally|after that|(?:can|could|would|will) you|you|i (?:want|need|would like|'d like) you to|i need (?:two|three|four|a few|some|a couple of) things|(?:two|three|four|a few|a couple of) things|do (?:two|three|a few) things(?: for me)?)\b[,:]? )+/i;
const CORRECT = /\b(?:wait|hold on),? no\b|\bno,? (?:wait|sorry|forget (?:that|it)|actually|never ?mind|scratch that|cancel that|i mean|i meant)\b|\b(?:forget that|scratch that|never ?mind|cancel that|sorry no|actually no|i mean|i meant|rather than|instead)\b|(?:,|\.) (?:no|sorry|actually),/i;

const LIST = '(?:list|to-?do|calendar|diary|schedule)';
const MON = '(?:monitor|screen|display|tv)';
const MON_POS = '(?:other|main|left|right|middle|next|first|second|third|primary|secondary|1st|2nd|3rd)';
const MON_NUM = '(?:one|two|three|four|1|2|3|4)';
const MON_DEST = `(?:the |my )?(?:(?:${MON_POS} )?${MON}(?: ${MON_NUM})?|(?:left|right|middle|main pc|laptop|centre|center)(?: (?:side|half|monitor|screen))?)`;
const NUMW = '(?:\\d+(?:\\.\\d+)?|zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million|half|quarter)';
const NUM = `${NUMW}(?:[\\s-]+${NUMW}){0,5}`;
const OP = '(?:x|times|multiplied by|plus|minus|divided by|over|[-+*/]|percent of|% of)';
const UNIT = '(?:seconds?|secs?|minutes?|mins?|hours?|hrs?)';

const START = new RegExp('^(?:' + [
  '(?:cancel|stop|delete|clear|turn off) (?:the |my )?(?:timer|alarm)s?',
  `(?:(?:set|start|make|create|put on)|(?:i )?need) (?:a |an |the |my |another )?${NUM}[ -]${UNIT} (?:timer|alarm)(?: .+)?`,
  `(?:(?:set|start|make|create)|(?:i )?need) (?:a |an |the |my |another )?(?:timer|alarm) (?:(?:for|at|in) )?(?:${NUM}|\\d+:\\d\\d|noon|midnight)(?: .*)?`,
  '(?:remind me|(?:set|make|create|add) (?:a |another )?reminder) (?:.+ )?(?:to|that|about) \\S.*',
  'wake me\\b.+',
  `(?:add|put) .+ (?:to|on|in) (?:my |the )?(?:[\\w-]+ )?${LIST}\\b.*`,
  '(?:tick|cross|check) off .+|tick .+',
  '(?:take|make|write|save)(?: down)? (?:a |another )?note(?:\\s*:\\s*|\\s+that\\s+|\\s+(?!that\\b|please$))\\S.*',
  '(?:note|write)(?: down)? that \\S.*',
  '(?:pause|resume|stop|unpause|continue)(?: (?:the |my )?(?:music|song|track|video))?',
  'make (?:the |my )?(?:music|song|track|video) stop',
  '(?:play|put on)(?: me)? (?:the )?(?:next|previous) (?:song|track)',
  '(?:play|put on)(?: me)? (?:the |a )?(?:song|track|album) .+',
  "(?:play|put on)(?: me)?(?: some| a bit of| the| my| a)? (?:[\\w'-]+ ){0,4}(?:music|jazz|rock|dnb|lo-?fi|songs|pop|metal|techno|house|classical|chill|blues|playlist)(?: .*)?",
  '(?:the )?(?:next|previous) (?:song|track)|skip (?:to )?(?:this |the )?(?:next )?(?:song|track)',
  'turn (?:it |the volume |the music |the sound |volume |sound )?(?:up|down|louder|quieter|more quiet|more loud)(?: .*)?',
  'turn (?:up|down) (?:the |my )?(?:volume|sound|music)(?: .*)?',
  '(?:turn|set|put|make|lower|raise) (?:the |my )?(?:volume|sound) (?:to|at|by) .+',
  `make (?:the |my )?(?:volume|sound) (?:${NUM}(?: ?(?:%|percent))?|louder|quieter|higher|lower|more quiet|more loud)`,
  '(?:lower|raise) (?:the |my )?(?:volume|sound)(?: (?:a bit|a little|slightly))?',
  '(?:un)?mute(?: (?:the |my )?(?:sound|volume|audio|music|pc|computer))?',
  'louder|quieter|lock (?:my |the )?(?:pc|computer|screen)',
  "(?:tell me |say |show me |check )?(?:(?:the |today'?s )(?:time|date|weather(?: forecast)?)(?: .*)?|(?:a |one )?(?:(?:quick|funny|good|dad) )?joke|something funny)",
  "(?:tell me |say |show me )?what(?:'s| is) (?:the |today'?s )?(?:time|date|weather)(?: .*)?",
  '(?:tell me |say |show me )?what (?:time|day|date)(?: of the week)? (?:(?:is it|it is|is today|(?:do )?we have)(?: .*)?|is .+)',
  '(?:is|will) it(?: going to)? (?:be )?(?:rain|snow|cold|warm|hot|windy|sunny|cloudy|freezing|raining|snowing)(?: .*)?',
  "(?:tell me|check) if (?:it(?:(?:'s| is| will)(?: going to)?)? [^,.;!?]{0,40}(?:rain|snow|cold|warm|hot|windy|sunny|cloudy|freezing)(?: .+)?|(?:rain|snow) .+)",
  `(?:tell me |show me |read me |read out )?(?:what(?:'s| is| do i have| have i got) (?:on|in)? ?(?:my |the )?(?:[\\w-]+ )?(?:${LIST}|today|tomorrow|this week|next).*)`,
  '(?:tell me )?what (?:do i have|have i got)(?: on)?\\b.*',
  'what are my .+',
  '(?:show|read|open|check|read out|tell me)(?: me)? (?:my |the )?(?:(?:latest|last|newest|unread|new) )?(?:notes?|e-?mails?|mail|inbox|reminders?|list|to-?do(?: list)?|shopping list|calendar|day|memories|settings)\\b.*',
  '(?:do i have|have i got|are there) (?:any(?:thing)? )?(?:(?:new|unread) )?(?:e-?mails?|mail|reminders?|meetings?|events?|appointments?|on my calendar|in my calendar)\\b.*',
  'any (?:new )?(?:e-?mails?|mail|reminders?)\\b.*',
  "(?:am i|check if i(?:'m| am)) free\\b.*",
  '(?:check|tell me|see) when (?:my |the )?(?:next )?(?:meeting|event|appointment)\\b.*',
  'check if [^,.;!?]{0,80}(?:e-?mail|mail|inbox|wrote|sent|messag|free|meeting|event).*',
  `(?:move|go|fly|float|come|hop|jump)(?: yourself| you)?(?: over| back)? to ${MON_DEST}`,
  `(?:put|move|send|bring|open|place) .+ (?:on|to|onto|in) ${MON_DEST}`,
  `(?:(?:tell me |calculate )?(?:what(?:'s| is)|how much is)|calculate) ${NUM}(?: ?${OP} ?${NUM}){1,3}`,
  '(?:flip a coin|roll a dic?e)|good ?night|good morning|(?:hide|disappear|go away|stay hidden)'
].join('|') + ')$', 'i');

const OPEN = /^(open|close|launch|start|quit) (?:up )?(?:the |my )?(.+)$/i;
const NAMES = /^(?:youtube|google|gmail|netflix|wikipedia|calculator|notepad|settings|my day|calendar|memories|chat|file explorer|snipping tool|task manager|terminal|browser|[\w ]*(?:project|folder))$/i;
const BOX = /^(?:remind me|(?:set|make|create|add) (?:a |another )?reminder|(?:take|make|write|save)(?: down)? (?:a |another )?note|(?:note|write)(?: down)? that|wake me|add |put .+ list)/i;
const REMIND_NOTE = /^(?:remind me|(?:set|make|create|add) (?:a |another )?reminder|(?:take|make|write|save)(?: down)? (?:a |another )?note|(?:note|write)(?: down)? that)/i;
const TIMER_REASON = /^(?:(?:set|start|make|create)|(?:i )?need) (?:a |an |the |my |another )?(?:timer|alarm)\b.+\bso (?:i|we|that)\b/i;
const SAFE_IF = /\b(?:check(?: (?:my |the )?(?:e-?mails?|mail|inbox|calendar))?|see|tell me|find out) if\b/gi;
const GLUE = / (?=(?:open|close|launch|start|quit|pause|resume|stop|unpause|continue|play|put|skip|next|previous|turn|set|make|lower|raise|mute|unmute|louder|quieter|lock|tell|show|read|check|add|tick|cross|take|write|save|note|remind|wake|move|go|fly|float|come|hop|jump|send|bring|place|cancel|delete|what(?:'s| is| time| day| date| are)|how much|is it|will it|am i|do i|have i|are there|calculate|flip a coin|roll a dic?e|good ?night|good morning|hide|disappear)\b)/gi;
const DANGLE = /\b(?:to|that|for|and|or|of|the|a|an|my|your|his|her|our|their|if|when|where|so|because|whether|who|what|which|about|with|from|into|onto|at|in|on|not|don't|do not|never|before|after|called|named|will|would|could|should|can|may|might|must)$/i;

const trim = x => String(x || '').replace(/\s+/g, ' ').trim().replace(LEAD, '').replace(/[\s,.;!?]+$/, '').replace(/,? (?:please|for me|as well|too)$/i, '').trim();

/** Is this alone something he does? known(name): a program, website or folder he can open */
function clear(p, known = () => false) {
  const s = String(p || '').replace(/\s+/g, ' ').trim();
  if (!s) return false;
  if (START.test(s) || M.ask(s)) return true;
  const o = s.match(OPEN);
  if (o) return o[2].split(/\s*,\s*(?:and\s+)?|\s+(?:and|as well as)\s+/i).every(n => { const k = n.replace(/^(?:the |my )/i, ''); return known(k) || NAMES.test(n) || NAMES.test(k); });
  const z = Y.wide(s);
  return !!(A.ask(z) || A.ask(Y.say(z)));
}

const arranges = p => { const z = Y.wide(p), r = A.ask(z) || A.ask(Y.say(z)); return !!r; };

// Cut a chunk with no "and" or comma only when every piece is clear on its own
function bare(chunk, known) {
  const clean = trim(chunk);
  if (!clean || TIMER_REASON.test(clean)) return null;
  const pos = [0];
  for (const m of clean.matchAll(GLUE)) {
    const idx = m.index + m[0].length;
    if (idx <= 0 || idx >= clean.length) continue;
    const before = clean.slice(0, m.index).trim();
    if (!before || /[:;,]$/.test(before) || DANGLE.test(before)) continue;
    pos.push(idx);
    if (pos.length > 18) break;
  }
  if (pos.length < 2) return null;
  pos.push(clean.length);
  const n = pos.length;
  const dp = new Array(n).fill(null);
  dp[0] = [];
  for (let i = 1; i < n; i++) {
    for (let j = 0; j < i; j++) {
      if (!dp[j] || dp[j].length >= 7) continue;
      if (j === 0 && i === n - 1) continue;
      const piece = trim(clean.slice(pos[j], pos[i]));
      if (!piece || DANGLE.test(piece) || !clear(piece, known)) continue;
      const cand = dp[j].concat(piece);
      if (!dp[i] || cand.length > dp[i].length) dp[i] = cand;
    }
  }
  return dp[n - 1] && dp[n - 1].length > 1 ? dp[n - 1] : null;
}

const canClear = (p, known) => clear(p, known) || !!bare(p, known);

/** The parts, two to seven, or null when it is one wish */
function split(text, known = () => false) {
  const t = String(text || '').replace(/\s+/g, ' ').trim();
  if (t.length < 12 || t.length > 500 || /["\u201c\u201d]|\bbecause\b/i.test(t) || CORRECT.test(t)) return null;
  if (/\bif\b/i.test(t.replace(SAFE_IF, ''))) return null;
  const whole = trim(t);
  if (!whole || arranges(whole) && !/\bopen\b/i.test(whole)) return null;

  const bits = [], seps = [];
  let at = 0;
  for (const m of whole.matchAll(BREAK)) {
    if (m.index <= at) continue;
    bits.push(whole.slice(at, m.index));
    seps.push(m[0]);
    at = m.index + m[0].length;
  }
  bits.push(whole.slice(at));
  if (bits.length > 14) return null;

  // A bit that does not begin like a wish belongs to the one before it
  const out = [bits[0]], absorbed = [false];
  for (let i = 1; i < bits.length; i++) {
    const p = trim(bits[i]), last = trim(out.at(-1)), sep = seps[i - 1];
    let open = canClear(p, known);
    // "add bread | , cheese and apples to my list": what follows may complete it
    let more = p, j = i;
    while (!open && j + 1 < bits.length && j - i < 4) {
      j++;
      more += seps[j - 1] + bits[j];
      if (/^(?:add|put|play|open|close|move|send|set|remind me|take a note|write|save|tick|cross|what|how)\b/i.test(p) && clear(trim(more), known)) {
        open = true;
        break;
      }
      if (clear(trim(bits[j]), known)) break;
    }
    const strong = /[.;!?]|\b(?:after that|afterwards|also|plus|oh and|finally|lastly)\b/i.test(sep);
    if (open && !strong) {
      if (TIMER_REASON.test(last)) open = false;
      if (open && BOX.test(last) && /^(?:put|add) (?:it|that|this)\b/i.test(p)) open = false;
      if (open && !(/^open /i.test(p) && /^remind me/i.test(last) && clear(p, known)) && !/^(?:add|put) .+ (?:to|on) (?:my |the )?(?:[\w-]+ )?(?:list|to-?do)\b/i.test(trim(more)) && REMIND_NOTE.test(last) && (absorbed.at(-1) || /^ and $/i.test(sep))) {
        if (!/^(?:tell me|what(?:'s| is| day| time| date| are)|how much|am i|do i have|have i got|is it|will it|check (?:if|when|(?:my |the )?(?:e-?mails?|mail|inbox|calendar|weather|to-?do|shopping|unread))|read (?:my |the )?(?:latest |last |unread )?(?:e-?mails?|mail|to-?do|shopping|notes?|reminders?)|add .+ (?:to|on|in) .*(?:list|calendar)|(?:un)?mute|skip|(?:the )?next (?:song|track)|(?:set|make|need) (?:a )?timer)/i.test(p)) open = false;
      }
      if (open && REMIND_NOTE.test(last) && /^(?:pause|stop|resume|continue|tick|cross|move|go|come|hide|start|quit|close|send|bring|place|put (?!.*\blist\b))/i.test(trim(more)) && !/^(?:pause|stop|resume) (?:the )?(?:music|song|track)$/i.test(p) && !/^(?:open|close|launch|quit) /i.test(p) && !/^(?:move|go|come|hop|jump)\b.*(?:monitor|screen|display)/i.test(p)) open = false;
    }
    if (/^remind me\b/i.test(p) && /\b(?:before|earlier|ahead|beforehand|of it|about it|about that)\b/i.test(p)) open = false;
    if (open && canClear(last, known)) {
      out.push(more !== p && j > i ? more : bits[i]);
      absorbed.push(false);
      if (more !== p && clear(trim(more), known) && !clear(p, known)) i = j;
    } else {
      out[out.length - 1] += sep + bits[i];
      absorbed[absorbed.length - 1] = true;
    }
  }

  const parts = [];
  for (const item of out) {
    const b = bare(item, known);
    if (b) parts.push(...b);
    else parts.push(trim(item));
  }
  const l = parts.filter(Boolean).map(p => OPEN.test(p) ? p.replace(/\s+as well as\s+/gi, ' and ') : p);
  if (l.length < 2 || l.length > 7 || !l.every(p => clear(p, known))) return null;

  // Windows and music for monitors go together, so that "undo" takes all of it back
  const z = [l[0]];
  for (const p of l.slice(1)) {
    // "open Paint, move it to the second screen" is one thing: open Paint on the second screen
    const o = z.at(-1).match(/^open (?:up )?(?:the |my )?([^,]+)$/i), mv = p.match(/^(?:move|put|send|bring) (?:the |my )?(.+?) (?:to|on|onto|over to) (.+)$/i);
    if (o && mv && (/^(?:it|that|this)$/i.test(mv[1]) || mv[1].toLowerCase() === o[1].toLowerCase()) && arranges(`open ${o[1]} on ${mv[2]}`)) { z[z.length - 1] = `open ${o[1]} on ${mv[2]}`; continue; }
    if (arranges(p) && arranges(z.at(-1)) && arranges(`${z.at(-1)}, and ${p}`)) z[z.length - 1] += `, and ${p}`;
    else z.push(p);
  }
  return z.length > 1 || l.length > 1 && /^open /i.test(z[0]) ? z : null;
}

/** The same wish in the words he knows. Only when it is the whole sentence */
const PLAIN = [[/^tell me (?:one |a |another )?(?:something funny|(?:one |a )?(?:funny |quick |good )*joke)$/i, 'tell me a joke'], [/^(?:make|turn|switch) (?:the |my )?music (?:stop|off)$/i, 'pause the music'], [/^(?:tell me )?how much is (.+ (?:times|plus|minus|divided by|percent of|[x+*\/-]) .+)$/i, 'what is $1'],
  [/^check (?:if|whether) ([a-z]+) (?:has |have )?(?:e-?mailed|written to|wrote(?: to)?) me$/i, 'any emails from $1'], [/^what time (?:do )?(?:we|you) have(?: now)?$/i, 'what time is it'], [/^turn (?:the )?volume (?:more )?(?:quiet|quieter|lower)$/i, 'turn the volume down'],
  [/^(?:is it|will it be) (?:cold|warm|hot|windy|sunny|cloudy|freezing)(?: (?:outside|today|tomorrow|tonight|now))*$/i, "what's the weather"], [/^(?:tell me|check) if (?:it will |it is going to |it's going to )?(?:rain|snow)s?(?: (?:comes?|is coming))?(?: (?:today|tomorrow|tonight|later))*$/i, "what's the weather"]];
const plain = t => { const s = String(t || '').trim().replace(/[.!?]+$/, ''); for (const [re, to] of PLAIN) if (re.test(s)) return s.replace(re, to); return t; };
module.exports = { split, clear, plain };
