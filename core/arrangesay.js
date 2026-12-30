"use strict";

// Rewrites clumsy spoken sentences into forms that core/arrange.js understands.
// Pure string pre-pass: no OS calls, no clock, no randomness.

const MON_W = '(?:monitor|screen|display)';
const MON_Q = '(?:left|right|top|bottom|main|primary|secondary|other|first|second|third|fourth|1st|2nd|3rd|4th|side|big|small|middle|center|centre|external|extra|vertical|portrait|desk|laptop|tv|upper|lower)';
const MON_PHRASE = `(?:(?:the|my|our|that|this|a)\\s+)?(?:(?:${MON_Q}|main pc|main computer|\\d+)\\s+${MON_W}|${MON_W}\\s+(?:number\\s+|no\\s+|#\\s*)?(?:\\d+|one|two|three|four|left|right|main|tv)|(?:${MON_Q})\\s+one|tv|laptop|projector)`;
const MON_OR_THIS = `(?:(?:this|the)\\s+${MON_W}|${MON_PHRASE})`;
const MOVE_V = '(?:move|send|throw|push|shift|drag|bring|take|put|get|pop|snap|stick|place|transfer|chuck|toss|slide|kick|flip|switch)';

const POLITE_Q = /^(?:(?:hey|hi|hello|ok|okay)\s+)?(?:alfred[\s,]+)?(?:can|could|would|will)\s+you\b/i;
const RE_QUESTION = /^(?:where|when|why|who|which|how|is|are|was|were|do|does|did|should|shall|have|has|had)\b|^what\b(?!\s+i(?:'m| am)\s+looking\s+at\b)|\b(?:what|which|who|where|when|why|how)\s+(?:is|are|was|were|do|does|did|should|would|can|could)\b/i;
const RE_BLOCK = /\b(?:volume|louder|quieter|softer|mute|unmute|your\s+voice|my\s+voice|talk|talking|speak|speaking|reply|answer|yourself|myself)\b/i;

// Words that mark a software app or window so physical-object phrases stay untouched.
const RE_APP_HINT = /\b(?:app|window|tab|browser|terminal|console|shell|editor|viewer|reader|client|player|spreadsheet|mail|notes?|notepad|word|excel|powerpoint|outlook|onenote|teams|slack|discord|zoom|chrome|firefox|edge|safari|brave|opera|code|vscode|vs\s+code|pdf|cal|explorer|spotify|vlc|steam|obsidian|notion|figma|obs|calculator|paint)\b/i;
const RE_NON_APP = /\b(?:speakers?|headphones?|headset|earphones?|earbuds?|airpods?|soundbar|bluetooth|milk|bread|eggs|groceries|files?|folders?|documents?|emails?|reminders?|lists?|meetings?|appointments?|wall|coffee|tea|volume|voice|alfred|yourself|myself)\b/i;

const SPLIT_KEEP = /(\s*,\s*(?:and\s+then|and\s+also|then|also|and)\s+|\s+(?:and\s+then|and\s+also|then|also)\s+|\s*[,;]\s*|\s+and\s+)/i;
const PART_LEAD = /^((?:(?:hey|hi|hello|ok|okay)\s+)?(?:alfred[\s,]+)?(?:(?:can|could|would|will)\s+you(?:\s+please)?\s+|i\s+(?:want|would like)\s+(?:you\s+to|to)\s+|(?:please|kindly|just|go ahead and)[\s,]+)*)/i;
const PART_TAIL = /((?:[\s,]+(?:please|alfred|for me|thanks|thank you))*[.!?]*)$/i;
const POLITE_LEAD = '(?:(?:hey|hi|hello|ok|okay)\\s+)?(?:alfred[\\s,]+)?(?:(?:can|could|would|will)\\s+you(?:\\s+please)?\\s+|i\\s+(?:want|would like)\\s+(?:you\\s+to|to)\\s+|(?:please|kindly|just|go ahead and)[\\s,]+)*';

function isApp(raw) {
  const s = raw.trim();
  if (!s || s.split(/\s+/).length > 4) return false;
  return RE_APP_HINT.test(s) && !RE_NON_APP.test(s);
}

// Rules run on the whole sentence before splitting into parts.
const WHOLE_RULES = [
  [/^(?:uh+|um+|erm|ah+|hmm|well)\b[\s,]+/i, ''],
  [/\bfile\s+explorer\b/gi, 'explorer'],
  [/\bcalendar\s+(?:app|window)\b/gi, 'cal'],
  [/\bchat\s+window\b/gi, 'chat client'],
  [new RegExp(`\\bsettings\\b(?=\\s+(?:over\\s+)?(?:on|onto|to|in)\\s+${MON_PHRASE})`, 'gi'), 'windows settings'],
  [
    new RegExp(`^(${POLITE_LEAD})take\\s+(.+?)\\s+and\\s+(move|send|throw|push|put|shift|drag|bring|slide|shove)\\s+(?:it|that|this)\\s+((?:back\\s+)?(?:over\\s+|up\\s+|down\\s+|across\\s+)?(?:to|onto|on|in)\\s+${MON_PHRASE})$`, 'i'),
    '$1$3 $2 $4'
  ],
  [
    new RegExp(`\\b(?:get|take|move|push|clear)\\s+([^,;]+?)\\s+off\\s+(?:my|the|this)\\s+${MON_W}(?:\\s*,\\s*(?:just\\s+)?(?:minimise|minimize|hide)\\s+(?:it|that|this))?`, 'gi'),
    'minimize $1'
  ],
  [
    /^(.+?)\s*,\s*i\s+(?:do not|don't|dont)\s+need\s+(?:it|that|this)(?:\s+(?:right\s+now|for\s+now|anymore))?[.!]*$/i,
    (m, head) => (isApp(head) ? head : m)
  ],
  [
    /\b(?:put|place|arrange|tile|show)\s+(?:these\s+)?(?:two|2|both)\s+(?:windows|apps)\s+(?:next to each other|beside each other|side[\s-]by[\s-]side)[\s,:]+([^,;]+?)\s+(?:on\s+(?:the\s+)?)?left\s+and\s+([^,;]+?)\s+(?:on\s+(?:the\s+)?)?right\b/gi,
    'put $1 beside $2'
  ],
  [
    /\b(?:put|place|have|snap|move|stick|show)\s+([^,;]+?)\s+on\s+(?:the\s+)?one\s+side\s+and\s+([^,;]+?)\s+on\s+the\s+other(?:\s+side)?\b/gi,
    (m, a, b) => (isApp(a) && isApp(b) ? `put ${a} beside ${b}` : m)
  ],
  [
    /\bside[\s-]by[\s-]side\s+([^,;]+?)\s+and\s+([^,;]+?)(?=\s+(?:please|for me|thanks|thank you)\b|\s*[,;.!?]|$)/gi,
    (m, a, b) => (isApp(a) && isApp(b) ? `put ${a} beside ${b}` : m)
  ],
  [
    new RegExp(`\\bsplit\\s+${MON_OR_THIS}\\s+(?:between|with)\\s+([^,;]+?)\\s+and\\s+([^,;]+?)(?=\\s+(?:please|for me|then|also)\\b|\\s+and\\s+(?:${MOVE_V}|open|start|play|change|route|use|minimise|minimize|maximise|maximize|pair|split|make)\\b|\\s*[,;.!?]|$)`, 'gi'),
    'put $1 beside $2'
  ],
  [
    new RegExp(`\\b(?:make|have|let)\\s+([^,;]+?)\\s+and\\s+([^,;]+?)\\s+share\\s+(?:the\\s+|this\\s+)?${MON_W}(?:\\s+(?:half and half|equally|50[\\s/-]?50))?\\b`, 'gi'),
    'put $1 beside $2'
  ],
  [
    /\b(?:put|place|open|show|pair)\s+([^,;]+?)\s+together\s+with\s+([^,;]+?)\s+in\s+split(?:\s+(?:view|screen))?\b/gi,
    'put $1 beside $2'
  ],
  [
    new RegExp(`\\bpair\\s+([^,;]+?)\\s+(?:with\\s+([^,;]+?)(?:\\s+together)?|and\\s+([^,;]+?)\\s+together)(?:\\s+on\\s+${MON_OR_THIS})?(?=\\s+(?:please|for me|then|also)\\b|\\s+and\\s+|\\s*[,;.!?]|$)`, 'gi'),
    (m, a, b1, b2) => {
      const b = b1 || b2;
      return isApp(a) && isApp(b) ? `put ${a} beside ${b}` : m;
    }
  ]
];

// Rules run on each clause separately while keeping polite words and joiners intact.
const PART_RULES = [
  [
    /^((?:minimise|minimize|hide|shrink|maximise|maximize|expand|restore)\s+.+|(?:put|send|tuck|push|move|shove)\s+.+?\s+(?:away|out of the way))\s+(?:right now|for now|for a bit|for a second|for a moment)$/i,
    (m, head) => (isApp(head) ? head : m)
  ],
  [
    new RegExp(`^shove\\s+(.+?\\s+(?:back\\s+)?(?:over\\s+|up\\s+|down\\s+|across\\s+)?(?:to|onto|on|in)\\s+${MON_PHRASE})$`, 'i'),
    'push $1'
  ],
  [
    new RegExp(`^(${MOVE_V}\\s+.+?)\\s+in\\s+(${MON_PHRASE})$`, 'i'),
    '$1 on $2'
  ],
  [
    new RegExp(`^(?:make|have|let)\\s+(.+?)\\s+take(?:\\s+up)?\\s+(?:the\\s+)?(left|right|top|bottom)(?:\\s+(?:side|half|part))?(?:\\s+of\\s+(?:this|the)\\s+${MON_W})?$`, 'i'),
    (m, x, dir) => (isApp(x) || new RegExp(`\\b${MON_W}\\b`, 'i').test(m) ? `snap ${x} ${dir}` : m)
  ],
  [
    new RegExp(`(\\b(?:left|right|top|bottom)(?:\\s+(?:half|side|part))?\\s+of)\\s+this\\s+(${MON_W})$`, 'i'),
    '$1 the $2'
  ],
  [
    new RegExp(`^half(?:\\s+(?:a|the))?\\s+${MON_W}\\s+(?:on\\s+(?:the\\s+)?)?(left|right|top|bottom)(?:\\s+(?:side|half))?\\s+for\\s+(.+)$`, 'i'),
    'snap $2 $1'
  ],
  [/^blow\s+up\s+(.+?)\s+to\s+(?:the\s+)?(?:full[\s-]screen|full\s+size)$/i, 'maximize $1'],
  [
    new RegExp(`^(?:expand|stretch|grow|enlarge|widen)\\s+(.+?)\\s+(?:to\\s+fill|across|to\\s+cover)\\s+(?:the\\s+)?(?:(?:whole|entire|full)\\s+)?${MON_W}$`, 'i'),
    'maximize $1'
  ],
  [
    /^(?:make\s+)?(?:full[\s-]screen|full\s+size)\s+(?!or\b|and\b|vs\.?\b|versus\b|mode\b|is\b|are\b|was\b|if\b|when\b|what\b|how\b|why\b|on\b|in\b|of\b|for\b|to\b|with\b)(.+)$/i,
    (m, x) => (isApp(x) ? `maximize ${x}` : m)
  ],
  [/^tuck\s+(.+?)\s+out of the way$/i, (m, x) => (isApp(x) ? `put ${x} out of the way` : m)],
  [/^put\s+away\s+(.+)$/i, (m, x) => (isApp(x) ? `put ${x} away` : m)],
  [/^(minimise|minimize|hide)\s+everything$/i, '$1 all windows'],
  [
    new RegExp(`^run\\s+((?:some\\s+)?(?:[a-z0-9 -]+?\\s+)?(?:music|tunes|songs|beats|radio|playlist)\\s+(?:over\\s+)?(?:on|onto|to)\\s+${MON_PHRASE})$`, 'i'),
    'play $1'
  ],
  [/\b(?:(?:sound|audio)\s+)?output\s+device\b/i, 'audio output'],
  [/^(route|send|switch|change|move|put|redirect|output|flip|set)\s+all\s+(?:the\s+|my\s+)?((?:windows|system|pc|computer|desktop)\s+)?(sound|audio)\b/i, '$1 $2$3'],
  [/\b(sound output|audio output|sound|audio|output)\s+from\s+(?:the\s+|my\s+)?[a-z0-9]+(?:\s+[a-z0-9]+){0,2}\s+(?:back\s+)?(to|onto|on)\b/i, '$1 $2'],
  [/\b(sound output|audio output|sound|audio|output|playback device|playback)\s+back\s+(to|onto|on)\b/i, '$1 $2'],
  [/^((?:use|switch to|change to)\s+.+?)\s+for\s+(?:the\s+)?(?:windows\s+|system\s+|pc\s+)?(?:sound|audio)\s+output$/i, '$1 for audio'],
  [/^(?:make|set)\s+(.+?)\s+(?:as\s+)?(?:the\s+|my\s+)?(?:default\s+)?(?:audio|sound)\s+(?:output(?:\s+device)?|device)$/i, 'use $1 for audio']
];

function rewritePart(part) {
  const lead = (part.match(PART_LEAD) || [''])[0];
  let rest = part.slice(lead.length);
  const tail = (rest.match(PART_TAIL) || [''])[0];
  let core = rest.slice(0, rest.length - tail.length);
  if (!core) return part;
  for (const [re, rep] of PART_RULES) {
    core = core.replace(re, rep);
  }
  return lead + core + tail;
}

function say(text) {
  if (typeof text !== 'string') return text;
  const raw = text.trim();
  if (!raw) return text;
  if (/\?\s*$/.test(raw) && !POLITE_Q.test(raw)) return text;
  if (RE_QUESTION.test(raw) || RE_BLOCK.test(raw)) return text;

  let s = raw;
  for (const [re, rep] of WHOLE_RULES) {
    s = s.replace(re, rep);
  }

  const tokens = s.split(SPLIT_KEEP);
  for (let i = 0; i < tokens.length; i += 2) {
    tokens[i] = rewritePart(tokens[i]);
  }
  const out = tokens.join('');
  return out === raw ? text : out;
}

/**
 * The whole desk in one go: "music on my main screen, the TV screen? Put Discord on my second monitor, on the middle, and
 * put my project on the right side". A monitor said twice is one monitor (the second name counts), and between other
 * monitors "the right side" is the monitor on the right, not half a screen.
 */
const SPOT = 'left|right|middle|centre|center|tv|television|main|second|third|other|top|bottom|laptop', SCR = '(?:monitor|screen|display|tv)', DO = 'put|move|send|open|play|bring|place|show|change|switch|set|make', LEAD_W = '(?:(?:can|could|would|will) you(?: please)? |please |just |you |i (?:want|would like) (?:you )?to )';
function wide(text) {
  let s = String(text || '').trim(); if (s.length > 400) return text;
  s = s.replace(new RegExp(`[?.!;]\\s+(?:and |then |also )*(?=(?:${LEAD_W})*(?:${DO})\\b)`, 'gi'), ', ');
  s = s.replace(new RegExp(`\\b(on|to|onto|in) (?:my |the )?(?:[a-z0-9]+ )?${SCR},? (?:so |that is |that's |which is )?(?:(?:on|in|to) )?(?:the |my )(${SPOT})(?: (?:one|side|${SCR}))?(?=[,?.!]| and |$)`, 'gi'), (_, p, x) => `${p} the ${x} monitor`).replace(/\btv monitor\b/gi, 'TV').replace(/\btelevision monitor\b/gi, 'TV');
  const parts = s.split(/\s*,\s*(?:and\s+)?|\s+and\s+/i).filter(Boolean); if (parts.length < 2) return s === String(text).trim() ? text : s;
  const place = new RegExp(`\\b(?:on|to|onto|in) (?:the |my )?(?:(?:[a-z0-9]+ )?${SCR}|middle|centre|center)(?: (?:monitor|screen|display))?\\??$`, 'i'), n = parts.filter(p => place.test(p)).length, verb = (s.match(new RegExp(`^(?:(?:alfred|can|could|would|will|you|please),? )*(put|move|send|place)\\b`, 'i')) || [])[1];
  if (!n) return s === String(text).trim() ? text : s;
  const out = parts.map((p, i) => {
    if (n >= 2 || parts.length > 2) p = p.replace(/\b(?:on|to|in|at) (?:the |my )?(left|right)(?: (?:hand )?side)?(\??)$/i, 'on the $1 monitor$2');
    p = p.replace(/\b(?:on|in|to|at) (?:the |my )?(middle|centre|center)(\??)$/i, 'on the middle monitor$2');
    const has = new RegExp(`^(?:then |also )?(?:${LEAD_W})*(?:${DO}|close|quit|launch|start|minimi[sz]e|maximi[sz]e|hide|keep|leave)\\b`, 'i'), dest = new RegExp(`\\b(?:on|to|onto|in) (?:the |my )?(?:(?:[a-z0-9]+ )?${SCR}|${SPOT})(?: (?:hand )?side| ${SCR})?\\??$`, 'i');
    return i && verb && !has.test(p) && dest.test(p) ? `${verb} ${p.replace(/^(?:then|also)\s+/i, '')}` : p;
  });
  return out.join(', and ');
}

module.exports = { wide, say };
