'use strict';

// Autonomous monitor walks for Alfred.
// Pure and testable: clock (now) and random source (rnd) are passed in.

const ACTIVE_MS = 60000;
const AWAY_WAIT_MS = 8000;
const AWAY_COOLDOWN_MS = 60000;
const CALL_HOLD_MS = 3 * 60000;
const MIN_EVERY = 1;
const MAX_EVERY = 240;

const STYLES = ['plain', 'comet', 'breeze', 'bubble', 'firefly', 'loop', 'deep', 'mix'];
const CONCRETE_STYLES = STYLES.filter((s) => s !== 'mix');

function toSet(v) {
  if (!v) return new Set();
  return v instanceof Set ? v : new Set(v);
}

function clamp01(x) {
  if (!Number.isFinite(x)) return 0;
  if (x <= 0) return 0;
  if (x >= 1) return 0.999999999999;
  return x;
}

function randInt(min, max, rnd) {
  return min + Math.floor(clamp01(rnd()) * (max - min + 1));
}

function pickItem(arr, rnd) {
  return arr[randInt(0, arr.length - 1, rnd)];
}

function displayAt(displays, x, y) {
  if (!Array.isArray(displays) || !Number.isFinite(x) || !Number.isFinite(y)) return null;
  for (const d of displays) {
    const b = d && (d.bounds || d.workArea);
    if (!b) continue;
    if (x >= b.x && x < b.x + b.width && y >= b.y && y < b.y + b.height) return d;
  }
  return null;
}

// Which monitors the user is actively using right now.
function workedOn(displays, o = {}) {
  const opts = o || {};
  const used = new Set();

  if (opts.full) {
    for (const id of opts.full) used.add(id);
  }

  if (opts.cursor && Number.isFinite(opts.moved) && opts.moved < ACTIVE_MS) {
    const d = displayAt(displays, opts.cursor.x, opts.cursor.y);
    if (d) used.add(d.id);
  }

  if (opts.front && Number.isFinite(opts.typed) && opts.typed < ACTIVE_MS) {
    const f = opts.front;
    if (
      Number.isFinite(f.x) &&
      Number.isFinite(f.y) &&
      Number.isFinite(f.width) &&
      Number.isFinite(f.height)
    ) {
      const d = displayAt(displays, f.x + f.width / 2, f.y + f.height / 2);
      if (d) used.add(d.id);
    }
  }

  return used;
}

function safeAxis(start, len, wantPad, minPad) {
  let lo = Math.ceil(start + wantPad);
  let hi = Math.floor(start + len - wantPad);
  if (lo <= hi) return [lo, hi];
  lo = Math.ceil(start + minPad);
  hi = Math.floor(start + len - minPad);
  if (lo <= hi) return [lo, hi];
  return null;
}

function safeBands(d, R, outerOnly) {
  const w = d && (d.workArea || d.bounds);
  if (!w || w.width <= 0 || w.height <= 0) return null;

  const wantPad = R * 1.75 + 16;
  const minPad = R * 1.3;
  const yr = safeAxis(w.y, w.height, wantPad, minPad);
  if (!yr) return null;

  if (!outerOnly) {
    const xr = safeAxis(w.x, w.width, wantPad, minPad);
    if (!xr) return null;
    return { xBands: [xr], yMin: yr[0], yMax: yr[1] };
  }

  // Outer left and right thirds of workArea.
  const leftEnd = Math.floor(w.x + w.width / 3);
  const rightStart = Math.ceil(w.x + (w.width * 2) / 3);

  function bandsFor(pad) {
    const lo = Math.ceil(w.x + pad);
    const hi = Math.floor(w.x + w.width - pad);
    if (lo > hi) return [];
    const out = [];
    const lHi = Math.min(hi, leftEnd);
    if (lo <= lHi) out.push([lo, lHi]);
    const rLo = Math.max(lo, rightStart);
    if (rLo <= hi) out.push([rLo, hi]);
    return out;
  }

  let xBands = bandsFor(wantPad);
  if (xBands.length === 0) xBands = bandsFor(minPad);
  if (xBands.length === 0) {
    const xr = safeAxis(w.x, w.width, wantPad, minPad);
    if (!xr) return null;
    xBands = [xr];
  }
  return { xBands, yMin: yr[0], yMax: yr[1] };
}

