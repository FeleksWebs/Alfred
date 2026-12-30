"use strict";

// Understands window, monitor, sound and music requests and works out rectangles.
// Pure functions only: does not touch the OS or move anything itself.

const MAX_STEPS = 5;
const FILL_TOL = 20;

const MOVE_V = 'move|send|throw|push|shift|drag|bring|take|put|get|pop|snap|stick|place|transfer|chuck|toss|slide|kick|flip|switch';
const OPEN_V = 'open|launch|start|pull up|bring up|load|fire up|pop open';
const PREP = '(?:back\\s+)?(?:over\\s+|up\\s+|down\\s+|across\\s+)?(?:to|onto|on)';
const MON_W = '(?:monitor|screen|display)';
const MON_Q = '(?:left|right|top|bottom|main|primary|secondary|other|first|second|third|fourth|1st|2nd|3rd|4th|side|big|small|middle|center|centre|external|extra|vertical|portrait|desk|laptop|tv|upper|lower)';

const MON_ALIAS = {
  tv: 'tv',
  'main pc': 'main',
  'main computer': 'main',
  'main desktop': 'main',
  main: 'main',
  laptop: 'laptop',
  projector: 'projector'
};

const RE_MOVE = new RegExp(`^(?:${MOVE_V})\\s+(.+?)\\s+(?:${PREP})\\s+(.+)$`);
const RE_OPEN = new RegExp(`^(?:${OPEN_V})\\s+(.+?)\\s+(?:over\\s+)?(?:on|onto|to|in)\\s+(.+)$`);
const RE_SPLIT = /(?:\s*,\s*(?:and\s+then|and\s+also|then|also|and)\s+|\s+(?:and\s+then|and\s+also|then|also)\s+|\s*[,;]\s*|\s+and\s+)/;
const RE_VERB_START = new RegExp(`^(?:${MOVE_V}|${OPEN_V}|make|set|have|play|change|route|use|maximise|maximize|minimise|minimize|restore|tile|split|hide|shrink|expand|turn|redirect|output|close|quit|pause|stop|resume|remind|add|tell|what|check)\\b`);
const RE_SOUND_DEV = /\b(?:speakers?|headphones?|headset|earphones?|earbuds?|airpods?|buds|soundbar|dac|amp|amplifier|bluetooth|stereo|subwoofer|tv\s+(?:sound|audio|speakers?)|monitor\s+speakers?)\b/;
const RE_VOICE = /\b(?:talk|talking|speak|speaking|reply|answer|your\s+voice|my\s+voice|volume|louder|quieter|softer|mute|unmute)\b/;
const RE_SELF = /^(?:go|come|stay|walk|hop|jump|fly|follow|sit|stand)\b|\b(?:alfred|yourself|myself)\b/;
const RE_DOMAIN = /\b(?:files?|folders?|director(?:y|ies)|documents?|downloads?|emails?|reminders?|calendar|schedules?|shopping\s+list|to-?do|lists?|dentist|doctor|meetings?|appointments?|events?|milk|bread|eggs|groceries|alarms?|timers?|deadlines?|flights?|birthdays?|wall|coffee|tea)\b|\.(?:pdf|txt|docx?|xlsx?|csv|png|jpe?g|gif|zip|rar|mp[34]|mov|wav)\b/;
const RE_CHAT = /\b(?:was|were|is|are|isn't|wasn't|weren't|aren't|should|wouldn't|couldn't|didn't|doesn't|don't|do\s+not|never|yesterday|tonight|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/;
const RE_GENRE = /\b(?:music|tunes|songs|beats|radio|playlist|jazz|rock|pop|classical|lofi|lo-fi|blues|metal|hip\s+hop|piano|chill|ambient|folk|country|reggae|soul|funk|indie|techno|house|opera|acoustic|electronic|soundtrack)\b/;

const GENERIC_MUSIC = new Set(['', 'music', 'tunes', 'songs', 'something', 'anything', 'a song', 'a tune']);
const BAD_WHAT = new Set([
  'i', 'me', 'my', 'you', 'your', 'we', 'us', 'he', 'she', 'they', 'them',
  'tv', 'monitor', 'screen', 'display', 'sound', 'audio', 'output',
  'speakers', 'speaker', 'headphones', 'headset', 'soundbar',
  'something', 'anything', 'nothing', 'everything', 'someone',
  'here', 'there', 'now', 'top', 'bottom', 'left', 'right', 'full', 'small', 'back', 'normal'
]);

const SIZE_STATE = [
  [/^(?:full screen|full size|fill the (?:whole )?(?:screen|monitor|display)|maximised|maximized|big|as big as possible)$/, 'full'],
  [/^(?:small|minimised|minimized|tiny|away)$/, 'small'],
  [/^(?:normal|normal size|regular size|default size|restored|unmaximised|unmaximized)$/, 'back']
];

function cleanText(raw) {
  return raw
    .toLowerCase()
    .replace(/[\u2018\u2019`]/g, "'")
    .replace(/\bwhat\s+i'?m\s+looking\s+at\b/g, 'what i am looking at')
    .replace(/\bi'd\s+like\b/g, 'i would like')
    .replace(/\bfire\s+fox\b/g, 'firefox')
    .replace(/\byou\s+tube\b/g, 'youtube')
    .replace(/\bspot\s+ify\b/g, 'spotify')
    .replace(/\bdis\s+cord\b/g, 'discord')
    .replace(/\bt\.?\s+v\.?(?=\s|$|[,.!?])|\bt\.v\.?(?=\s|$|[,.!?])|\btee\s*vee\b|\btelevision\b|\btelly\b/g, 'tv')
    .replace(/\bmoniters?\b/g, 'monitor')
    .replace(/\bout\s+put\b/g, 'output')
    .replace(/\bhead\s+phones\b/g, 'headphones')
    .replace(/\bhead\s+set\b/g, 'headset')
    .replace(/\bsound\s+bar\b/g, 'soundbar')
    .replace(/\bfull[\s-]screen\b/g, 'full screen')
    .replace(/\bside[\s-]by[\s-]side\b|\b(?:next to|beside) each other\b/g, 'side by side')
    .replace(/^have (?=.+ (?:fill|full|on|side))/, 'make ')
    .replace(/^(?:make|put|set|bring) (.+?) (?:back )?(?:to )?(?:its |the )?normal size(?: again)?$/, 'restore $1')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripPolite(text) {
  const hadQ = /\?\s*$/.test(text);
  let s = text.replace(/[.!?]+$/g, '').trim();
  let polite = false;
  let hadWish = false;
  let before;
  do {
    before = s;
    s = s.replace(/^(?:(?:hey|hi|hello|ok|okay)\s+)?alfred[\s,]+/, '');
    s = s.replace(/^(?:please|kindly|just|go ahead and)[\s,]+/, '');
    if (/^(?:can|could|would|will)\s+you(?:\s+please)?\s+/.test(s)) {
      polite = true;
      s = s.replace(/^(?:can|could|would|will)\s+you(?:\s+please)?\s+/, '');
    } else if (/^i\s+(?:want|would like)\s+(?:you\s+to|to)\s+/.test(s)) {
      s = s.replace(/^i\s+(?:want|would like)\s+(?:you\s+to|to)\s+/, '');
    } else if (/^i\s+(?:want|would like)\s+/.test(s)) {
      hadWish = true;
      s = s.replace(/^i\s+(?:want|would like)\s+/, '');
    } else if (/^you\s+/.test(s) && RE_VERB_START.test(s.replace(/^you\s+/, ''))) {
      s = s.replace(/^you\s+/, '');
    }
    s = s.replace(/(?:[\s,]+(?:please|alfred|for me|thanks|thank you))+$/, '').trim();
  } while (s !== before);
  return { text: s, hadQ, polite, hadWish };
}

function parseMonitor(raw) {
  let s = raw.trim().replace(/^(?:the|my|our|that|this|a)\s+/, '').trim();
  if (!s) return null;
  if (MON_ALIAS[s]) return MON_ALIAS[s];
  if (/^[a-z0-9]+(?:\s+[a-z0-9]+)?\s+tv$/.test(s)) return s;

  let m = s.match(new RegExp(`^(${MON_Q}|main pc|main computer|\\d+)\\s+${MON_W}$`));
  if (m) return MON_ALIAS[m[1]] || m[1];

  m = s.match(new RegExp(`^${MON_W}\\s+(?:number\\s+|no\\s+|#\\s*)?(\\d+|one|two|three|four|left|right|main|tv)$`));
  if (m) return m[1];

  m = s.match(new RegExp(`^(${MON_Q})\\s+one$`));
  if (m) return MON_ALIAS[m[1]] || m[1];

  return null;
}

function parseHalf(raw) {
  let s = raw.trim().replace(/^the\s+/, '').trim();
  if (new RegExp(`\\b${MON_W}\\b`).test(s) && !/\bof\s+(?:the\s+)?(?:monitor|screen|display)$/.test(s)) {
    return null;
  }
  s = s.replace(/\s+of\s+(?:the\s+)?(?:monitor|screen|display)$/, '').trim();
  s = s.replace(/\s+(?:half|side|part)$/, '').trim();
  return /^(?:left|right|top|bottom)$/.test(s) ? s : null;
}

function cloneWhat(w) {
  return w && w.kind === 'app' ? { kind: 'app', name: w.name } : { kind: 'front' };
}

function prevWhat(ctx) {
  return cloneWhat(ctx && ctx.lastWhat);
}

function cleanAppName(raw) {
  let s = raw.trim();
  let before;
  do {
    before = s;
    s = s.replace(/^(?:the|my|our|a|an)\s+/, '').trim();
  } while (s !== before);
  s = s.replace(/^(?:window|app|application|program|tab)\s+/, '').trim();
  s = s.replace(/\s+(?:window|app|application|program|tab)$/, '').trim();
  if (/\s+browser$/.test(s)) s = s.replace(/\s+browser$/, '').trim();
  if (!s || BAD_WHAT.has(s) || RE_DOMAIN.test(s) || RE_SELF.test(s)) return null;
  const words = s.split(' ');
  if (words.length > 3 || words.some((w) => BAD_WHAT.has(w) && w !== 'music')) return null;
  if (/[a-z]\. [a-z]|\b(?:move|open|close|put|hop|jump|skip|play|set|turn|tell|remind|add|pause|mute|unmute)\b/.test(s)) return null; // a second wish, not a name
  if (!/^[a-z0-9][a-z0-9 +.#-]*$/.test(s)) return null;
  return s;
}

function parseWhat(raw, ctx) {
  const s = raw.trim();
  if (!s) return null;
  const tab = /\btab\b/.test(s);

  if (/^(?:it|that|that\s+(?:window|one|tab|app))$/.test(s)) {
    return { what: prevWhat(ctx), tab };
  }
  if (/^(?:this|this\s+(?:window|one|app|program|browser|tab|thing|page)|(?:the\s+|my\s+)?(?:current|active|front|focused|top)(?:\s+(?:window|tab|app|page))?|(?:the\s+|my\s+)?(?:current|this)\s+[a-z0-9 ]+\s+(?:tab|window)|the\s+(?:window|tab)|(?:the\s+(?:window|thing)\s+)?what\s+i\s+am\s+looking\s+at)$/.test(s)) {
    return { what: { kind: 'front' }, tab };
  }
  const name = cleanAppName(s);
  if (!name) return null;
  const appName = RE_GENRE.test(name) && /\b(?:music|tunes|songs|radio|playlist)$/.test(name) ? 'music' : name;
  return { what: { kind: 'app', name: appName }, tab };
}

function parsePair(part) {
  let m = part.match(/^(?:(?:put|place|snap|move|stick|show|arrange|line up|tile)\s+)?(.+?)\s+and\s+(.+?)\s+side by side$/);
  if (!m) m = part.match(/^(?:tile|split(?:\s+the)?\s+screen(?:\s+(?:with|between))?|split)\s+(.+?)\s+and\s+(.+?)$/);
  if (!m) m = part.match(/^(?:put|place|snap|move|stick|show)\s+(.+?)\s+(?:next to|beside|alongside)\s+(.+?)$/);
  if (!m) return null;
  const a = cleanAppName(m[1]);
  const b = cleanAppName(m[2]);
  return a && b && a !== b ? { do: 'pair', a, b } : null;
}

function cleanSoundTo(raw) {
  const s = raw.trim().replace(/^(?:the|my|our|a)\s+/, '').trim();
  if (!s || RE_DOMAIN.test(s) || RE_CHAT.test(s)) return null;
  const words = s.split(' ');
  if (words.length > 4 || !/^[a-z0-9][a-z0-9 -]*$/.test(s)) return null;
  return MON_ALIAS[s] || s;
}

function parseSound(part, ctx, hasToo) {
  if (/^(?:(?:switch|change|send|move|put|route|set|play)\s+)?(?:the\s+|my\s+)?(?:windows\s+|system\s+|pc\s+)?(?:sound output|audio output|sound|audio|output)(?:\s+(?:over\s+)?(?:there|to\s+it|on\s+it|on\s+there))?$/.test(part)) {
    if (!ctx.lastTo) return null;
    if (hasToo || ctx.prev) return { do: 'sound', to: ctx.lastTo };
    return null;
  }

  let m = part.match(/^(?:switch|change|set|send|route|move|put|play|redirect|point|output|flip|push|throw|bring)\s+(?:the\s+|my\s+)?(?:windows\s+|system\s+|pc\s+|computer\s+|desktop\s+)?(?:sound output|audio output|sound|audio|output|playback device|playback)\s+(?:over\s+)?(?:to|onto|on|through|via)\s+(.+)$/);
  if (!m) m = part.match(/^(?:the\s+|my\s+)?(?:windows|system|pc|computer|desktop)\s+(?:sound output|audio output|sound|audio|output)\s+(?:to|onto|on|through|via)\s+(.+)$/);
  if (!m) m = part.match(/^(?:the\s+|my\s+)?(?:sound output|audio output|sound|audio)\s+(?:to|onto|on|through|via)\s+(.+)$/);
  if (m) {
    const to = cleanSoundTo(m[1]);
    return to ? { do: 'sound', to } : null;
  }

  m = part.match(/^(?:use|switch to|change to)\s+(.+?)(?:\s+for\s+(?:the\s+)?(?:windows\s+|system\s+)?(?:sound|audio|output))?$/);
  if (m) {
    const explicit = /\s+for\s+(?:the\s+)?(?:windows\s+|system\s+)?(?:sound|audio|output)$/.test(part);
    const to = cleanSoundTo(m[1]);
    if (to && (explicit || RE_SOUND_DEV.test(to))) return { do: 'sound', to };
  }
  return null;
}

function cleanWish(raw) {
  let s = raw.trim().replace(/^(?:some|a bit of|a little|the|my|a)\s+/, '').trim();
  if (GENERIC_MUSIC.has(s)) return '';
  return s;
}

function parseMusic(part, allowVerbless) {
  if (/^(?:hit\s+)?(?:play|start playing|resume playing)$/.test(part)) {
    return { do: 'music', what: '', to: null };
  }
  let m = part.match(/^(?:play|start playing)\s+(.+)\s+(?:on|onto|to)\s+(.+)$/);
  if (m) {
    const to = parseMonitor(m[2]);
    if (!to) return null;
    return { do: 'music', what: cleanWish(m[1].replace(/\s+over$/, '')), to };
  }
  m = part.match(/^(?:play|start playing)\s+(.+)$/);
  if (m) {
    if (/\s+(?:on|onto|to)\s+/.test(m[1])) return null;
    return { do: 'music', what: cleanWish(m[1]), to: null };
  }
  const verb = allowVerbless ? '(?:(?:put|start|throw|pop|turn on|get)\\s+)?' : '(?:put|start|throw|pop|turn on|get)\\s+';
  m = part.match(new RegExp(`^${verb}(.+?)\\s+(?:over\\s+)?(?:on|onto|to)\\s+(.+)$`));
  if (m) {
    const obj = m[1].trim();
    const to = parseMonitor(m[2]);
    if (!to || /^(?:the|my)\s+(?:.+\s+)?(?:music|tunes|songs|radio|playlist)$/.test(obj)) return null;
    if (/^(?:some\s+)?(?:music|tunes|songs)$/.test(obj) || (/^some\s+/.test(obj) && RE_GENRE.test(obj)) || (RE_GENRE.test(obj) && /\b(?:music|tunes|songs|radio|playlist)$/.test(obj))) {
      return { do: 'music', what: cleanWish(obj), to };
    }
  }
  return null;
}

function parseOpen(part) {
  const m = part.match(RE_OPEN);
  if (!m) return null;
  const to = parseMonitor(m[2]);
  const name = cleanAppName(m[1]);
  return to && name ? { do: 'open', name, to } : null;
}

function matchState(raw) {
  for (const [re, how] of SIZE_STATE) {
    if (re.test(raw)) return how;
  }
  return null;
}

function parseSize(part, ctx, allowVerbless) {
  let m = part.match(/^(maximise|maximize|minimise|minimize|hide|shrink|restore|unmaximise|unmaximize|unminimise|unminimize|expand)(?:\s+(.+))?$/);
  if (m) {
    const v = m[1];
    const how = /^(?:restore|un)/.test(v) ? 'back' : /max|expand/.test(v) ? 'full' : 'small';
    if (!m[2]) return ctx.prev ? { do: 'size', what: prevWhat(ctx), how } : null;
    const w = parseWhat(m[2], ctx);
    return w ? { do: 'size', what: w.what, how } : null;
  }

  m = part.match(/^(?:put|send|tuck|push|move|shove)\s+(.+?)\s+away$|^(?:get|move|put)\s+(.+?)\s+out of the way$/);
  if (m) {
    const w = parseWhat(m[1] || m[2], ctx);
    return w ? { do: 'size', what: w.what, how: 'small' } : null;
  }

  m = part.match(/^(?:make|set|put|turn|return|have)\s+(.+)$/);
  if (m) {
    // "this window | full screen": the split is where the end is a known size
    for (let i = m[1].indexOf(' '); i !== -1; i = m[1].indexOf(' ', i + 1)) {
      const how = matchState(m[1].slice(i + 1).replace(/^(?:back\s+to|back|to|in|into|on)\s+/, ''));
      if (!how) continue;
      const w = parseWhat(m[1].slice(0, i).replace(/\s+(?:back|to|in|into|on)$/, ''), ctx);
      return w ? { do: 'size', what: w.what, how } : null;
    }
  }

  m = part.match(/^fill the (?:whole )?(?:screen|monitor|display)(?:\s+with\s+(.+))?$/);
  if (m) {
    if (!m[1]) return ctx.prev ? { do: 'size', what: prevWhat(ctx), how: 'full' } : null;
    const w = parseWhat(m[1], ctx);
    return w ? { do: 'size', what: w.what, how: 'full' } : null;
  }

  m = part.match(new RegExp(`^(?:${MOVE_V}|dock|tile)\\s+(.+?)\\s+(?:over\\s+)?(?:to|onto|on|in|into|at)\\s+(.+)$`));
  if (m) {
    const how = parseHalf(m[2]);
    if (how) {
      const w = parseWhat(m[1], ctx);
      return w ? { do: 'size', what: w.what, how } : null;
    }
  }

  m = part.match(/^(?:snap|dock|tile|push|move|put|stick)\s+(.+?)\s+(left|right|top|bottom)$/);
  if (m) {
    const w = parseWhat(m[1], ctx);
    return w ? { do: 'size', what: w.what, how: m[2] } : null;
  }

  if (ctx.prev || allowVerbless) {
    const stateOnly = matchState(part.replace(/^(?:go|make|back to)\s+/, ''));
    if (stateOnly && ctx.prev) return { do: 'size', what: prevWhat(ctx), how: stateOnly };
    m = part.match(/^(.+?)\s+(?:over\s+)?(?:to|onto|on|in|into|at)\s+(.+)$/);
    if (m) {
      const how = parseHalf(m[2]);
      if (how) {
        const w = parseWhat(m[1], ctx);
        return w ? { do: 'size', what: w.what, how } : null;
      }
    }
    m = part.match(/^(.+?)\s+(full screen|full size|normal size|back to normal)$/);
    if (m) {
      const how = matchState(m[2].replace(/^back to\s+/, ''));
      const w = parseWhat(m[1], ctx);
      return w && how ? { do: 'size', what: w.what, how } : null;
    }
  }
  return null;
}

function makeWinStep(w, to) {
  const step = { do: 'window', what: w.what, to };
  if (w.tab) step.tab = true;
  return step;
}

function parseWindow(part, ctx, allowVerbless) {
  let m = part.match(RE_MOVE);
  if (m) {
    const to = parseMonitor(m[2]);
    if (!to) return null;
    const w = parseWhat(m[1], ctx);
    return w ? makeWinStep(w, to) : null;
  }

  if (ctx.prev || allowVerbless) {
    m = part.match(new RegExp(`^(.+?)\\s+(?:${PREP})\\s+(.+)$`));
    if (m && !RE_VERB_START.test(part)) {
      const to = parseMonitor(m[2]);
      if (!to) return null;
      const w = parseWhat(m[1], ctx);
      if (!w) return null;
      if (ctx.prev && ctx.prev.do === 'open' && w.what.kind === 'app') {
        return { do: 'open', name: w.what.name, to };
      }
      return makeWinStep(w, to);
    }
  }
  return null;
}

function parseEllipsis(part, ctx) {
  if (!ctx.prev || RE_VERB_START.test(part)) return null;
  const name = cleanAppName(part);
  if (!name) return null;
  const what = { kind: 'app', name };
  if (ctx.prev.do === 'window') return { do: 'window', what, to: ctx.prev.to };
  if (ctx.prev.do === 'open') return { do: 'open', name, to: ctx.prev.to };
  if (ctx.prev.do === 'size') return { do: 'size', what, how: ctx.prev.how };
  return null;
}

function mergeParts(rawParts) {
  const out = [];
  for (let i = 0; i < rawParts.length; i++) {
    const a = rawParts[i];
    const b = rawParts[i + 1];
    if (b) {
      if (/\bside by side$/.test(b) && !/\b(?:on|to|onto|in)\b/.test(a)) {
        out.push(`${a} and ${b}`);
        i++;
        continue;
      }
      if (/^(?:tile|split(?:\s+the)?\s+screen(?:\s+(?:with|between))?|split)\s+[a-z0-9 ]+$/.test(a) && cleanAppName(b)) {
        out.push(`${a} and ${b}`);
        i++;
        continue;
      }
      const ma = a.match(new RegExp(`^(${MOVE_V}|${OPEN_V})\\s+([a-z0-9 ]+)$`));
      const mb = !RE_VERB_START.test(b) && b.match(new RegExp(`^(.+?)\\s+(${PREP})\\s+(.+)$`));
      if (ma && mb && !/\b(?:on|to|onto|in|away|full|left|right|top|bottom|small|normal)\b/.test(ma[2]) && parseMonitor(mb[3])) {
        out.push(`${ma[1]} ${ma[2]} ${mb[2]} ${mb[3]}`, `${ma[1]} ${mb[1]} ${mb[2]} ${mb[3]}`);
        i++;
        continue;
      }
    }
    out.push(a);
  }
  return out;
}

function parsePart(rawPart, ctx, allowVerbless) {
  const stripped = stripPolite(rawPart);
  let part = stripped.text;
  const verbless = allowVerbless || stripped.hadWish;
  if (!part) return null;
  if (RE_VOICE.test(part) || RE_DOMAIN.test(part) || RE_SELF.test(part) || RE_CHAT.test(part)) {
    return null;
  }
  const hasToo = /\s+(?:too|as well)$/.test(part);
  part = part.replace(/\s+(?:too|as well)$/, '').trim();
  if (!part) return null;

  return parsePair(part)
    || parseSound(part, ctx, hasToo)
    || parseMusic(part, verbless)
    || parseOpen(part)
    || parseSize(part, ctx, verbless)
    || parseWindow(part, ctx, verbless)
    || parseEllipsis(part, ctx);
}

// His own windows and lists belong to other code, and "move over" means Alfred himself
const OWN = /^(?:over|(?:my |the )?(?:day|today|day view|memor(?:y|ies)|time ?line|settings?|chat|circle|ring|lists?|to-?do.*|calendar|menu|buttons?|panels?|options|everything|all|alfred|you|yourself)|(?:those|these|with|on|in|at|from) .*)$/;
function ask(text) {
  const r = understand(text); if (!r) return null; const names = r.steps.flatMap(s => [s.what?.name, s.a, s.b, s.do === 'open' ? s.name : null]).filter(Boolean);
  return names.some(n => OWN.test(n)) ? null : r;
}
function understand(text) {
  if (typeof text !== 'string') return null;
  const cleaned = cleanText(text);
  if (!cleaned) return null;

  const { text: body, hadQ, polite, hadWish } = stripPolite(cleaned);
  if (!body || (hadQ && !polite)) return null;
  if (/^(?:where|when|why|who|which|how|is|are|was|were|do|does|did|should|shall|have|has|had|i|we|he|she|they)\b/.test(body)) {
    return null;
  }
  if (/^what\b/.test(body) && !/^what i am looking at\b/.test(body)) return null;

  const parts = mergeParts(body.split(RE_SPLIT));
  if (parts.length === 0 || parts.length > MAX_STEPS) return null;

  const steps = [];
  const ctx = { prev: null, lastTo: null, lastWhat: null };
  for (let i = 0; i < parts.length; i++) {
    const step = parsePart(parts[i], ctx, i === 0 && hadWish);
    if (!step) return null;
    steps.push(step);
    ctx.prev = step;
    if (step.to) ctx.lastTo = step.to;
    if (step.what) ctx.lastWhat = step.what;
    else if (step.do === 'open') ctx.lastWhat = { kind: 'app', name: step.name };
  }

  if (steps.length > MAX_STEPS) return null;
  const hasArrange = steps.some((s) => s.do !== 'music' || s.to !== null);
  return hasArrange ? { steps } : null;
}

function side(area, how) {
  if (!area) return null;
  const x = Math.round(area.x);
  const y = Math.round(area.y);
  const w = Math.max(0, Math.round(area.width));
  const h = Math.max(0, Math.round(area.height));
  const hw = Math.floor(w / 2);
  const hh = Math.floor(h / 2);

  if (how === 'full') return { x, y, width: w, height: h };
  if (how === 'left') return { x, y, width: hw, height: h };
  if (how === 'right') return { x: x + hw, y, width: w - hw, height: h };
  if (how === 'top') return { x, y, width: w, height: hh };
  if (how === 'bottom') return { x, y: y + hh, width: w, height: h - hh };
  return null;
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function placeAxis(wp, ws, fp, fs, tp, ts, newSize) {
  const fromSlack = fs - ws;
  const toSlack = ts - newSize;
  let pos;
  if (fromSlack > 0) {
    const ratio = clamp((wp - fp) / fromSlack, 0, 1);
    pos = tp + Math.round(ratio * toSlack);
  } else {
    const ratio = fs > 0 ? (wp + ws / 2 - fp) / fs : 0.5;
    pos = Math.round(tp + ratio * ts - newSize / 2);
  }
  return clamp(pos, tp, tp + toSlack);
}

function place(win, from, to) {
  if (!win || !from || !to) return null;
  const tx = Math.round(to.x);
  const ty = Math.round(to.y);
  const tw = Math.max(0, Math.round(to.width));
  const th = Math.max(0, Math.round(to.height));

  const filled =
    Math.abs(win.x - from.x) <= FILL_TOL &&
    Math.abs(win.y - from.y) <= FILL_TOL &&
    Math.abs((win.x + win.width) - (from.x + from.width)) <= FILL_TOL &&
    Math.abs((win.y + win.height) - (from.y + from.height)) <= FILL_TOL;

  if (filled) return { x: tx, y: ty, width: tw, height: th };

  const width = clamp(Math.round(win.width), 0, tw);
  const height = clamp(Math.round(win.height), 0, th);
  const x = placeAxis(win.x, win.width, from.x, from.width, tx, tw, width);
  const y = placeAxis(win.y, win.height, from.y, from.height, ty, th, height);
  return { x, y, width, height };
}

module.exports = { ask, place, side };
