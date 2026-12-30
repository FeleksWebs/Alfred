"use strict";

// Pure parser and helper for monitor purposes ("left", "middle", "right").
// No OS calls, no external packages, deterministic.

const SIDE_ORDER = { left: 0, middle: 1, right: 2 };
const SIDE_LABEL = { left: "Left", middle: "Middle", right: "Right" };

const QUESTION_START_RE = /^(?:is|are|am|was|were|do|does|did|can|could|will|would|should|has|have|had|what|which|where|when|who|why|how)\b/i;

const COMMAND_START_RE = /^(?:put|move|send|drag|snap|tile|throw|place|open|launch|start|run|close|kill|quit|hide|show|bring|switch|focus|swap|maximize|maximise|minimize|minimise|turn|go|walk|drive|look|check|find|search|play|pause|stop|call|text|email|message|remind|set|create|add|make|buy|get|grab|take|give|tell|ask|read|write|delete|remove|drop|forget|clear|list|todo)\b/i;

const MONITOR_WORD_RE = /\b(?:monitor|screen|display)s?\b/i;
const SINGLE_VERB_RE = /\b(?:for|belongs?|goes|go)\b/i;

const PLACE_RE = /\b(?:(on|in|to|at|for)\s+)?(?:(?:the|my)\s+)?(left|right|middle|center|centre)(?:\s+(?:hand\s+side|side))?(?:\s+(monitor|screen|display|one))?\b/gi;

const EDGE_START = new Set([
  "the", "my", "our", "your", "a", "an", "for", "of", "on", "in", "to",
  "is", "are", "be", "it", "its", "that", "this", "just", "only",
  "mostly", "some", "all", "any", "one", "ones", "monitor", "screen",
  "display", "stuff", "things", "thing"
]);

const EDGE_END = new Set([
  "the", "my", "a", "an", "for", "one", "ones", "monitor", "monitors",
  "screen", "screens", "display", "displays", "stuff", "things", "thing",
  "etc", "please", "too", "also", "is", "are", "goes", "go", "belongs",
  "belong", "side"
]);

// Words that cannot be the only words in a monitor name.
const BANNED_WORDS = new Set([
  // Position and direction
  "left", "right", "middle", "center", "centre", "main", "primary",
  "secondary", "side", "top", "bottom", "front", "back", "upper", "lower",
  "higher", "up", "down", "here", "there", "near", "far", "next", "other",
  "another",
  // Numbers and amounts
  "zero", "one", "two", "three", "four", "five", "six", "seven", "eight",
  "nine", "ten", "first", "second", "third", "fourth", "fifth", "last",
  "half", "both", "extra", "more", "less", "few", "many", "much", "most",
  "none", "nothing", "empty", "blank", "free", "spare", "unused",
  // Colours and light
  "black", "white", "red", "blue", "green", "yellow", "orange", "purple",
  "pink", "grey", "gray", "brown", "silver", "gold", "golden", "dark",
  "light", "bright", "dim", "pale", "clear",
  // Sizes
  "big", "bigger", "biggest", "small", "smaller", "smallest", "large",
  "larger", "largest", "tiny", "huge", "wide", "wider", "narrow", "tall",
  "short", "long", "thin", "thick", "flat", "curved", "giant", "mini",
  "little", "medium", "full", "high", "low",
  // State, quality and adverbs
  "broken", "dead", "off", "on", "new", "newer", "old", "older", "dirty",
  "clean", "dusty", "cracked", "flickering", "blurry", "fuzzy", "fine",
  "good", "great", "nice", "bad", "worse", "worst", "best", "better",
  "ok", "okay", "alright", "wrong", "true", "false", "working", "works",
  "fixed", "ready", "busy", "slow", "fast", "loud", "quiet", "hot",
  "cold", "warm", "cool", "wet", "dry", "open", "closed", "shut", "stuck",
  "gone", "missing", "weird", "strange", "funny", "annoying", "boring",
  "ugly", "pretty", "cheap", "expensive", "heavy", "too", "very", "really",
  "quite", "so", "just", "still", "already", "always", "never", "sometimes",
  "now", "then", "well", "yes", "no", "not", "maybe",
  // Pronouns, function words and generic nouns
  "i", "me", "my", "mine", "you", "your", "yours", "he", "she", "it",
  "its", "we", "our", "they", "them", "their", "this", "that", "these",
  "those", "who", "what", "which", "where", "when", "why", "how", "is",
  "am", "are", "was", "were", "be", "been", "being", "have", "has", "had",
  "do", "does", "did", "will", "would", "can", "could", "should", "may",
  "might", "must", "and", "or", "but", "if", "as", "of", "at", "by",
  "for", "with", "from", "to", "in", "out", "into", "onto", "about",
  "over", "under", "again", "same", "different", "like", "such", "than",
  "own", "monitor", "screen", "display", "stuff", "things", "thing",
  "place", "way", "part", "bit", "lot"
]);