function pickFromBands(xBands, rnd) {
  let total = 0;
  for (const [a, b] of xBands) total += b - a + 1;
  let k = randInt(0, total - 1, rnd);
  for (const [a, b] of xBands) {
    const len = b - a + 1;
    if (k < len) return a + k;
    k -= len;
  }
  return xBands[xBands.length - 1][1];
}

function distTo(x, y, from) {
  if (!from || !Number.isFinite(from.x) || !Number.isFinite(from.y)) return Infinity;
  return Math.hypot(x - from.x, y - from.y);
}

function pickInMonitor(d, bands, from, minDist, rnd) {
  const { xBands, yMin, yMax } = bands;
  for (let i = 0; i < 40; i++) {
    const x = pickFromBands(xBands, rnd);
    const y = randInt(yMin, yMax, rnd);
    if (distTo(x, y, from) >= minDist) return { id: d.id, x, y };
  }

  // Fallback: check corners of each band to find a valid point even with biased rnd.
  let best = null;
  let bestDist = -1;
  for (const [a, b] of xBands) {
    const corners = [
      [a, yMin],
      [a, yMax],
      [b, yMin],
      [b, yMax],
    ];
    for (const [x, y] of corners) {
      const dist = distTo(x, y, from);
      if (dist >= minDist && dist > bestDist) {
        bestDist = dist;
        best = { id: d.id, x, y };
      }
    }
  }
  return best;
}

// Pick the next spot { id, x, y } for the middle of Alfred's ring, or null.
function pickSpot(displays, R, o = {}) {
  if (!Array.isArray(displays) || displays.length === 0) return null;
  if (!Number.isFinite(R) || R <= 0) return null;

  const opts = o || {};
  const avoid = toSet(opts.avoid);
  const full = toSet(opts.full);
  const from = opts.from || null;
  const rnd = typeof opts.rnd === 'function' ? opts.rnd : Math.random;
  const minDist = R * 2.4;

  const usable = [];
  for (const d of displays) {
    if (!d || full.has(d.id)) continue;
    if (safeBands(d, R, false)) usable.push(d);
  }
  if (usable.length === 0) return null;

  const free = usable.filter((d) => !avoid.has(d.id));
  const outerOnly = free.length === 0;
  const pool = outerOnly ? usable : free;

  const hasFrom = from !== null && from.id !== undefined && from.id !== null;
  const same = hasFrom ? pool.filter((d) => d.id === from.id) : [];
  const others = hasFrom ? pool.filter((d) => d.id !== from.id) : pool;

  const order = [];
  if (same.length > 0 && others.length > 0) {
    // In 3 of 4 cases pick another monitor first when one is free.
    const preferOther = clamp01(rnd()) < 0.75;
    const first = preferOther ? pickItem(others, rnd) : same[0];
    order.push(first);
    for (const d of others) if (d !== first) order.push(d);
    if (first !== same[0]) order.push(same[0]);
  } else {
    const first = pickItem(pool, rnd);
    order.push(first);
    for (const d of pool) if (d !== first) order.push(d);
  }

  for (const d of order) {
    const bands = safeBands(d, R, outerOnly);
    if (!bands) continue;
    const spot = pickInMonitor(d, bands, from, minDist, rnd);
    if (spot) return spot;
  }
  return null;
}

class Walk {
  constructor(store, { now = () => Date.now(), rnd = Math.random } = {}) {
    this.store = store;
    this.now = now;
    this.rnd = rnd;

    const loaded = store && typeof store.load === 'function' ? store.load('walk', {}) : {};
    this.d = { on: true, every: 10, style: 'deep', ...(loaded || {}) };
    this.d.on = Boolean(this.d.on);
    if (!Number.isFinite(this.d.every) || this.d.every < MIN_EVERY || this.d.every > MAX_EVERY) {
      this.d.every = 10;
    }
    if (!STYLES.includes(this.d.style)) {
      this.d.style = 'mix';
    }

    this._lastWalk = -Infinity;
    this._busySince = null;
    this._holdUntil = -Infinity;
    this._lastStyle = null;
    this.next = this._planNext();
  }

