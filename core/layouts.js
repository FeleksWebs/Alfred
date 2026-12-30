'use strict';

// Pure window layout helper: understands requests, keeps window places
// without titles, plans moves for current monitors, and formats app lists.

const MAX_KEEP = 30;
const MIN_WIDTH = 300;
const MIN_HEIGHT = 200;
const TOLERANCE_PX = 6;
const MAX_NAME_LEN = 24;
const MAX_SAY_NAMES = 4;

const BAD_NAMES = new Set([
  'it', 'this', 'that', 'them', 'these', 'those',
  'here', 'there', 'layout', 'layouts', 'window', 'windows',
  'current', 'new', 'this current', 'current window',
  'all', 'everything', 'none', 'nothing', 'my', 'the', 'a', 'an'
]);

const BAD_SHORT_FIRST = new Set([
  'what', 'which', 'how', 'why', 'when', 'where', 'who',
  'save', 'keep', 'remember', 'store',
  'forget', 'delete', 'remove', 'drop', 'erase',
  'list', 'show', 'change', 'edit', 'make', 'create', 'new',
  'a', 'an', 'this', 'that', 'it', 'no', 'not', 'any', 'some',
  'other', 'another', 'same', 'different'
]);

const LEAD_POLITE = /^(?:(?:hey|hi|ok|okay)\s+)?alfred\b[,:\s-]*|^please\b[,:\s-]*|^(?:can|could|would|will)\s+you\b[,:\s-]*|^i\s+(?:want|would\s+like)\s+you\s+to\b[,:\s-]*|^(?:for\s+me|now|again)\b[,:\s-]+|^[?!.,;:\s-]+/;
const TRAIL_POLITE = /[,:\s-]+(?:please|for\s+me|now|again|alfred)$|[?!.,;:\s-]+$/;

function isNum(v) {
  return typeof v === 'number' && Number.isFinite(v);
}

function validRect(r) {
  return Boolean(r && isNum(r.x) && isNum(r.y) && isNum(r.width) && isNum(r.height));
}

function clamp(v, lo, hi) {
  if (v < lo) return lo;
  if (v > hi) return hi;
  return v;
}

function normState(state) {
  return state === 'max' || state === 'min' ? state : 'normal';
}

function sortDisplays(displays) {
  if (!Array.isArray(displays)) return [];
  const valid = [];
  for (let i = 0; i < displays.length; i++) {
    const d = displays[i];
    const wa = d && d.workArea;
    if (wa && validRect(wa) && wa.width > 0 && wa.height > 0) {
      valid.push(d);
    }
  }
  return valid.sort((a, b) => (a.workArea.x - b.workArea.x) || (a.workArea.y - b.workArea.y));
}

function overlapArea(a, b) {
  const ox = Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x));
  const oy = Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
  return ox * oy;
}

function findScreen(rect, displays) {
  let bestIdx = -1;
  let bestArea = 0;
  for (let i = 0; i < displays.length; i++) {
    const area = overlapArea(rect, displays[i].workArea);
    if (area > bestArea) {
      bestArea = area;
      bestIdx = i;
    }
  }
  if (bestIdx !== -1) return bestIdx;

  // No overlap: pick the monitor nearest to the window center.
  const cx = rect.x + rect.width / 2;
  const cy = rect.y + rect.height / 2;
  let nearIdx = 0;
  let nearDist = Infinity;
  for (let i = 0; i < displays.length; i++) {
    const wa = displays[i].workArea;
    const dx = cx < wa.x ? wa.x - cx : cx > wa.x + wa.width ? cx - (wa.x + wa.width) : 0;
    const dy = cy < wa.y ? wa.y - cy : cy > wa.y + wa.height ? cy - (wa.y + wa.height) : 0;
    const d2 = dx * dx + dy * dy;
    if (d2 < nearDist) {
      nearDist = d2;
      nearIdx = i;
    }
  }
  return nearIdx;
}

