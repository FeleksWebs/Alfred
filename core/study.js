'use strict';

// Offline self-study routines Alfred runs while wandering the screen.
// Pure and testable: clock (now) and randomness (rnd) are passed in.

const KINDS = {
  misheard: 'Thinking about a mistake',
  talks: 'Reading back our talks',
  korean: 'Sorting Korean words',
  self: 'Testing myself',
  ideas: 'Looking for ideas',
};

const MAX_PER_DAY = 6;
const MAX_DAYS = 14;
const MAX_ASKED = 200;
const MAX_LEARNED = 200;
const MAX_IDEAS = 200;
const MAX_SELF_CASES = 40;
const MAX_KOREAN = 5;

const MISHEARD_EXAMPLES = [
  'remind me to call Mom at 5 pm',
  'remind me to take medicine in 30 minutes',
  'what are my reminders',
  'add finish the report to my to-do list',
  'show my to-do list',
  'mark finish the report as done',
  'add milk to the shopping list',
  'show my shopping list',
  'what is on my calendar today',
  'what is on my calendar tomorrow',
  'add dentist at 3 pm on Friday to my calendar',
  'set a timer for 10 minutes',
  'cancel the timer',
  'how much time is left on the timer',
  'volume up',
  'volume down',
  'mute the volume',
  'play music',
  'pause music',
  'next song',
  'open notepad',
  'open calculator',
  'move to the left monitor',
  'move to the right monitor',
  'summarise report.pdf',
  'summarise the file on my clipboard',
  'ask the online team for the weather',
  'ask the online team for the weather in London',
  'take a note: buy flowers on Sunday',
  'show my notes',
  'hide',
  'show the chat',
];

const MISHEARD_SYSTEM = [
  'You help Alfred, an offline desktop butler, understand one sentence the user said.',
  'Here are example commands Alfred knows:',
  ...MISHEARD_EXAMPLES.map((line) => '- ' + line),
  'Reply with ONE short command in the same style that means the same as what the user said.',
  'Keep any numbers and names from the user sentence. Do not invent any.',
  'If no command matches, reply with only: NONE',
  'Reply with one line only and no extra words.',
].join('\n');

const IDEAS_SYSTEM = [
  'You help Alfred, a private offline desktop butler, think of ONE small new skill.',
  'Read what the user asked lately and suggest one small offline skill Alfred is missing.',
  'Start with a simple verb, 3 to 14 words, lowercase after the first word.',
  'No people or brand names, no money, no email sending, no passwords, no deleting files.',
  'If nothing fits, reply with only: NONE',
  'Reply with one line only and no extra words.',
].join('\n');

const VERBS = new Set([
  'add', 'alert', 'announce', 'archive', 'arrange', 'ask', 'backup', 'block',
  'bookmark', 'browse', 'build', 'calculate', 'capture', 'change', 'check',
  'clean', 'clear', 'clip', 'close', 'collect', 'compare', 'compress',
  'connect', 'convert', 'copy', 'count', 'create', 'crop', 'cut', 'define',
  'describe', 'detect', 'dim', 'disable', 'display', 'draft', 'draw', 'edit',
  'enable', 'estimate', 'explain', 'export', 'extract', 'fetch', 'file',
  'filter', 'find', 'fix', 'flip', 'focus', 'format', 'generate', 'get',
  'give', 'group', 'guide', 'help', 'hide', 'highlight', 'import', 'index',
  'insert', 'inspect', 'join', 'keep', 'launch', 'link', 'list', 'load',
  'locate', 'lock', 'log', 'look', 'lower', 'make', 'manage', 'map', 'mark',
  'match', 'measure', 'merge', 'maximize', 'minimize', 'monitor', 'move',
  'mute', 'name', 'navigate', 'note', 'notify', 'open', 'order', 'organise',
  'organize', 'outline', 'pack', 'parse', 'paste', 'pause', 'pick', 'pin',
  'plan', 'play', 'plot', 'point', 'postpone', 'predict', 'prepare',
  'preview', 'print', 'prioritise', 'prioritize', 'protect', 'pull', 'push',
  'put', 'queue', 'quiet', 'quiz', 'quote', 'raise', 'rank', 'read',
  'rearrange', 'recall', 'record', 'refresh', 'reload', 'remember', 'remind',
  'rename', 'reopen', 'repeat', 'replace', 'reply', 'report', 'rescale',
  'reset', 'resize', 'resolve', 'restart', 'restore', 'resume', 'review',
  'rewrite', 'rotate', 'round', 'run', 'save', 'scan', 'schedule', 'score',
  'scroll', 'search', 'select', 'send', 'separate', 'set', 'share',
  'shorten', 'show', 'shuffle', 'silence', 'simplify', 'skip', 'sleep',
  'snap', 'snooze', 'solve', 'sort', 'speak', 'spell', 'split', 'start',
  'stop', 'store', 'stretch', 'suggest', 'summarise', 'summarize', 'swap',
  'switch', 'sync', 'tag', 'take', 'teach', 'tell', 'test', 'tidy', 'tile',
  'time', 'toggle', 'track', 'translate', 'trim', 'turn', 'type', 'unmute',
  'unpack', 'unpin', 'unzip', 'update', 'view', 'wake', 'warn', 'watch',
  'weigh', 'whisper', 'wrap', 'write', 'zip', 'zoom',
]);