  _planNext(t = this.now()) {
    const base = this.d.every * 60000;
    const factor = 0.8 + clamp01(this.rnd()) * 0.4;
    return t + Math.round(base * factor);
  }

  save() {
    if (this.store && typeof this.store.save === 'function') {
      this.store.save('walk', this.d);
    }
  }

  due(s) {
    if (!s || !s.free || !this.d.on) {
      this._busySince = null;
      return null;
    }

    const t = this.now();
    if (t < this._holdUntil) {
      this._busySince = null;
      return null;
    }

    const onWorked = Boolean(
      s.worked &&
      s.here !== undefined &&
      s.here !== null &&
      typeof s.worked.has === 'function' &&
      s.worked.has(s.here)
    );

    if (onWorked) {
      if (this._busySince === null) this._busySince = t;
      if (t - this._busySince > AWAY_WAIT_MS && t - this._lastWalk >= AWAY_COOLDOWN_MS) {
        return 'away';
      }
    } else {
      this._busySince = null;
    }

    if (t >= this.next) return 'time';
    return null;
  }

  walked() {
    const t = this.now();
    this._lastWalk = t;
    this._busySince = null;
    this.next = this._planNext(t);
  }

  called() {
    const t = this.now();
    this._holdUntil = t + CALL_HOLD_MS;
    this._busySince = null;
  }

  set({ on, every, style } = {}) {
    if (typeof on === 'boolean') {
      this.d.on = on;
    }
    if (every !== undefined && Number.isFinite(every) && every >= MIN_EVERY && every <= MAX_EVERY) {
      this.d.every = every;
      this.next = this._planNext();
    }
    if (style !== undefined && STYLES.includes(style)) {
      this.d.style = style;
    }
    this.save();
    return this.d;
  }

  way() {
    if (this.d.style !== 'mix') {
      this._lastStyle = this.d.style;
      return this.d.style;
    }
    const pool = CONCRETE_STYLES.filter((s) => s !== this._lastStyle);
    const picked = pickItem(pool, this.rnd);
    this._lastStyle = picked;
    return picked;
  }
}

Walk.STYLES = STYLES;

// Speech and text parser for walk commands.

const FRONT_RE = /^(?:(?:hey|hi|ok|okay|yo|well|so|excuse me)\s+|(?:alfred|alferd|alford)\s+|(?:please|pls)\s+|(?:can|could|would|will)\s+you\s+|just\s+)/;
const BACK_RE = /(?:\s+(?:alfred|alferd|alford)|\s+(?:please|pls)|\s+(?:thanks|thank you)|\s+(?:can|could|would|will)\s+you|\s+for me)$/;

const STYLE_MAP = {
  plain: 'plain',
  plane: 'plain',
  simple: 'plain',
  comet: 'comet',
  comets: 'comet',
  comment: 'comet',
  breeze: 'breeze',
  breaze: 'breeze',
  breezy: 'breeze',
  bubble: 'bubble',
  bubbles: 'bubble',
  bubbly: 'bubble',
  firefly: 'firefly',
  'fire fly': 'firefly',
  fireflies: 'firefly',
  'fire flies': 'firefly',
  loop: 'loop',
  loops: 'loop',
  loopy: 'loop',
  looping: 'loop',
  deep: 'deep',
  deeply: 'deep',
  mix: 'mix',
  mixed: 'mix',
  random: 'mix',
  randomly: 'mix',
};

const STYLE_KEYS = Object.keys(STYLE_MAP)
  .sort((a, b) => b.length - a.length)
  .join('|');