// Words that show a sentence is about monitor purposes even without a monitor word.
const DESK_CUES = new Set([
  "tv", "work", "social", "gaming", "game", "games", "coding", "code",
  "programming", "dev", "development", "music", "audio", "video", "videos",
  "film", "films", "movie", "movies", "cinema", "stream", "streams",
  "streaming", "chat", "chats", "messaging", "messages", "study",
  "studying", "school", "homework", "email", "emails", "mail", "inbox",
  "browser", "browsing", "web", "internet", "news", "notes", "reading",
  "writing", "research", "docs", "documents", "calendar", "meetings",
  "meeting", "calls", "comms", "terminal", "terminals", "console",
  "design", "art", "drawing", "editing", "media", "entertainment",
  "podcast", "podcasts", "charts", "trading", "dashboard", "reference",
  "office", "personal", "youtube", "twitch", "play"
]);

function normalize(raw) {
  let s = raw.toLowerCase();
  s = s.replace(/[’`]/g, "'");
  // Expand common speech contractions.
  s = s.replace(/\b(one|left|right|middle|center|centre|monitor|screen|display|that|it|there|here)'s\b/g, "$1 is");
  s = s.replace(/\bdoesn't\b/g, "does not");
  s = s.replace(/\bdon't\b/g, "do not");
  s = s.replace(/\bisn't\b/g, "is not");
  s = s.replace(/\baren't\b/g, "are not");
  s = s.replace(/\bi'm\b/g, "i am");
  s = s.replace(/\bi've\b/g, "i have");
  s = s.replace(/\byou're\b/g, "you are");
  // Normalize spellings.
  s = s.replace(/\btelevision\b/g, "tv");
  s = s.replace(/\bcentre\b/g, "center");
  s = s.replace(/\banymore\b/g, "any more");
  // Remove speech hesitation fillers.
  s = s.replace(/\b(?:uh+|um+|erm+)\b/g, " ");
  // Clean punctuation spacing.
  s = s.replace(/\s*([,;:.!?])\s*/g, "$1 ");
  s = s.replace(/([,;:])(?:\s*[,;:])+/g, "$1");
  s = s.replace(/\s+/g, " ").trim();
  return s;
}

function stripWake(s) {
  let out = s;
  let prev = "";
  while (out !== prev) {
    prev = out;
    out = out.replace(/^(?:(?:hey|hi|ok|okay)\s+)?alfred[\s,.:;-]*/i, "");
    out = out.replace(/^(?:please|so|well|now|also|basically|actually)[\s,]+/i, "");
  }
  out = out.replace(/[.!?]+$/g, "").trim();
  out = out.replace(/[\s,]+please$/i, "").trim();
  return out;
}

function stripLearnIntro(s) {
  let out = s;
  let prev = "";
  while (out !== prev) {
    prev = out;
    out = out.replace(/^(?:please\s+)?remember(?:\s+that)?[\s,.:;-]+/i, "");
    out = out.replace(/^(?:please\s+)?note(?:\s+that)?[\s,.:;-]+/i, "");
    out = out.replace(/^just\s+so\s+you\s+know[\s,.:;-]+/i, "");
    out = out.replace(/^for\s+your\s+information[\s,.:;-]+/i, "");
    out = out.replace(/^fyi[\s,.:;-]+/i, "");
    out = out.replace(/^by\s+the\s+way[\s,.:;-]+/i, "");
    out = out.replace(/^(?:so|well|now|also|please)[\s,]+/i, "");
  }
  return out.trim();
}

function matchHome(body) {
  if (/^(?:put|move|send|return|snap)\s+(?:everything|all(?:\s+my|\s+the)?\s+(?:windows|apps)|(?:my|the)\s+(?:windows|apps))\s+(?:back\s+)?(?:(?:in|into|to)\s+(?:its|their)\s+places?|where\s+(?:it\s+belongs|they\s+belong)|home)$/i.test(body)) {
    return { op: "home" };
  }
  if (/^everything\s+(?:back\s+)?(?:(?:in|into|to)\s+(?:its|their)\s+places?|where\s+it\s+belongs)$/i.test(body)) {
    return { op: "home" };
  }
  if (/^(?:tidy|clean|organise|organize|arrange|sort)\s+(?:up\s+)?(?:my|the)\s+(?:monitors|screens|displays|windows)$/i.test(body)) {
    return { op: "home" };
  }
  return null;
}

function matchTell(body) {
  if (/^what\s+(?:are|is)\s+(?:my|the)\s+(?:monitors?|screens?|displays?)\s+(?:used\s+)?for$/i.test(body)) {
    return { op: "tell" };
  }
  if (/^what\s+do\s+you\s+know\s+about\s+(?:my|the)\s+(?:monitors?|screens?|displays?)$/i.test(body)) {
    return { op: "tell" };
  }
  if (/^which\s+(?:monitor|screen|display)\s+is\s+(?:for\s+)?what$/i.test(body)) {
    return { op: "tell" };
  }
  if (/^(?:tell\s+me|remind\s+me)\s+what\s+(?:my|the)\s+(?:monitors?|screens?|displays?)\s+are\s+for$/i.test(body)) {
    return { op: "tell" };
  }
  return null;
}

function matchDrop(body, isKnown) {
  const placeTail = "(?:the\\s+|my\\s+)?(?:left|right|middle|center)(?:\\s+(?:hand\\s+side|side))?(?:\\s+(?:monitor|screen|display|one))?";
  const patterns = [
    new RegExp("^(.+?)\\s+(?:does\\s+not|no\\s+longer)\\s+(?:belong|go)\\s+(?:on|in|to)\\s+" + placeTail + "(?:\\s+any\\s+more)?$", "i"),
    new RegExp("^(.+?)\\s+is\\s+not\\s+(?:for|on)\\s+" + placeTail + "\\s+any\\s+more$", "i"),
    /^(?:forget|drop|remove|clear|stop\s+remembering)\s+where\s+(.+?)\s+(?:goes|go|belongs|belong)$/i,
    new RegExp("^(?:forget|drop|remove|clear)\\s+(.+?)\\s+from\\s+" + placeTail + "$", "i")
  ];
  for (const re of patterns) {
    const m = body.match(re);
    if (!m) continue;
    const app = m[1].trim().replace(/^(?:the|my)\s+/i, "").trim();
    if (app && isKnown(app)) {
      return { op: "drop", app: app };
    }
  }
  return null;
}

function normSide(word) {
  if (word === "center" || word === "centre") return "middle";
  return word;
}

function isIdiomPlace(text, matchText, rawSide, start, end, hasSuffix) {
  if (hasSuffix || /\bside\b/i.test(matchText)) return false;
  const before = text.slice(0, start);
  const after = text.slice(end);
  if (rawSide === "left") {
    if (/^\s+(?:hand|arm|leg|foot|eye|ear|wing|over|overs|behind|out|turn)\b/i.test(after)) return true;
  } else if (rawSide === "right") {
    if (/^\s+(?:hand|arm|leg|foot|eye|ear|wing|now|away|here|there|back|turn)\b/i.test(after)) return true;
    if (/\ball\s+$/i.test(before)) return true;
  } else {
    if (/^\s+(?:name|school|ages|east|ground|class|finger|of)\b/i.test(after)) return true;
    if (/\b(?:shopping|city|town|community|call|help|data|fitness|medical|health|sports|art|arts|trade|business)\s+$/i.test(before)) return true;
  }
  return false;
}

function findAnchors(s) {
  const anchors = [];
  PLACE_RE.lastIndex = 0;
  let m;
  while ((m = PLACE_RE.exec(s)) !== null) {
    const rawSide = m[2].toLowerCase();
    const hasSuffix = Boolean(m[3]);
    if (isIdiomPlace(s, m[0], rawSide, m.index, PLACE_RE.lastIndex, hasSuffix)) {
      continue;
    }
    anchors.push({
      of: normSide(rawSide),
      start: m.index,
      end: PLACE_RE.lastIndex,
      hasPrep: Boolean(m[1]),
      hasMonitor: Boolean(m[3] && m[3].toLowerCase() !== "one")
    });
  }
  return anchors;
}

function stripUsePrefix(text) {
  return text.replace(/(?:^|[,;]\s*|\b(?:and\s+then|then|while|whereas|and)\s+)(?:(?:i|we)\s+)?(?:use|keep|have|want)\s*$/i, "").trim();
}

function stripSeparators(text) {
  return text.replace(/[,;:\-—]+/g, " ").replace(/\b(?:and\s+then|then|while|whereas|and|but)\b/gi, " ").replace(/\s+/g, " ").trim();
}

function splitMixedGap(gap) {
  // Prefer an explicit comma or semicolon boundary.
  const commaIdx = Math.max(gap.lastIndexOf(","), gap.lastIndexOf(";"));
  if (commaIdx !== -1) {
    const left = gap.slice(0, commaIdx);
    const right = gap.slice(commaIdx + 1);
    if (stripSeparators(left) && stripSeparators(right)) {
      return [left, right];
    }
  }
  // Next prefer a conjunction right before "<subject> <verb>".
  const mVerb = gap.match(/^([\s\S]*?)\b(?:and\s+then|then|while|whereas|and)\b\s+([\s\S]+?\b(?:is|are|goes|go|belongs|belong)\s*)$/i);
  if (mVerb && stripSeparators(mVerb[1]) && stripSeparators(mVerb[2])) {
    return [mVerb[1], mVerb[2]];
  }
  // Fallback: split on the last conjunction.
  const mLast = gap.match(/^([\s\S]*)\b(?:and\s+then|then|while|whereas|and)\b([\s\S]+)$/i);
  if (mLast && stripSeparators(mLast[1]) && stripSeparators(mLast[2])) {
    return [mLast[1], mLast[2]];
  }
  return [gap, ""];
}

function assignClauses(s, anchors) {
  const gaps = [];
  let pos = 0;
  for (const a of anchors) {
    gaps.push(s.slice(pos, a.start));
    pos = a.end;
  }
  gaps.push(s.slice(pos));

  const dirs = [];
  for (let i = 0; i < anchors.length; i++) {
    const a = anchors[i];
    const before = gaps[i];
    const after = gaps[i + 1];
    const beforeNoUse = stripUsePrefix(before);
    const hasUsePrefix = beforeNoUse.length < before.trim().length;
    const afterStartsVerb = /^\s*(?:is|are|for|has|have|:|-|—)\b/i.test(after);
    const afterEmpty = !stripSeparators(after);

    if (i === 0) {
      if (!stripSeparators(beforeNoUse)) {
        dirs.push("after");
      } else if (hasUsePrefix && !stripSeparators(beforeNoUse)) {
        dirs.push("after");
      } else if (a.hasPrep || /\b(?:is|are|goes|go|belongs|belong|for)\s*$/i.test(before)) {
        dirs.push("before");
      } else if (afterEmpty) {
        dirs.push("before");
      } else {
        dirs.push("after");
      }
    } else {
      if (afterEmpty) {
        dirs.push("before");
      } else if (hasUsePrefix) {
        dirs.push("after");
      } else if (afterStartsVerb) {
        dirs.push("after");
      } else if (dirs[i - 1] === "before") {
        if (stripSeparators(before) && (a.hasPrep || /\b(?:is|are|goes|go|belongs|belong|for)\s*$/i.test(before))) {
          dirs.push("before");
        } else {
          dirs.push("after");
        }
      } else {
        // Previous anchor took its purpose from after; check if this anchor starts a purpose-first clause.
        const [, rightPart] = splitMixedGap(before);
        if (a.hasPrep && rightPart && /\b(?:is|are|goes|go|belongs|belong)\s*$/i.test(rightPart)) {
          dirs.push("before");
        } else {
          dirs.push("after");
        }
      }
    }
  }

  const rawByAnchor = anchors.map(() => "");
  for (let i = 0; i < anchors.length; i++) {
    if (dirs[i] === "before") {
      if (i === 0 || dirs[i - 1] === "before") {
        rawByAnchor[i] = gaps[i];
      } else {
        const [leftPart, rightPart] = splitMixedGap(gaps[i]);
        rawByAnchor[i - 1] = leftPart;
        rawByAnchor[i] = rightPart;
      }
    } else {
      rawByAnchor[i] = gaps[i + 1];
    }
  }
  return rawByAnchor;
}

function cleanPurposeChunk(raw) {
  let s = raw.trim();
  s = s.replace(/^[,;:\-—\s]+/, "").replace(/[,;:\-—\s]+$/, "");
  s = s.replace(/^(?:and\s+then|then|while|whereas|and|but)\b[\s,]*/i, "");
  s = s.replace(/[\s,]*\b(?:and\s+then|then|while|whereas|and|but)\s*$/i, "");
  s = s.replace(/[\s,]*(?:\b(?:and\s+then|then|while|whereas|and)\s+)?\b(?:(?:i|we)\s+)?(?:use|keep|have|want)\s*$/i, "");
  s = s.replace(/^(?:(?:it|that|this)\s+is\s+|is\s+|are\s+)?(?:(?:just|mostly|mainly|only)\s+)?(?:for\s+)?/i, "");
  s = s.replace(/^(?:(?:i|we)\s+)?(?:use|keep|have|want)\s+(?:it\s+)?(?:for\s+)?/i, "");
  s = s.replace(/\s+\b(?:is|are|goes|go|belongs|belong|for)\s*$/i, "");
  s = s.replace(/^[,;:\-—\s]+/, "").replace(/[,;:\-—\s]+$/, "");
  return s;
}

function stripEdges(text) {
  const parts = text.replace(/[^a-z0-9 -]/g, " ").replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  while (parts.length && EDGE_START.has(parts[0])) parts.shift();
  while (parts.length && EDGE_END.has(parts[parts.length - 1])) parts.pop();
  return parts.join(" ");
}

function isValidName(name) {
  if (!name || name.length < 2 || name.length > 24) return false;
  if (!/^[a-z0-9 -]+$/.test(name)) return false;
  const letters = (name.match(/[a-z]/g) || []).length;
  if (letters < 2) return false;
  const parts = name.split(" ");
  if (parts.length > 4) return false;
  if (parts[0] === "no" || parts[0] === "not") return false;
  return parts.some((w) => !/^\d+$/.test(w) && !BANNED_WORDS.has(w));
}

function extractPurpose(raw, isKnown) {
  const chunk = cleanPurposeChunk(raw);
  const out = { main: false, names: [], apps: [] };
  if (!chunk) return out;

  // Check whole chunk as a known app first.
  const wholeClean = stripEdges(chunk);
  if (wholeClean && isKnown(wholeClean)) {
    out.apps.push(wholeClean);
    return out;
  }

  const pieces = chunk.split(/\s*(?:,|;|&|\+|\/|\band\b|\bplus\b|\bas\s+well\s+as\b|\balso\b)\s*/i);
  for (let piece of pieces) {
    piece = piece.trim();
    if (!piece) continue;
    if (/\bmain\b/i.test(piece)) {
      out.main = true;
      piece = piece.replace(/\bmain\b/gi, " ").replace(/\s+/g, " ").trim();
    }
    const clean = stripEdges(piece);
    if (!clean) continue;
    if (isKnown(clean)) {
      if (!out.apps.includes(clean)) out.apps.push(clean);
    } else if (isValidName(clean)) {
      if (!out.names.includes(clean)) out.names.push(clean);
    }
  }
  return out;
}

function hasDeskCue(body, list, extraNames) {
  if (MONITOR_WORD_RE.test(body)) return true;
  if (list.some((item) => item.apps.length > 0)) return true;
  for (const item of list) {
    for (const name of item.names) {
      if (extraNames.has(name)) return true;
      for (const word of name.split(" ")) {
        if (DESK_CUES.has(word) || extraNames.has(word)) return true;
      }
    }
  }
  for (const word of body.replace(/[^a-z0-9 ]/g, " ").split(/\s+/)) {
    if (DESK_CUES.has(word) || extraNames.has(word)) return true;
  }
  return false;
}

function parseLearn(body, isKnown, extraNames) {
  const anchors = findAnchors(body);
  if (anchors.length === 0) return null;

  const rawClauses = assignClauses(body, anchors);
  const bySide = new Map();

  for (let i = 0; i < anchors.length; i++) {
    const side = anchors[i].of;
    const parsed = extractPurpose(rawClauses[i], isKnown);
    if (!parsed.main && parsed.names.length === 0 && parsed.apps.length === 0) {
      continue;
    }
    let entry = bySide.get(side);
    if (!entry) {
      entry = { of: side, main: false, names: [], apps: [] };
      bySide.set(side, entry);
    }
    if (parsed.main) entry.main = true;
    for (const n of parsed.names) {
      if (!entry.names.includes(n)) entry.names.push(n);
    }
    for (const a of parsed.apps) {
      if (!entry.apps.includes(a)) entry.apps.push(a);
    }
  }

  const list = Array.from(bySide.values());
  if (list.length === 0) return null;

  // Single place requires a monitor word and "for", "belongs" or "goes".
  if (list.length === 1) {
    if (!MONITOR_WORD_RE.test(body) || !SINGLE_VERB_RE.test(body)) {
      return null;
    }
  }

  if (!hasDeskCue(body, list, extraNames)) {
    return null;
  }

  return { op: "learn", list: list };
}

function ask(text, { known = () => false, names = [] } = {}) {
  if (typeof text !== "string" || !text.trim()) return null;

  const isKnown = typeof known === "function" ? (s) => Boolean(known(s)) : () => false;
  const extraNames = new Set(
    Array.isArray(names)
      ? names.filter((n) => typeof n === "string").map((n) => n.trim().toLowerCase()).filter(Boolean)
      : []
  );

  const hasQuestionMark = /\?\s*$/.test(text);
  const norm = normalize(text);
  const body = stripWake(norm);
  if (!body) return null;

  const tellRes = matchTell(body);
  if (tellRes) return tellRes;

  const homeRes = matchHome(body);
  if (homeRes) return homeRes;

  const dropRes = matchDrop(body, isKnown);
  if (dropRes) return dropRes;

  // Reject questions, commands, reminders and lists.
  if (hasQuestionMark) return null;
  if (QUESTION_START_RE.test(body)) return null;
  if (/^remember\s+to\b/i.test(body)) return null;
  if (COMMAND_START_RE.test(body)) return null;
  if (/\b(?:remind\s+me|reminder|todo)\b/i.test(body)) return null;

  const learnBody = stripLearnIntro(body);
  if (!learnBody) return null;
  if (QUESTION_START_RE.test(learnBody)) return null;
  if (COMMAND_START_RE.test(learnBody)) return null;

  return parseLearn(learnBody, isKnown, extraNames);
}

function escapeRe(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function words(text, places) {
  if (typeof text !== "string" || !text) return text;
  if (!places || typeof places !== "object") return text;

  const map = new Map();
  for (const [rawKey, rawSide] of Object.entries(places)) {
    if (typeof rawKey !== "string" || typeof rawSide !== "string") continue;
    const key = rawKey.trim().toLowerCase().replace(/\s+/g, " ");
    const side = rawSide.trim().toLowerCase();
    if (!key || !SIDE_LABEL[side]) continue;
    map.set(key, side);
  }
  if (map.size === 0) return text;

  // Try longest names first so "social media" matches before "social".
  const keys = Array.from(map.keys()).sort((a, b) => b.length - a.length);
  const alt = keys.map((k) => escapeRe(k).replace(/ /g, "\\s+")).join("|");
  const re = new RegExp(
    "\\b(on|to|onto|in|from)(?:\\s+(?:the|my))?\\s+(" + alt + ")\\s+(?:monitor|screen|display|one)\\b",
    "gi"
  );

  return text.replace(re, (match, prep, found) => {
    const key = found.toLowerCase().replace(/\s+/g, " ");
    const side = map.get(key);
    if (!side) return match;
    return prep + " the " + side + " monitor";
  });
}

function formatName(name) {
  return name.replace(/\btv\b/gi, "TV");
}

function formatApp(app) {
  if (!app) return "";
  return app.charAt(0).toUpperCase() + app.slice(1);
}

function joinList(items) {
  if (items.length === 0) return "";
  if (items.length === 1) return items[0];
  if (items.length === 2) return items[0] + " and " + items[1];
  return items.slice(0, -1).join(", ") + " and " + items[items.length - 1];
}

function say(list) {
  if (!Array.isArray(list) || list.length === 0) return "";

  const ordered = list
    .filter((item) => item && SIDE_LABEL[item.of])
    .slice()
    .sort((a, b) => SIDE_ORDER[a.of] - SIDE_ORDER[b.of]);

  const parts = [];
  for (const item of ordered) {
    const names = Array.isArray(item.names) ? item.names.filter(Boolean).map(formatName) : [];
    const apps = Array.isArray(item.apps) ? item.apps.filter(Boolean).map(formatApp) : [];
    const all = names.concat(apps);
    const main = Boolean(item.main);
    if (all.length === 0 && !main) continue;

    const label = SIDE_LABEL[item.of];
    if (all.length === 0) {
      parts.push(label + ": your main one.");
    } else if (main) {
      parts.push(label + ": " + joinList(all) + ", your main one.");
    } else {
      parts.push(label + ": " + joinList(all) + ".");
    }
  }
  return parts.join(" ");
}

module.exports = { ask, words, say };