function stripPoliteness(text) {
  let s = text
    .trim()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/\s+/g, ' ')
    .toLowerCase();

  s = s
    .replace(/\bwhat's\b/g, 'what is')
    .replace(/\bwhere's\b/g, 'where is')
    .replace(/\bthat's\b/g, 'that is')
    .replace(/\bi've\b/g, 'i have')
    .replace(/\bi'd\b/g, 'i would')
    .replace(/\bcan't\b/g, 'can not')
    .replace(/\bdon't\b/g, 'do not')
    .replace(/\bdidn't\b/g, 'did not')
    .replace(/\bwon't\b/g, 'will not');

  let prev;
  do {
    prev = s;
    s = s.replace(LEAD_POLITE, '').trim();
    s = s.replace(TRAIL_POLITE, '').trim();
  } while (s !== prev);

  return s;
}

function cleanName(raw) {
  if (typeof raw !== 'string') return null;
  let s = raw
    .trim()
    .toLowerCase()
    .replace(/^['"]+|['"]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  s = s.replace(/^(?:the|my|a|an)\s+/, '');
  s = s.replace(/\s+(?:window\s+)?layout$/, '');
  s = s.trim();

  if (!s || s.length > MAX_NAME_LEN) return null;
  if (BAD_NAMES.has(s)) return null;
  if (!/^[a-z0-9]+(?:[ -][a-z0-9]+)*$/.test(s)) return null;

  const words = s.split(/\s+/);
  if (words.length < 1 || words.length > 3) return null;
  return s;
}

function parseMonitor(raw, requireExplicit) {
  if (typeof raw !== 'string') return null;
  const s = raw.trim().replace(/^(?:the|my)\s+/, '');
  if (!s) return null;

  if (s === 'here') return { id: 'here', explicit: true };
  if (/^(?:this|current)\s+(?:monitors?|screens?|displays?)$/.test(s)) {
    return { id: 'here', explicit: true };
  }

  const unit = '(?:\\s+(?:monitors?|screens?|displays?))?';
  if (new RegExp('^(?:tv|television)' + unit + '$').test(s)) {
    return { id: 'tv', explicit: true };
  }
  if (new RegExp('^laptop' + unit + '$').test(s)) {
    return { id: 'laptop', explicit: true };
  }
  if (new RegExp('^main\\s+pc' + unit + '$').test(s)) {
    return { id: 'main', explicit: true };
  }

  const m = s.match(/^(main|primary|left|right|other|second|secondary)(?:\s+(monitors?|screens?|displays?))?$/);
  if (!m) return null;

  const explicit = Boolean(m[2]);
  if (requireExplicit && !explicit) return null;

  const word = m[1];
  const id = word === 'primary'
    ? 'main'
    : (word === 'second' || word === 'secondary')
      ? 'other'
      : word;

  return { id, explicit };
}

function ask(text, opts) {
  if (typeof text !== 'string' || !text.trim()) return null;
  const options = opts && typeof opts === 'object' ? opts : {};
  const knownNames = Array.isArray(options.names) ? options.names : [];
  const nameSet = new Set();
  for (let i = 0; i < knownNames.length; i++) {
    const n = cleanName(knownNames[i]);
    if (n) nameSet.add(n);
  }

  const s = stripPoliteness(text);
  if (!s) return null;

  // Reject negations, how-to questions, and statements about the past.
  if (/^(?:do\s+not|can\s+not|cannot|did\s+not|will\s+not|never|stop)\b/.test(s)) return null;
  if (/^(?:how|why|when|who)\b/.test(s)) return null;
  if (/\bhow\s+(?:to|do|can|does)\b/.test(s)) return null;
  if (/^(?:can|could|would|should|do|did)\s+i\b/.test(s)) return null;
  if (/^did\s+/.test(s)) return null;
  if (/^(?:i|we|he|she|they|you)\s+/.test(s)) return null;
  if (/^(?:yesterday|earlier|last\s+(?:night|time|week)|previously)\b/.test(s)) return null;
  if (/\b(?:yesterday|last\s+night|earlier\s+today|ago)\b/.test(s)) return null;

  let m;

  // 1. names
  if (/^(?:which|what)\s+(?:window\s+)?layouts?\s+(?:do\s+you\s+know|do\s+you\s+have|are\s+saved|have\s+i\s+saved|did\s+i\s+save|do\s+i\s+have|are\s+there)$/.test(s)) {
    return { op: 'names' };
  }
  if (/^(?:list|show|tell\s+me)\s+(?:all\s+)?(?:my\s+|the\s+)?(?:saved\s+)?(?:window\s+)?layouts$/.test(s)) {
    return { op: 'names' };
  }
  if (/^what\s+are\s+(?:my\s+|the\s+)?(?:saved\s+)?(?:window\s+)?layouts$/.test(s)) {
    return { op: 'names' };
  }

  // 2. drop
  m = s.match(/^(?:forget|delete|remove|drop|erase)\s+(?:the\s+|my\s+)?(.+?)\s+(?:window\s+)?layout$/);
  if (m) {
    const name = cleanName(m[1]);
    return name ? { op: 'drop', name } : null;
  }
  m = s.match(/^(?:forget|delete|remove|drop|erase)\s+(?:the\s+|my\s+)?(?:window\s+)?layout\s+(?:called\s+|named\s+)?(.+)$/);
  if (m) {
    const name = cleanName(m[1]);
    return name ? { op: 'drop', name } : null;
  }

  // 3. save
  if (/^(?:remember|save|keep|store)\s+where\s+(?:my\s+|the\s+)?windows\s+are$/.test(s)) {
    return { op: 'save', name: 'usual' };
  }
  m = s.match(/^(?:remember|save|keep|store)\s+where\s+(?:my\s+|the\s+)?windows\s+are\s*(?:,|and)?\s*(?:as|call\s+it|called|named)\s+(.+)$/);
  if (m) {
    const name = cleanName(m[1]);
    return name ? { op: 'save', name } : null;
  }
  m = s.match(/^(?:remember|save|keep|store)\s+(?:this|the|my|current|a\s+new|new)(?:\s+current)?\s+(?:window\s+)?(?:layout|windows|window\s+positions?|window\s+places?|setup)\s*(?:,|and)?\s*(?:as|call\s+it|called|named)\s+(.+)$/);
  if (m) {
    const name = cleanName(m[1]);
    return name ? { op: 'save', name } : null;
  }
  m = s.match(/^(?:remember|save|keep|store)\s+(?:the\s+|my\s+)?(.+?)\s+(?:window\s+)?layout$/);
  if (m) {
    const name = cleanName(m[1]);
    return name ? { op: 'save', name } : null;
  }

  // 4. swap
  m = s.match(/^(?:swap|switch|exchange|flip|trade)\s+(?:all\s+)?(?:the\s+|my\s+)?windows\s+(?:on|between)\s+(.+?)\s+(?:and|with)\s+(?:on\s+)?(.+)$/);
  if (m) {
    const a = parseMonitor(m[1], false);
    const b = parseMonitor(m[2], false);
    if (a && b && a.id !== b.id) return { op: 'swap', a: a.id, b: b.id };
    return null;
  }
  m = s.match(/^(?:swap|switch|exchange|flip|trade)\s+(.+?)\s+(?:and|with)\s+(.+)$/);
  if (m) {
    const a = parseMonitor(m[1], false);
    const b = parseMonitor(m[2], false);
    if (a && b && (a.explicit || b.explicit) && a.id !== b.id) {
      return { op: 'swap', a: a.id, b: b.id };
    }
  }

  // 5. clear
  if (/^(?:minimise|minimize|hide)\s+(?:all\s+)?(?:of\s+)?(?:my\s+|the\s+)?(?:open\s+)?windows$/.test(s)) {
    return { op: 'clear', to: null };
  }
  if (/^(?:minimise|minimize)\s+everything$/.test(s)) {
    return { op: 'clear', to: null };
  }
  if (/^put\s+away\s+(?:all\s+)?(?:of\s+)?(?:my\s+|the\s+)?(?:open\s+)?windows$/.test(s)) {
    return { op: 'clear', to: null };
  }
  if (/^show\s+(?:me\s+)?(?:my\s+|the\s+)?desktop$/.test(s)) {
    return { op: 'clear', to: null };
  }
  if (/^clear\s+(?:all\s+)?(?:of\s+)?(?:my\s+|the\s+)?(?:open\s+)?(?:windows|desktop|screens|monitors)$/.test(s)) {
    return { op: 'clear', to: null };
  }
  m = s.match(/^(?:put\s+away|minimise|minimize|hide|clear)\s+(?:all\s+)?(?:of\s+)?(?:my\s+|the\s+)?(?:open\s+)?windows\s+(?:on|from)\s+(.+)$/);
  if (m) {
    const mon = parseMonitor(m[1], false);
    return mon ? { op: 'clear', to: mon.id } : null;
  }
  m = s.match(/^(?:put\s+away|minimise|minimize|hide|clear)\s+(?:everything|all)\s+(?:on|from)\s+(.+)$/);
  if (m) {
    const mon = parseMonitor(m[1], true);
    return mon ? { op: 'clear', to: mon.id } : null;
  }
  m = s.match(/^(?:clear|empty)\s+(.+)$/);
  if (m) {
    const mon = parseMonitor(m[1], true);
    if (mon) return { op: 'clear', to: mon.id };
  }

  // 6. gather
  m = s.match(/^(?:bring|move|gather|pull|put|send|collect)\s+(?:all\s+)?(?:of\s+)?(?:my\s+|the\s+)?(?:open\s+)?windows\s+(?:(?:over|back)\s+)?(?:(to|onto|on)\s+)?(.+)$/);
  if (m) {
    const hasPrep = Boolean(m[1]);
    const mon = parseMonitor(m[2], false);
    if (mon && (hasPrep || mon.id === 'here')) return { op: 'gather', to: mon.id };
  }
  m = s.match(/^(?:bring|move|gather|pull|put|send|collect)\s+everything\s+(?:(?:over|back)\s+)?(?:(to|onto|on)\s+)?(.+)$/);
  if (m) {
    const hasPrep = Boolean(m[1]);
    const mon = parseMonitor(m[2], true);
    if (mon && (hasPrep || mon.id === 'here')) return { op: 'gather', to: mon.id };
    return null;
  }

  // 7. list
  if (!/\b(?:tonight|today|tomorrow|calendar|schedule|channel)\b/.test(s)) {
    if (/^(?:what|which)\s+windows\s+(?:do\s+i\s+have\s+open|are\s+open|are\s+currently\s+open|are\s+running)$/.test(s)) {
      return { op: 'list', to: null };
    }
    if (/^(?:what|which)\s+open\s+windows\s+(?:do\s+i\s+have|are\s+there)$/.test(s)) {
      return { op: 'list', to: null };
    }
    if (/^(?:list|show)(?:\s+me)?\s+(?:all\s+)?(?:my\s+|the\s+)?open\s+windows$/.test(s)) {
      return { op: 'list', to: null };
    }
    m = s.match(/^(?:what|which)\s+(?:windows|apps|programs)\s+(?:are\s+|do\s+i\s+have\s+)?(?:(?:open|running)\s+)?(?:(on)\s+)?(.+)$/);
    if (m) {
      const hasOn = Boolean(m[1]);
      const mon = parseMonitor(m[2], false);
      if (mon && (hasOn || mon.id === 'here')) return { op: 'list', to: mon.id };
    }
    m = s.match(/^(?:what|which)\s+(?:is|are)\s+(?:open|running|showing)\s+(?:(on)\s+)?(.+)$/);
    if (m) {
      const hasOn = Boolean(m[1]);
      const mon = parseMonitor(m[2], true);
      if (mon && (hasOn || mon.id === 'here')) return { op: 'list', to: mon.id };
    }
    m = s.match(/^(?:list|show)(?:\s+me)?\s+(?:what\s+is\s+open|(?:all\s+)?(?:my\s+|the\s+)?(?:open\s+)?windows)\s+on\s+(.+)$/);
    if (m) {
      const mon = parseMonitor(m[1], false);
      if (mon) return { op: 'list', to: mon.id };
    }
    // Bare "what is on ..." only when monitor/screen/display is named explicitly.
    m = s.match(/^(?:what|which)\s+(?:is|are)\s+on\s+(.+)$/);
    if (m && /\b(?:monitors?|screens?|displays?)$/.test(m[1].trim())) {
      const mon = parseMonitor(m[1], true);
      if (mon) return { op: 'list', to: mon.id };
    }
  }

  // 8. use
  if (/^(?:put|move|set|bring|arrange|restore)\s+(?:all\s+)?(?:my\s+|the\s+)?windows\s+(?:back\s+)?(?:where\s+they\s+usually\s+are|back\s+to\s+normal|to\s+their\s+usual\s+(?:places?|spots?|positions?)|as\s+usual)$/.test(s)) {
    return { op: 'use', name: 'usual' };
  }
  m = s.match(/^(?:put|set|bring|move|arrange|set\s+up|restore)\s+(?:all\s+)?(?:my\s+|the\s+)?windows\s+(?:back\s+(?:as|to|like|for)|as|for|like|into)\s+(.+)$/);
  if (m) {
    const name = cleanName(m[1]);
    // "back to the left", "into two columns" is no name
    return name && (nameSet.has(name) || !/\b(?:left|right|columns?|rows?|half|halves|sides?|tiles|normal|before|monitors?|screens?|box|bag|house)\b/.test(name)) ? { op: 'use', name } : null;
  }
  m = s.match(/^(?:use|load|apply|restore|activate|open|switch\s+to|change\s+to|set)\s+(?:the\s+|my\s+)?(.+?)\s+(?:window\s+)?layout$/);
  if (m) {
    const name = cleanName(m[1]);
    return name ? { op: 'use', name } : null;
  }
  m = s.match(/^(?:use|load|apply|restore|activate|switch\s+to|change\s+to)\s+(?:the\s+|my\s+)?(?:window\s+)?layout\s+(?:called\s+|named\s+)?(.+)$/);
  if (m) {
    const name = cleanName(m[1]);
    return name ? { op: 'use', name } : null;
  }

  // Short form when the word "layout" is said.
  m = s.match(/^(?:the\s+|my\s+)?(.+?)\s+(?:window\s+)?layout$/);
  if (m) {
    const candidate = m[1].trim();
    const firstWord = candidate.split(/\s+/)[0];
    const name = cleanName(candidate);
    if (name) {
      if (nameSet.has(name) || !BAD_SHORT_FIRST.has(firstWord)) return { op: 'use', name };
    }
    return null;
  }

  // Short form without "layout": only when the name is in known names.
  if (nameSet.size > 0) {
    let candidate = s;
    const sv = s.match(/^(?:use|load|apply|restore|switch\s+to|back\s+to)\s+(?:the\s+|my\s+)?(.+)$/);
    if (sv) candidate = sv[1];
    const name = cleanName(candidate);
    if (name && nameSet.has(name)) return { op: 'use', name };
  }

  return null;
}

function keep(windows, displays) {
  const sorted = sortDisplays(displays);
  if (!Array.isArray(windows) || !sorted.length) return [];

  const counts = new Map();
  const out = [];

  for (let idx = 0; idx < windows.length && out.length < MAX_KEEP; idx++) {
    const w = windows[idx];
    if (!w || w.mine) continue;
    if (typeof w.app !== 'string' || !w.app.trim()) continue;
    if (!validRect(w.rect)) continue;

    const app = w.app.trim();
    const key = app.toLowerCase();
    const n = counts.get(key) || 0;
    counts.set(key, n + 1);

    const i = findScreen(w.rect, sorted);
    const wa = sorted[i].workArea;

    out.push({
      app,
      n,
      rect: {
        x: w.rect.x,
        y: w.rect.y,
        width: w.rect.width,
        height: w.rect.height
      },
      state: normState(w.state),
      screen: { x: wa.x, y: wa.y, w: wa.width, h: wa.height, i },
      rel: {
        x: clamp((w.rect.x - wa.x) / wa.width, 0, 1),
        y: clamp((w.rect.y - wa.y) / wa.height, 0, 1),
        width: clamp(w.rect.width / wa.width, 0, 1),
        height: clamp(w.rect.height / wa.height, 0, 1)
      }
    });
  }

  return out;
}

function samePlace(a, b) {
  return (
    Math.abs(a.x - b.x) <= TOLERANCE_PX &&
    Math.abs(a.y - b.y) <= TOLERANCE_PX &&
    Math.abs(a.width - b.width) <= TOLERANCE_PX &&
    Math.abs(a.height - b.height) <= TOLERANCE_PX
  );
}

function rectFromRel(rel, wa) {
  const minW = Math.min(MIN_WIDTH, wa.width);
  const minH = Math.min(MIN_HEIGHT, wa.height);
  const width = Math.max(minW, Math.min(wa.width, Math.round(rel.width * wa.width)));
  const height = Math.max(minH, Math.min(wa.height, Math.round(rel.height * wa.height)));
  const rawX = Math.round(wa.x + rel.x * wa.width);
  const rawY = Math.round(wa.y + rel.y * wa.height);
  const x = clamp(rawX, wa.x, wa.x + wa.width - width);
  const y = clamp(rawY, wa.y, wa.y + wa.height - height);
  return { x, y, width, height };
}

function plan(saved, windows, displays) {
  const sorted = sortDisplays(displays);
  if (!Array.isArray(saved) || !saved.length || !sorted.length) {
    return { moves: [], missing: [] };
  }

  const byApp = new Map();
  if (Array.isArray(windows)) {
    for (let i = 0; i < windows.length; i++) {
      const w = windows[i];
      if (!w || w.mine) continue;
      if (typeof w.app !== 'string' || !w.app.trim()) continue;
      const key = w.app.trim().toLowerCase();
      if (!byApp.has(key)) byApp.set(key, []);
      byApp.get(key).push(w);
    }
  }

  let maxSavedI = 0;
  for (let i = 0; i < saved.length; i++) {
    const item = saved[i];
    if (item && item.screen && Number.isInteger(item.screen.i) && item.screen.i > maxSavedI) {
      maxSavedI = item.screen.i;
    }
  }
  const enoughDisplays = sorted.length > maxSavedI;

  const moves = [];
  const missing = [];
  const missingSeen = new Set();

  for (let i = 0; i < saved.length; i++) {
    const item = saved[i];
    if (!item || typeof item.app !== 'string' || !item.app.trim()) continue;

    const app = item.app.trim();
    const key = app.toLowerCase();
    const openList = byApp.get(key);

    if (!openList || !openList.length) {
      if (!missingSeen.has(key)) {
        missingSeen.add(key);
        missing.push(app);
      }
      continue;
    }

    const n = Number.isInteger(item.n) && item.n >= 0 ? item.n : 0;
    const win = openList[n];
    if (!win) continue;

    const savedI = item.screen && Number.isInteger(item.screen.i) && item.screen.i >= 0
      ? item.screen.i
      : 0;
    const targetIdx = Math.min(savedI, sorted.length - 1);
    const wa = sorted[targetIdx].workArea;

    const sameSize = Boolean(
      item.screen &&
      wa.x === (item.screen.x ?? wa.x) && wa.y === (item.screen.y ?? wa.y) &&
      wa.width === item.screen.w &&
      wa.height === item.screen.h
    );
    const useExact = Boolean(
      enoughDisplays &&
      savedI < sorted.length &&
      sameSize &&
      validRect(item.rect) &&
      findScreen(item.rect, sorted) === targetIdx
    );

    const targetRect = useExact
      ? {
        x: item.rect.x,
        y: item.rect.y,
        width: item.rect.width,
        height: item.rect.height
      }
      : rectFromRel(item.rel || { x: 0, y: 0, width: 0.5, height: 0.5 }, wa);

    const targetState = normState(item.state);
    const curState = normState(win.state);

    if (curState === targetState && (curState === 'min' || (validRect(win.rect) && samePlace(win.rect, targetRect)))) {
      continue;
    }

    moves.push({
      h: win.h,
      rect: targetRect,
      state: targetState
    });
  }

  return { moves, missing };
}

function say(list) {
  if (!Array.isArray(list) || !list.length) return '';

  const seen = new Set();
  const names = [];
  for (let i = 0; i < list.length; i++) {
    const raw = list[i];
    if (typeof raw !== 'string') continue;
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    names.push(trimmed[0].toUpperCase() + trimmed.slice(1));
  }

  if (!names.length) return '';
  if (names.length === 1) return names[0];
  if (names.length <= MAX_SAY_NAMES) {
    return names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1];
  }

  const head = names.slice(0, MAX_SAY_NAMES).join(', ');
  const more = names.length - MAX_SAY_NAMES;
  return head + ' and ' + more + ' more';
}

function about(windows, displays, i) {
  if (!Array.isArray(windows) || !windows.length) return [];

  const filterByScreen = i !== null && i !== undefined;
  const sorted = filterByScreen ? sortDisplays(displays) : [];
  if (filterByScreen && (!Number.isInteger(i) || i < 0 || i >= sorted.length)) {
    return [];
  }

  const seen = new Set();
  const out = [];

  for (let idx = 0; idx < windows.length; idx++) {
    const w = windows[idx];
    if (!w || w.mine) continue;
    if (normState(w.state) === 'min') continue;
    if (typeof w.app !== 'string' || !w.app.trim()) continue;

    if (filterByScreen) {
      if (!validRect(w.rect)) continue;
      if (findScreen(w.rect, sorted) !== i) continue;
    }

    const app = w.app.trim();
    const key = app.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(app);
  }

  return out;
}

/** "Time line layout" is the look of his calendar: a layout of windows is one he knows, or the word window is said */
const understand = (text, o) => { const r = ask(text, o), known = Array.isArray(o?.names) && o.names.some(n => cleanName(n) === r?.name); return r?.op === 'use' && r.name !== 'usual' && !known && !/window/i.test(text) ? null : r; };

module.exports = {
  ask: understand,
  keep,
  plan,
  say,
  about
};