const MONEY_RE =
  /\b(?:money|pay|paying|payment|payments|paid|buy|buying|purchase|purchasing|bank|banking|credit|debit|card|wallet|invoice|invoices|bill|bills|billing|tax|taxes|crypto|bitcoin|stock|stocks|trade|trading|transfer|dollar|dollars|euro|euros|pound|pounds|currency|price|prices|checkout|subscription|subscriptions|refund|budget)\b|[€$£¥]/i;

const EMAIL_SEND_RE =
  /^(?:e-?mail|mail)\b|\b(?:e-?mailing|mailing)\b|\b(?:send|sending|forward|forwarding|reply|replying|compose|composing)\b.*\b(?:e-?mails?|mails?|messages?|inbox|gmail|outlook)\b|\b(?:e-?mails?|mails?|gmail|outlook)\b.*\b(?:send|sending|out|to|reply|forward)\b/i;

const PASSWORD_RE =
  /\b(?:password|passwords|passcode|passcodes|passphrase|passphrases|pincode|pin\s+code|secret|secrets|credential|credentials|login|logins|log-in|sign-in|signin|token|tokens|keychain|otp|2fa|mfa|auth|authenticate)\b/i;

const DELETE_RE =
  /\b(?:delete|deleting|deletion|remove|removing|removal|erase|erasing|wipe|wiping|purge|purging|destroy|destroying|shred|shredding|trash|trashing|uninstall|uninstalling)\b/i;

const LEADING_RE = /^(?:alfred|please|can you|could you)(?:\s+|$)/;

function hasOwn(obj, prop) {
  return Boolean(obj) && Object.prototype.hasOwnProperty.call(obj, prop);
}

function dayKey(ms) {
  return new Date(ms).toISOString().slice(0, 10);
}

function randIndex(rnd, len) {
  const r = Number(rnd());
  if (!Number.isFinite(r) || r <= 0) return 0;
  if (r >= 1) return len - 1;
  return Math.floor(r * len);
}