const STYLES_RES = [
  /^(?:which|what)\s+(?:kind\s+of\s+|kinds\s+of\s+|types\s+of\s+)?(?:floats?|floating|walk|walking)\s*(?:styles?|modes?|ways?|options?)?\s+(?:are\s+there|are\s+available|do\s+you\s+(?:have|know|do)|can\s+you\s+do|exist)$/,
  /^(?:what|which)\s+(?:are\s+)?(?:all\s+)?(?:the|your)\s+(?:float|floating|walk|walking)\s*(?:styles?|modes?|ways?|options?)$/,
  /^(?:how|in\s+what\s+ways?|what\s+ways?)\s+(?:can|do)\s+you\s+(?:float|walk\s+around|wander)$/,
  /^(?:list|show(?:\s+me)?|tell\s+me|name)\s+(?:all\s+)?(?:the\s+|your\s+)?(?:floats|float\s+(?:styles?|modes?|options?)|walk\s+(?:styles?|modes?|options?))$/,
];

const NEXT_STYLE_RES = [
  /^(?:(?:try|use|pick|do|switch\s+to|change\s+to)\s+)?(?:a\s+|an\s+)?(?:another|different|next|new|other)\s+(?:float|floating|walk|walking)(?:\s+(?:style|mode|way))?$/,
  /^(?:change|switch)\s+(?:the\s+|your\s+)?(?:float|floating|walk|walking)(?:\s+(?:style|mode|way))?$/,
];

const MIX_STYLE_RES = [
  /^surprise\s+me\s+with\s+(?:the\s+|your\s+|a\s+)?(?:floats?|float\s+style|how\s+you\s+float)$/,
  /^(?:mix\s+up|shuffle)\s+(?:the\s+|your\s+)?(?:floats?|float\s+styles?|walks?)$/,
  /^(?:use\s+)?(?:a\s+)?mix\s+of\s+(?:the\s+)?floats?$/,
];

const PICK_STYLE_RES = [
  new RegExp(
    '^(?:float|walk|fly|move|wander|wonder|drift|glide)(?:\\s+around)?\\s+like\\s+(?:a\\s+|an\\s+|the\\s+)?(' +
      STYLE_KEYS +
      ')$'
  ),
  new RegExp('^(?:float|walk|fly)(?:\\s+around)?\\s+(?:in\\s+(?:a\\s+)?)?(' + STYLE_KEYS + ')$'),
  new RegExp(
    '^(?:use|try|switch\\s+to|change\\s+to|pick|choose|do|set)(?:\\s+the|\\s+a|\\s+an)?\\s+(' +
      STYLE_KEYS +
      ')\\s+(?:float|floating|walk|walking|style|mode)$'
  ),
  new RegExp(
    '^(?:set|change|switch|make)\\s+(?:the\\s+|your\\s+)?(?:float|floating|walk|walking)(?:\\s+(?:style|mode))?\\s+to\\s+(?:the\\s+|a\\s+|an\\s+)?(' +
      STYLE_KEYS +
      ')$'
  ),
];

const MORE_LESS_RES = [
  /^(?:walk|float|wander|wonder|roam|rome|fly|move|stroll)(?:\s+around)?\s+(?:a\s+(?:bit|little)\s+)?(more|less)\s+(?:often|frequently)$/,
  /^(?:go\s+for\s+walks?|take\s+walks?)\s+(?:a\s+(?:bit|little)\s+)?(more|less)\s+(?:often|frequently)$/,
  /^(more|less)\s+(?:often|frequent)\s+(?:walks?|floats?)$/,
];

const LESS_OFTEN_RE =
  /^(?:don't|do\s+not)\s+(?:walk|float|wander|wonder|roam|move|fly)(?:\s+around)?\s+(?:so|that|too)\s+(?:often|frequently|much)$/;

const EVERY_VERB_RE =
  /^(?:(?:walk|float|wander|wonder|roam|rome|fly|stroll)(?:\s+around)?|move\s+around|go\s+for\s+a\s+walk|take\s+a\s+walk|walks?)\s+((?:every|evry|(?:once|twice)\s+(?:every|evry|per|an?))\b.+|hourly)$/;

const EVERY_SET_RE =
  /^(?:set|change)\s+(?:the\s+|your\s+)?(?:walk|float)\s+(?:interval|time|frequency)\s+to\s+(.+)$/;

const OFF_RES = [
  /^(?:you\s+can\s+)?(?:stop|quit|pause|disable|turn\s+off)\s+(?:walking|floating|wandering|wondering|roaming|moving\s+around|flying\s+around)(?:\s+around)?(?:\s+for\s+(?:now|a\s+bit|a\s+while))?$/,
  /^(?:turn\s+off|disable|stop|pause)\s+(?:the\s+|your\s+)?(?:walks?|auto\s*walk)$/,
  /^(?:don't|do\s+not|never)\s+(?:walk|float|wander|wonder|roam|rome|move|fly|stroll)(?:\s+around|\s+away)?(?:\s+(?:anymore|by\s+yourself|on\s+your\s+own|for\s+now))?$/,
  /^no\s+more\s+(?:walks?|walking|wandering|wondering|floating|roaming|moving\s+around)$/,
  /^stay\s+(?:right\s+)?(?:where\s+you\s+are|there|here|put|still|in\s+place|in\s+one\s+place)$/,
  /^(?:stand|hold|sit|keep)\s+still$/,
];

const ON_RES = [
  /^(?:you\s+(?:can|may)|feel\s+free\s+to|go\s+ahead\s+and)\s+(?:walk|float|wander|wonder|roam|rome|move|fly)(?:\s+around)?(?:\s+(?:again|freely|by\s+yourself|on\s+your\s+own))?$/,
  /^(?:start|resume|enable|turn\s+on)\s+(?:the\s+|your\s+)?(?:walks?|walking|wandering|wondering|floating|roaming|moving\s+around|auto\s*walk)(?:\s+around)?(?:\s+again)?$/,
  /^(?:walk|float|wander|wonder|move|fly|roam|rome)(?:\s+around)?\s+(?:again|by\s+yourself|on\s+your\s+own|freely|automatically|whenever\s+you\s+want)$/,
  /^(?:roam|rome)(?:\s+(?:around|freely|again))?$/,
  /^(?:you're\s+)?free\s+to\s+(?:roam|rome|walk|wander|wonder|float|move)(?:\s+around)?$/,
];

const GO_RES = [
  /^go\s+(?:for|on)\s+a\s+(?:little\s+|short\s+|quick\s+)?(?:walk|stroll|wander|float|fly)(?:\s+a\s+bit)?$/,
  /^(?:take|have)\s+a\s+(?:little\s+|short\s+|quick\s+)?(?:walk|stroll|wander|float)(?:\s+around)?(?:\s+a\s+bit)?$/,
  /^(?:walk|wander|wonder|float|fly|drift|stroll)\s+around(?:\s+(?:a\s+bit|a\s+little|for\s+a\s+bit|some|now))?$/,
  /^go\s+(?:walk|wander|wonder|float|fly|stroll)(?:\s+around)?(?:\s+(?:a\s+bit|a\s+little))?$/,
  /^stretch\s+your\s+legs(?:\s+a\s+bit)?$/,
  /^(?:float|walk|fly|move)\s+somewhere\s+else$/,
];

const NUM_WORDS = {
  a: 1,
  an: 1,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
  seventy: 70,
  eighty: 80,
  ninety: 90,
  couple: 2,
};

function cleanText(text) {
  return text
    .toLowerCase()
    .replace(/[\u2018\u2019`]/g, "'")
    .replace(/-/g, ' ')
    .replace(/[^a-z0-9'\s.]/g, ' ')
    .replace(/\.(?!\d)/g, ' ')
    .replace(/\bdont\b/g, "don't")
    .replace(/\bwont\b/g, "won't")
    .replace(/\bcant\b/g, "can't")
    .replace(/\s+/g, ' ')
    .trim();
}

function stripPolite(s) {
  let prev = '';
  while (s !== prev) {
    prev = s;
    s = s.replace(FRONT_RE, '').replace(BACK_RE, '').trim();
  }
  return s;
}

function parseNum(s) {
  const t = s.trim();
  if (/^\d+(?:\.\d+)?$/.test(t)) return Number(t);
  if (NUM_WORDS[t] !== undefined) return NUM_WORDS[t];
  const parts = t.split(/\s+/);
  if (parts.length === 2 && NUM_WORDS[parts[0]] >= 20 && NUM_WORDS[parts[1]] >= 1 && NUM_WORDS[parts[1]] <= 9) {
    return NUM_WORDS[parts[0]] + NUM_WORDS[parts[1]];
  }
  return NaN;
}

function parseMinutes(raw) {
  let s = raw.trim().replace(/^once\s+(?=(?:every|evry)\b)/, '');
  if (s === 'hourly' || /^(?:once\s+(?:an?|per)\s+hour|(?:every|evry)\s+(?:single\s+)?(?:an?\s+|one\s+)?hours?)$/.test(s)) {
    return 60;
  }
  if (/^twice\s+(?:an?|per)\s+hour$/.test(s)) return 30;
  if (/^(?:(?:every|evry)\s+)?half\s+(?:an?\s+)?hour$/.test(s)) return 30;
  if (/^(?:(?:every|evry)\s+)?quarter\s+(?:of\s+)?(?:an?\s+)?hour$/.test(s)) return 15;
  if (/^(?:(?:every|evry)\s+)?(?:an?\s+)?hour\s+and\s+a\s+half$/.test(s)) return 90;
  if (/^(?:once\s+(?:a|per)\s+minute|(?:every|evry)\s+(?:single\s+)?minute)$/.test(s)) return 1;

  s = s.replace(/^(?:every|evry)\s+/, '');
  let m = s.match(/^(.+?)\s+and\s+a\s+half\s+(?:hours?|hrs?)$/);
  if (m) {
    const n = parseNum(m[1]);
    if (Number.isFinite(n) && n > 0) return Math.round(n * 60 + 30);
  }
  m = s.match(/^(.+?)(?:\s+of)?\s+(minutes?|mins?|min|hours?|hrs?|hr)$/);
  if (m) {
    const n = parseNum(m[1]);
    if (Number.isFinite(n) && n > 0) {
      return Math.max(1, Math.round(/^h/.test(m[2]) ? n * 60 : n));
    }
  }
  return null;
}

function ask(text) {
  if (typeof text !== 'string') return null;
  const s = stripPolite(cleanText(text)).replace(/\b(?:the )?(?:far and near|near and far)\b/, 'deep').replace(/^(walk|move|wander|stroll|float|fly|go|roam)( around| freely| around freely| freely around)? (?:around |on |between |over |across |along )?(?:my|the|all my|all the|all) (?:monitors|screens|displays|desktop)(?: a bit| a little)?$/, (_, v, m) => /freely/.test(m || '') ? 'walk freely' : 'walk around').replace(/^(float|walk|fly)(?: around)? deep$/, 'use the deep float').replace(/^use deep$/, 'use the deep float').replace(/^move around$/, 'walk around');
  if (!s) return null;

  for (const re of STYLES_RES) {
    if (re.test(s)) return { op: 'styles' };
  }

  for (const re of NEXT_STYLE_RES) {
    if (re.test(s)) return { op: 'style', style: 'next' };
  }

  for (const re of MIX_STYLE_RES) {
    if (re.test(s)) return { op: 'style', style: 'mix' };
  }

  if (/^(?:fly|float|walk)\s+in\s+a\s+plane$/.test(s)) return null;
  for (const re of PICK_STYLE_RES) {
    const m = s.match(re);
    if (m && STYLE_MAP[m[1]]) return { op: 'style', style: STYLE_MAP[m[1]] };
  }

  if (LESS_OFTEN_RE.test(s)) return { op: 'every', by: 'less' };
  for (const re of MORE_LESS_RES) {
    const m = s.match(re);
    if (m) return { op: 'every', by: m[1] };
  }

  let m = s.match(EVERY_VERB_RE) || s.match(EVERY_SET_RE);
  if (m) {
    const minutes = parseMinutes(m[1]);
    if (minutes !== null) return { op: 'every', minutes };
  }

  for (const re of OFF_RES) {
    if (re.test(s)) return { op: 'off' };
  }

  for (const re of ON_RES) {
    if (re.test(s)) return { op: 'on' };
  }

  for (const re of GO_RES) {
    if (re.test(s)) return { op: 'go' };
  }

  return null;
}

module.exports = { Walk, pickSpot, workedOn, ask };