// Lowercase, no punctuation, single spaces.
function cleanText(text) {
  if (typeof text !== 'string') return '';
  return text
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Key for learned sentences: cleanText without leading polite prefixes.
function key(text) {
  let out = cleanText(text);
  while (LEADING_RE.test(out)) {
    out = out.replace(LEADING_RE, '').trim();
  }
  return out.replace(/(?: (?:please|alfred|now|for me|thanks|thank you))+$/, '');
}

// Token stream splitting letters and digits so "5pm" matches "5 PM".
function tokenText(text) {
  const parts = String(text).toLowerCase().match(/\p{L}+|\p{N}+/gu) || [];
  return ' ' + parts.join(' ') + ' ';
}

function numbersOf(text) {
  return String(text).match(/\d+(?:[.,:]\d+)*/g) || [];
}

function capitalizedWordsAfterFirst(words) {
  const found = [];
  for (let i = 1; i < words.length; i++) {
    const token = words[i].replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
    if (token && !/^I(?:['’]\w+)?$/.test(token) && /\p{Lu}/u.test(token)) found.push(token);
  }
  return found;
}

function longWords(text) {
  const list = String(text).toLowerCase().match(/\p{L}{4,}/gu) || [];
  return new Set(list);
}

function alike(a, b) {
  const setA = longWords(a);
  const setB = longWords(b);
  if (!setA.size || !setB.size) return false;
  let same = 0;
  for (const w of setA) {
    if (setB.has(w)) same++;
  }
  if (same * 2 > setA.size) return true;
  if (setB.size >= 2 && same * 2 > setB.size) return true;
  return false;
}

function endDot(text) {
  return /[.!?]$/.test(text) ? text : text + '.';
}

// Check one AI guess for a sentence Alfred did not understand.
function meant(out, said, knows) {
  if (typeof out !== 'string' || typeof said !== 'string') return null;
  if (typeof knows !== 'function') return null;

  const line = out.trim();
  if (!line || /[\r\n]/.test(line)) return null;
  if (/^none[.!?]*$/i.test(line)) return null;

  const words = line.split(/\s+/).filter(Boolean);
  if (!words.length || words.length > 14) return null;

  if (cleanText(line) === cleanText(said)) return null;

  const saidNums = new Set(numbersOf(said));
  for (const num of numbersOf(line)) {
    if (!saidNums.has(num)) return null;
  }

  const saidTokens = tokenText(said);
  for (const name of capitalizedWordsAfterFirst(words)) {
    const parts = name.toLowerCase().match(/\p{L}+|\p{N}+/gu) || [];
    if (!parts.length) continue;
    if (!saidTokens.includes(' ' + parts.join(' ') + ' ')) return null;
  }

  let ok = false;
  try {
    ok = Boolean(knows(line));
  } catch (_) {
    return null;
  }
  if (!ok) return null;

  return line;
}

// Check one AI idea for a small missing skill.
function idea(out, known = []) {
  if (typeof out !== 'string') return null;

  const line = out.trim();
  if (!line || /[\r\n]/.test(line)) return null;
  if (/^none[.!?]*$/i.test(line)) return null;

  const words = line.split(/\s+/).filter(Boolean);
  if (words.length < 3 || words.length > 14) return null;

  const first = words[0].toLowerCase().replace(/^[^a-z]+|[^a-z]+$/g, '');
  if (!VERBS.has(first)) return null;

  if (capitalizedWordsAfterFirst(words).length > 0) return null;

  if (MONEY_RE.test(line)) return null;
  if (EMAIL_SEND_RE.test(line)) return null;
  if (PASSWORD_RE.test(line)) return null;
  if (DELETE_RE.test(line)) return null;

  if (Array.isArray(known)) {
    for (const item of known) {
      if (typeof item === 'string' && alike(line, item)) return null;
    }
  }

  return line;
}

class Study {
  constructor(store, { now = () => Date.now(), rnd = Math.random, on = () => true } = {}) {
    this.store = store;
    this.now = now;
    this.rnd = rnd;
    this.on = on;
    const loaded = (store && typeof store.load === 'function' ? store.load('study', {}) : null) || {};
    this.d = {
      learned: {},
      asked: {},
      done: {},
      last: '',
      ideas: [],
      days: [],
      ...loaded,
    };
    if (!this.d.learned || typeof this.d.learned !== 'object') this.d.learned = {};
    if (!this.d.asked || typeof this.d.asked !== 'object') this.d.asked = {};
    if (!this.d.done || typeof this.d.done !== 'object') this.d.done = {};
    if (!Array.isArray(this.d.ideas)) this.d.ideas = [];
    if (!Array.isArray(this.d.days)) this.d.days = [];
  }

  save() {
    if (this.store && typeof this.store.save === 'function') {
      this.store.save('study', this.d);
    }
  }

  _todayCount(kind) {
    const today = dayKey(this.now());
    const entry = this.d.days.find((d) => d && d.day === today);
    if (!entry || !entry.kinds) return 0;
    return Number(entry.kinds[kind]) || 0;
  }

  _bumpDay(kind) {
    const today = dayKey(this.now());
    let entry = this.d.days.find((d) => d && d.day === today);
    if (!entry) {
      entry = { day: today, kinds: {} };
      this.d.days.push(entry);
    }
    if (!entry.kinds || typeof entry.kinds !== 'object') entry.kinds = {};
    entry.kinds[kind] = (Number(entry.kinds[kind]) || 0) + 1;
    if (this.d.days.length > MAX_DAYS) {
      this.d.days = this.d.days.slice(-MAX_DAYS);
    }
  }

  _askedKey(said) {
    return key(said) || cleanText(said);
  }

  _markAsked(said) {
    const k = this._askedKey(said);
    if (!k) return;
    this.d.asked[k] = this.now();
    const keys = Object.keys(this.d.asked);
    if (keys.length > MAX_ASKED) {
      keys.sort((a, b) => (Number(this.d.asked[a]) || 0) - (Number(this.d.asked[b]) || 0));
      const drop = keys.length - MAX_ASKED;
      for (let i = 0; i < drop; i++) {
        delete this.d.asked[keys[i]];
      }
    }
  }

  _hasIdeaToday() {
    const today = dayKey(this.now());
    return this.d.ideas.some((item) => item && Number.isFinite(item.at) && dayKey(item.at) === today);
  }

  // Pick which study kind to do on this walk, or null when nothing can run.
  next(have) {
    const counts = have || {};
    const eligible = Object.keys(KINDS).filter((k) => {
      if (!(Number(counts[k]) > 0)) return false;
      if (!this.on(k)) return false;
      return this._todayCount(k) < MAX_PER_DAY;
    });
    if (!eligible.length) return null;

    const pool = eligible.length > 1
      ? eligible.filter((k) => k !== this.d.last)
      : eligible;
    const pick = pool[randIndex(this.rnd, pool.length)];

    this.d.last = pick;
    this._bumpDay(pick);
    this.save();
    return pick;
  }

  // Review the newest misunderstood sentence not yet asked about.
  async misheard(list, once, knows) {
    if (!Array.isArray(list) || !list.length) return null;

    let item = null;
    for (let i = list.length - 1; i >= 0; i--) {
      const entry = list[i];
      if (!entry || typeof entry.said !== 'string') continue;
      const said = entry.said.trim();
      const k = this._askedKey(said);
      if (!k || hasOwn(this.d.asked, k)) continue;
      item = { said, answer: entry.answer };
      break;
    }
    if (!item) return null;

    let out = null;
    if (typeof once === 'function') {
      try {
        out = await once(MISHEARD_SYSTEM, item.said);
      } catch (_) {
        out = null;
      }
    }

    this._markAsked(item.said);
    const means = meant(out, item.said, knows);
    this.d.done.misheard = { at: this.now(), ok: Boolean(means) };
    this.save();

    if (!means) return null;
    return { said: item.said, means };
  }

  // Save a learned sentence mapping after the user confirms it.
  learn(said, means) {
    const k = key(said);
    const m = typeof means === 'string' ? means.trim() : '';
    if (!k || !m) return false;

    if (hasOwn(this.d.learned, k)) delete this.d.learned[k];
    this.d.learned[k] = m;

    const keys = Object.keys(this.d.learned);
    while (keys.length > MAX_LEARNED) {
      delete this.d.learned[keys.shift()];
    }
    this.save();
    return true;
  }

  find(text) {
    const k = key(text);
    if (!k || !hasOwn(this.d.learned, k)) return null;
    return this.d.learned[k];
  }

  forget(text) {
    const k = key(text);
    if (!k || !hasOwn(this.d.learned, k)) return false;
    delete this.d.learned[k];
    this.save();
    return true;
  }

  all() {
    return Object.keys(this.d.learned).map((said) => ({
      said,
      means: this.d.learned[said],
    }));
  }

  // Ask the AI for one small missing skill, at most one new idea per day.
  async ideas(lines, once, known = []) {
    if (this._hasIdeaToday()) return null;
    if (!Array.isArray(lines)) return null;

    const recent = lines
      .filter((s) => typeof s === 'string' && s.trim())
      .map((s) => s.trim())
      .slice(-50);
    if (!recent.length) return null;

    let out = null;
    if (typeof once === 'function') {
      try {
        out = await once(IDEAS_SYSTEM, recent.join('\n'));
      } catch (_) {
        out = null;
      }
    }

    const prev = this.d.ideas
      .map((x) => (typeof x === 'string' ? x : (x && x.text) || ''))
      .filter(Boolean);
    const allKnown = (Array.isArray(known) ? known : []).concat(prev);
    const picked = idea(out, allKnown);
    if (!picked) return null;

    this.d.ideas.push({ text: picked, at: this.now() });
    if (this.d.ideas.length > MAX_IDEAS) {
      this.d.ideas = this.d.ideas.slice(-MAX_IDEAS);
    }
    this.d.done.ideas = { at: this.now(), ok: true };
    this.save();
    return picked;
  }

  // Test Alfred against up to 40 random practice sentences without AI.
  self(cases, hear) {
    const list = Array.isArray(cases) ? cases.slice() : [];
    if (!list.length || typeof hear !== 'function') {
      this.d.done.self = { at: this.now(), tried: 0, missed: 0 };
      this.save();
      return { tried: 0, missed: [] };
    }

    const take = Math.min(MAX_SELF_CASES, list.length);
    if (list.length > MAX_SELF_CASES) {
      for (let i = 0; i < take; i++) {
        const j = i + randIndex(this.rnd, list.length - i);
        const tmp = list[i];
        list[i] = list[j];
        list[j] = tmp;
      }
    }
    const picked = list.slice(0, take);

    const missed = [];
    for (const c of picked) {
      let ok = false;
      try {
        const res = hear(c.say);
        ok = Boolean(c.ok(res));
      } catch (_) {
        ok = false;
      }
      if (!ok) missed.push(c.say);
    }

    this.d.done.self = { at: this.now(), tried: picked.length, missed: missed.length };
    this.save();
    return { tried: picked.length, missed };
  }

  // Pick up to five Korean words: most missed first, then new of lowest level.
  korean(items, box = {}) {
    const list = Array.isArray(items) ? items : [];
    const stats = box && typeof box === 'object' ? box : {};

    const missed = [];
    const fresh = [];

    for (const item of list) {
      if (!item || typeof item.ko !== 'string') continue;
      const st = hasOwn(stats, item.ko) ? stats[item.ko] : null;
      const miss = (st && Number(st.miss)) || 0;
      const n = (st && Number(st.n)) || 0;
      const level = Number(item.level) || 0;

      if (miss > 0) {
        missed.push({ item, miss, n, level });
      } else if (n === 0) {
        fresh.push({ item, level });
      }
    }

    missed.sort((a, b) => (b.miss - a.miss) || (a.n - b.n) || (a.level - b.level));
    fresh.sort((a, b) => a.level - b.level);

    const picked = missed.concat(fresh).slice(0, MAX_KOREAN).map((x) => x.item);
    this.d.words = { at: this.now(), list: picked.map((x) => x.ko) };
    this.save();
    return picked;
  }

  // Build one polite sentence Alfred can tell the user later, or null.
  report(kind, result) {
    if (!result) return null;

    if (kind === 'misheard') {
      if (!result.said || !result.means) return null;
      return 'You said \u201c' + result.said + '\u201d, {sir}, and I did not understand. Did you mean: ' + result.means + '?';
    }

    if (kind === 'self') {
      const tried = Number(result.tried) || 0;
      const missed = Array.isArray(result.missed)
        ? result.missed.length
        : (Number(result.missed) || 0);
      if (tried <= 0 || missed <= 0) return null;
      return 'I tried ' + tried + ' practice sentences and missed ' + missed + ', {sir}.';
    }

    if (kind === 'ideas') {
      const text = typeof result === 'string'
        ? result.trim()
        : (result && typeof result.text === 'string' ? result.text.trim() : '');
      if (!text) return null;
      return 'I thought of a small skill you might like, {sir}: ' + endDot(text);
    }

    if (kind === 'korean') {
      const list = Array.isArray(result)
        ? result
        : (Array.isArray(result.list) ? result.list : []);
      if (!list.length) return null;
      const word = list.length === 1 ? 'word' : 'words';
      return 'I picked ' + list.length + ' Korean ' + word + ' for us to practice, {sir}.';
    }

    if (kind === 'talks') {
      if (typeof result === 'string' && result.trim()) {
        return 'I read back our talks, {sir}: ' + endDot(result.trim());
      }
      const count = Number(result.count) || 0;
      if (count <= 0) return null;
      const thing = count === 1 ? 'thing' : 'things';
      return 'I read back our talks and noted ' + count + ' ' + thing + ', {sir}.';
    }

    return null;
  }
}

module.exports = { Study, KINDS, meant, idea };
