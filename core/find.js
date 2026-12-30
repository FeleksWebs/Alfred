'use strict';
// Finds files on this PC by name and date only. Never opens or reads any file's contents.
const fs = require('fs');
const path = require('path');
const { longDate, addDays, midnight, same } = require('./dates');
const { digits, times } = require('./words');
const { search: webSearch } = require('./open');

const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const MON_IDX = Object.fromEntries(MONTHS.flatMap((m, i) => [[m, i], [m.slice(0, 3), i]]).concat([['sept', 8]]));
const MON_FULL = MONTHS.filter(m => m !== 'may').join('|');
const MON_ALL = Object.keys(MON_IDX).sort((a, b) => b.length - a.length).join('|');
const DAY_FULL = DAYS.join('|');
const DAY_SHORT = 'mon|tue|tues|wed|weds|thu|thur|thurs|fri|sat|sun';

const KINDS = {
  pdf: ['.pdf'],
  word: ['.doc', '.docx', '.docm', '.odt', '.rtf'],
  sheet: ['.xls', '.xlsx', '.xlsm', '.ods', '.csv'],
  photo: ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.bmp', '.heic', '.heif', '.tif', '.tiff', '.avif'],
  video: ['.mp4', '.mkv', '.mov', '.avi', '.wmv', '.webm', '.m4v', '.mpeg', '.mpg'],
  music: ['.mp3', '.flac', '.wav', '.m4a', '.aac', '.ogg', '.opus', '.wma'],
  slides: ['.ppt', '.pptx', '.pptm', '.odp', '.key'],
  zip: ['.zip', '.7z', '.rar', '.tar', '.gz', '.tgz'],
};

// Only files that are safe to open directly. Zips, scripts, programs, shortcuts, web pages and macro office files are NOT here.
const SAFE_EXT = new Set([
  '.pdf', '.txt', '.md', '.rtf', '.docx', '.odt', '.xlsx', '.ods', '.csv', '.pptx', '.odp', '.epub',
  ...KINDS.photo, ...KINDS.music, ...KINDS.video,
]);

const KNOWN_EXT = new Set([
  ...SAFE_EXT, ...KINDS.word, ...KINDS.sheet, ...KINDS.slides, ...KINDS.zip,
  '.json', '.xml', '.log', '.ini', '.cfg', '.exe', '.msi', '.bat', '.cmd', '.ps1', '.vbs', '.js', '.html', '.htm', '.url', '.lnk', '.svg',
]);

const SKIP_DIRS = new Set(['node_modules', '.git', 'vendor', 'appdata']);

const KIND_RULES = [
  [/\bpdfs?\b/gi, KINDS.pdf],
  [/\b(?:(?:microsoft|ms)\s+word(?:\s+(?:docs?|documents?|files?))?|word\s+(?:docs?|documents?|files?)|docx)\b/gi, KINDS.word],
  [/\bword\b(?=\s+(?:from|about|called|named|i\s+(?:saved|downloaded|wrote|made)))/gi, KINDS.word],
  [/\b(?:excel\s+(?:spreadsheets?|sheets?|files?|workbooks?)|spreadsheets?|excel|xlsx?)\b/gi, KINDS.sheet],
  [/\bcsv(?:\s+files?)?\b/gi, ['.csv']],
  [/\b(?:photos?|photographs?|pictures?|pics?|images?|jpe?g|png|webp|heic)\b/gi, KINDS.photo],
  [/\b(?:videos?|video\s+(?:files?|clips?)|mp4|mkv|mov|avi|webm)\b/gi, KINDS.video],
  [/\b(?:music(?:\s+files?)?|audio(?:\s+files?)?|mp3|flac|wav|m4a|ogg)\b/gi, KINDS.music],
  [/\b(?:presentations?|power\s?points?|slide\s+decks?|slides|pptx?)\b/gi, KINDS.slides],
  [/\b(?:zip\s+files?|zips?|zipped(?:\s+files?)?|archives?|compressed\s+files?|rar|7z)\b/gi, KINDS.zip],
];

const PC_WORDS = /\b(?:files?|filename|documents?|docs?|folders?|director(?:y|ies)|downloads?|desktop|onedrive|one drive|on (?:my|this|the) (?:pc|computer|laptop|drive)|hard drive)\b/i;
const FILE_ACT = /\b(?:saved|save|downloaded|download|scanned|exported|created|edited|modified|printed|renamed)\b/i;
const FILE_NOUNS = /\b(?:cv|resume|r[eé]sum[eé]|invoices?|receipts?|bills?|statements?|contracts?|agreements?|letters?|reports?|forms?|tax(?:es)?|payslips?|p60|p45|quotes?|estimates?|budgets?|itinerar(?:y|ies)|tickets?|boarding pass|bookings?|polic(?:y|ies)|insurance|mortgage|lease|tenancy|certificates?|diplomas?|transcripts?|manuals?|guides?|notes?|drafts?|essays?|thesis|assignments?|homework|projects?|proposals?|plans?|workbooks?|logs?|scripts?|configs?|installers?|setup|wallpapers?|logos?|posters?|flyers?|brochures?|warrant(?:y|ies)|claims?|applications?|portfolios?|recordings?|screenshots?|scans?|backups?|attachments?)\b/i;
const WEB_NO = /\b(?:online|internet|the web|websites?|google|youtube|you tube|wikipedia|amazon|ebay|reddit|spotify|netflix|maps|bbc|news|headlines|weather|forecast)\b/i;
const OTHER_APP = /\b(?:e-?mails?|inbox|mail(?:box)?|calendar|reminders?|alarms?|timers?|to-?do|tasks?)\b/i;
const NON_FILE = /\b(?:recipes?|restaurants?|cafes?|pubs?|bars?|hotels?|flights?|trains?|buses?|shops?|stores?|supermarkets?|pharmac(?:y|ies)|hospitals?|clinics?|plumbers?|dentists?|doctors?|cinemas?|theatres?|parks?|beaches?|airports?|stations?|directions?|routes?|near me|nearby|closest|cheapest|open now|meaning of|definition of|synonyms?|rhymes?)\b/i;
const PHYSICAL = /\b(?:phone|mobile|iphone|android|keys?|wallet|purse|glasses|spectacles|sunglasses|watch|car|bike|bicycle|bag|backpack|coat|jacket|shoes?|boots?|charger|cable|headphones?|earbuds?|remote|controller|mouse|keyboard|mug|cup|bottle|umbrella|hat|ring|dog|cat|pet|wife|husband|partner|mum|mom|dad|mother|father|brother|sister|son|daughter|friend|parcel|package|delivery)\b/i;

const STOP = new Set([
  'a', 'an', 'the', 'my', 'our', 'your', 'this', 'that', 'these', 'those', 'some', 'any', 'all', 'every', 'one', 'ones',
  'it', 'its', 'i', 'me', 'we', 'you', 'something', 'anything', 'thing', 'things', 'stuff',
  'of', 'in', 'on', 'at', 'to', 'for', 'from', 'with', 'about', 'by', 'as', 'into', 'onto', 'through', 'under', 'over',
  'between', 'near', 'around', 'during', 'since', 'before', 'after', 'and', 'or', 'but', 'so', 'then', 'which', 'who',
  'where', 'when', 'what', 'how', 'if', 'there', 'here', 'up', 'out', 'down', 'off', 'back', 'just', 'also', 'only',
  'very', 'really', 'please', 'alfred', 'hey', 'ok', 'okay', 'um', 'uh', 'well', 'actually', 'like',
  'is', 'are', 'was', 'were', 'be', 'been', 'being', 'am', 'do', 'does', 'did', 'have', 'has', 'had', 'got', 'get',
  'can', 'could', 'would', 'will', 'shall', 'should', 'may', 'might', 'want', 'need', 'find', 'locate', 'search', 'look',
  'looking', 'show', 'pull', 'bring', 'check', 'see', 'open', 'called', 'named', 'titled', 'labeled', 'labelled',
  'saved', 'save', 'saving', 'downloaded', 'download', 'downloading', 'created', 'create', 'edited', 'edit', 'modified',
  'modify', 'put', 'kept', 'keep', 'stored', 'store', 'made', 'make', 'wrote', 'written', 'sent', 'received', 'exported',
  'printed', 'copied', 'moved', 'added', 'left',
  'file', 'files', 'filename', 'document', 'documents', 'doc', 'docs', 'folder', 'folders', 'directory', 'pc', 'computer',
  'laptop', 'machine', 'drive', 'disk', 'desktop', 'downloads', 'onedrive', 'copy', 'version',
  'last', 'latest', 'newest', 'recent', 'recently', 'most',
]);

const real = (y, m, d) => {
  const x = new Date(y, m, d);
  return x.getFullYear() === y && x.getMonth() === m && x.getDate() === d ? x : null;
};

function stripFluff(raw) {
  let t = String(raw || '').trim().replace(/[\u2019]/g, "'").replace(/[.!?]+$/, '').trim();
  let prev;
  do {
    prev = t;
    t = t.replace(/^(?:(?:hey|hi|oh|um+|uh+|well|so|okay|ok|now|actually|sorry|please|alfred|and|then)[,\s]+|(?:can|could|would|will) you(?: please)?\s+|i(?:'d| would) like(?: you)? to\s+|i (?:want|need)(?: you)? to\s+|help me\s+|go ahead and\s+|just\s+)/i, '').trim();
  } while (t !== prev);
  do {
    prev = t;
    t = t.replace(/,?\s+(?:please|for me|thanks|thank you|real quick|quickly|if you can|alfred)$/i, '').trim();
  } while (t !== prev);
  return t;
}

function extractKinds(s) {
  const exts = new Set();
  // Explicit filename with known extension, e.g. "invoice.pdf"
  s = s.replace(/\b([\p{L}\p{N}_-]+)\.([a-z0-9]{2,5})\b/giu, (m, stem, ext) => {
    const dot = '.' + ext.toLowerCase();
    if (!KNOWN_EXT.has(dot)) return m;
    exts.add(dot);
    return stem;
  });
  for (const [rx, list] of KIND_RULES) {
    rx.lastIndex = 0;
    if (rx.test(s)) {
      for (const e of list) exts.add(e);
      s = s.replace(rx, ' ');
    }
  }
  return { types: exts.size ? [...exts] : null, rest: s };
}

function extractDates(input, now) {
  // Keep "one drive" and "the last one" from turning into digits
  let s = ' ' + input.replace(/\bone drive\b/gi, 'onedrive').replace(/\b(the|that|this|last|latest|newest|other|another)\s+one\b/gi, '$1') + ' ';
  s = times(digits(s));

  const today = midnight(now);
  const Y = today.getFullYear(), M = today.getMonth();
  let from = null, to = null, singleDay = null;

  const take = (rx, fn) => {
    const m = s.match(rx);
    if (!m) return false;
    if (fn(m) === false) return false;
    s = s.slice(0, m.index) + ' ' + s.slice(m.index + m[0].length);
    return true;
  };
  const setRange = (a, b, prep = '', isSingle = false) => {
    const p = (prep || '').toLowerCase();
    if (p === 'since' || p === 'after') { from = a; to = null; singleDay = null; }
    else if (p === 'before') { from = null; to = a; singleDay = null; }
    else { from = a; to = b; singleDay = isSingle ? a : null; }
  };
  const pastDay = (d, m, yOpt) => {
    if (m < 0 || m > 11) return null;
    if (yOpt) {
      const y = String(yOpt).length === 2 ? 2000 + +yOpt : +yOpt;
      const x = real(y, m, d);
      return x ? [x, addDays(x, 1)] : null;
    }
    let x = real(Y, m, d);
    if (!x || x > today) {
      x = [1, 2, 3, 4].map(k => real(Y - k, m, d)).find(Boolean) || null;
    }
    return x ? [x, addDays(x, 1)] : null;
  };
  const pastMonth = (m, prep) => {
    const forcedLast = /^last$/i.test(prep || '');
    const y = m > M || (forcedLast && m === M) ? Y - 1 : Y;
    return [new Date(y, m, 1), new Date(y, m + 1, 1)];
  };
  const pastWeekday = (idx, prep) => {
    let back = (today.getDay() - idx + 7) % 7;
    if (back === 0 && /^last$/i.test(prep || '')) back = 7;
    const d = addDays(today, -back);
    return [d, addDays(d, 1)];
  };

  // Relative "N units ago"
  take(/\b(?:from\s+)?(an?|\d+)\s+(hours?|hrs?|days?|weeks?|months?|years?)\s+ago\b/i, m => {
    const n = /^an?$/i.test(m[1]) ? 1 : +m[1], u = m[2].toLowerCase();
    if (u.startsWith('h')) { const t = new Date(now.getTime() - n * 36e5); setRange(new Date(t.getTime() - 36e5), new Date(t.getTime() + 36e5)); }
    else if (u.startsWith('d')) setRange(addDays(today, -n), addDays(today, -n + 1), '', true);
    else if (u.startsWith('w')) setRange(addDays(today, -n * 7 - 3), addDays(today, -n * 7 + 4));
    else if (u.startsWith('m')) setRange(new Date(Y, M - n, 1), new Date(Y, M - n + 1, 1));
    else setRange(new Date(Y - n, 0, 1), new Date(Y - n + 1, 0, 1));
  }) ||
  // "in the last/past N units"
  take(/\b(?:(?:in|over|from|during|within)\s+)?(?:the\s+)?(?:last|past)\s+(an?|\d+)\s+(hours?|hrs?|days?|weeks?|months?|years?)\b/i, m => {
    const n = /^an?$/i.test(m[1]) ? 1 : +m[1], u = m[2].toLowerCase();
    const end = addDays(today, 1);
    if (u.startsWith('h')) setRange(new Date(now.getTime() - n * 36e5), end);
    else if (u.startsWith('d')) setRange(addDays(today, -n), end);
    else if (u.startsWith('w')) setRange(addDays(today, -n * 7), end);
    else if (u.startsWith('m')) setRange(new Date(Y, M - n, today.getDate()), end);
    else setRange(new Date(Y - n, M, today.getDate()), end);
  }) ||
  take(/\b(?:(?:from|on)\s+)?(?:the\s+)?day before yesterday\b/i, () => { setRange(addDays(today, -2), addDays(today, -1), '', true); }) ||
  take(/\b(?:(?:from|on)\s+)?yesterday\b/i, () => { setRange(addDays(today, -1), today, '', true); }) ||
  take(/\b(?:(?:from|on)\s+)?today\b/i, () => { setRange(today, addDays(today, 1), '', true); }) ||
  take(/\blast night\b/i, () => { setRange(new Date(Y, M, today.getDate() - 1, 17, 0), new Date(Y, M, today.getDate(), 6, 0)); }) ||
  take(/\b(?:(?:from|in|during)\s+)?this\s+week\b/i, () => { const mon = addDays(today, -((today.getDay() + 6) % 7)); setRange(mon, addDays(today, 1)); }) ||
  take(/\b(?:(?:from|in|during)\s+)?last\s+week\b/i, () => { const mon = addDays(today, -((today.getDay() + 6) % 7)); setRange(addDays(mon, -7), mon); }) ||
  take(/\b(?:(?:from|in|during)\s+)?this\s+month\b/i, () => { setRange(new Date(Y, M, 1), new Date(Y, M + 1, 1)); }) ||
  take(/\b(?:(?:from|in|during)\s+)?last\s+month\b/i, () => { setRange(new Date(Y, M - 1, 1), new Date(Y, M, 1)); }) ||
  take(/\b(?:(?:from|in|during)\s+)?this\s+year\b/i, () => { setRange(new Date(Y, 0, 1), new Date(Y + 1, 0, 1)); }) ||
  take(/\b(?:(?:from|in|during)\s+)?last\s+year\b/i, () => { setRange(new Date(Y - 1, 0, 1), new Date(Y, 0, 1)); }) ||
  // ISO YYYY-MM-DD and UK DD/MM(/YYYY)
  take(/\b(?:(from|on|since|after|before)\s+)?((?:19|20)\d{2})-(\d{1,2})-(\d{1,2})\b/i, m => {
    const r = pastDay(+m[4], +m[3] - 1, m[2]); if (!r) return false; setRange(r[0], r[1], m[1], true);
  }) ||
  take(/\b(?:(from|on|since|after|before)\s+)?(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?\b/i, m => {
    const r = pastDay(+m[2], +m[3] - 1, m[4]); if (!r) return false; setRange(r[0], r[1], m[1], true);
  }) ||
  // Day + Month (+ Year) or Month + Day (+ Year)
  take(new RegExp(`\\b(?:(from|on|since|after|before)\\s+)?(?:the\\s+)?(\\d{1,2})(?:st|nd|rd|th)?(?:\\s+of)?\\s+(${MON_ALL})(?:,?\\s+((?:19|20)\\d{2}))?\\b`, 'i'), m => {
    const r = pastDay(+m[2], MON_IDX[m[3].toLowerCase()], m[4]); if (!r) return false; setRange(r[0], r[1], m[1], true);
  }) ||
  take(new RegExp(`\\b(?:(from|on|since|after|before)\\s+)?(${MON_ALL})\\s+(?:the\\s+)?(\\d{1,2})(?:st|nd|rd|th)?(?!:)(?:,?\\s+((?:19|20)\\d{2}))?\\b`, 'i'), m => {
    const r = pastDay(+m[3], MON_IDX[m[2].toLowerCase()], m[4]); if (!r) return false; setRange(r[0], r[1], m[1], true);
  }) ||
  // Month + Year (allows "may 2025", "mar 2026")
  take(new RegExp(`\\b(?:(from|in|of|during|since|after|before)\\s+)?(${MON_ALL})\\s+((?:19|20)\\d{2})\\b`, 'i'), m => {
    const mo = MON_IDX[m[2].toLowerCase()], y = +m[3]; setRange(new Date(y, mo, 1), new Date(y, mo + 1, 1), m[1]);
  }) ||
  // Preposition + any month (allows "from May", "in Feb", "last March")
  take(new RegExp(`\\b(from|in|of|during|last|since|after|before)\\s+(${MON_ALL})\\b`, 'i'), m => {
    const r = pastMonth(MON_IDX[m[2].toLowerCase()], m[1]); setRange(r[0], r[1], m[1]);
  }) ||
  // Bare full month name (excluding "may")
  take(new RegExp(`\\b(${MON_FULL})\\b`, 'i'), m => {
    const r = pastMonth(MON_IDX[m[1].toLowerCase()]); setRange(r[0], r[1]);
  }) ||
  // Weekday in the past
  take(new RegExp(`\\b(?:(from|on|last|this|since|after|before)\\s+)?(${DAY_FULL})\\b`, 'i'), m => {
    const r = pastWeekday(DAYS.indexOf(m[2].toLowerCase()), m[1]); setRange(r[0], r[1], m[1], true);
  }) ||
  take(new RegExp(`\\b(from|on|last|this|since|after|before)\\s+(${DAY_SHORT})\\b`, 'i'), m => {
    const idx = DAYS.findIndex(d => d.startsWith(m[2].toLowerCase().slice(0, 3)));
    const r = pastWeekday(idx, m[1]); setRange(r[0], r[1], m[1], true);
  }) ||
  // Standalone year
  take(/\b(?:(from|in|of|during|since|after|before)\s+)?((?:19|20)\d{2})\b/i, m => {
    const y = +m[2]; setRange(new Date(y, 0, 1), new Date(y + 1, 0, 1), m[1]);
  });

  // Part of day: "this morning", "yesterday afternoon", "in the evening"
  take(/\b(?:(?:in the|this)\s+)?(morning|afternoon|evening)\b/i, m => {
    const base = singleDay || (!from && !to && /\bthis\b/i.test(m[0]) ? today : null);
    if (!base) return false;
    const [h0, h1] = { morning: [0, 12], afternoon: [12, 18], evening: [17, 24] }[m[1].toLowerCase()];
    from = new Date(base.getFullYear(), base.getMonth(), base.getDate(), h0, 0);
    to = h1 === 24 ? addDays(base, 1) : new Date(base.getFullYear(), base.getMonth(), base.getDate(), h1, 0);
  });

  // Clock time: "at 5:00 PM", "around 17.30", "at 17:30", "at 5 pm"
  const applyTime = (h, mi, ap) => {
    if (mi > 59 || h > 23 || (ap && (h < 1 || h > 12))) return false;
    if (ap) h = h % 12 + (/^p/i.test(ap) ? 12 : 0);
    let center;
    if (singleDay) {
      center = new Date(singleDay.getFullYear(), singleDay.getMonth(), singleDay.getDate(), h, mi);
    } else if (!from && !to) {
      center = new Date(Y, M, today.getDate(), h, mi);
      if (center > now) center = addDays(center, -1);
    } else {
      return true;
    }
    from = new Date(center.getTime() - 36e5);
    to = new Date(center.getTime() + 36e5);
    return true;
  };
  take(/\b(?:(?:at|around|about|by)\s+)?(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)\b/i, m => applyTime(+m[1], +(m[2] || 0), m[3])) ||
  take(/\b(?:at|around|about|by)\s+(\d{1,2})[:.](\d{2})\b/i, m => applyTime(+m[1], +m[2], '')) ||
  (singleDay && take(/\b(\d{1,2})[:.](\d{2})\b/, m => applyTime(+m[1], +m[2], '')));

  return { from, to, rest: s };
}

/**
 * Understands spoken requests to find a file on this PC.
 * Returns { words, types, from, to, newest } or null when it is not about local files.
 */
function ask(text, now = new Date()) { return strict(text, now) || loose(text, now); }
// "What's in the downloads folder?", "tell me the most recent download", "yesterday's files": the newest files, or those of a time
const PLACE = '(?:downloads?|documents?|desktop|pictures?|videos?|music|onedrive)', TIME = /\b(today|yesterday|(?:the )?day before yesterday|(?:this|last) (?:week|weekend|month|year)|(?:an?|one|two|three|four|five|six|seven|ten|\d{1,2}) (?:days?|weeks?|months?) ago|(?:last|past) (?:few|two|three|four|five|six|seven|ten|\d{1,2}) (?:days|weeks))(?:'s)?\b/i;
function loose(text, now) {
  if (!text || typeof text !== 'string') return null; const q = text.toLowerCase().replace(/[\u2019]/g, "'").replace(/[.!?]+$/, '').replace(/^(?:(?:okay|ok|and|so|alfred|please|now)[,\s]+)*(?:(?:can|could|would|will) you (?:please )?)?(?:just |please |quickly )*/, '').trim(); if (/\b(?:e-?mails?|news|calendar|reminders?|to-?do|list of (?:jobs|tasks)|website|online|programs?|apps?|open the)\b/.test(q)) return null;
  const base = { words: [], types: null, from: null, to: null, newest: true };
  if (new RegExp(`^(?:what(?:'s| is| do i have| have i got)|show(?: me)?|tell me|list|read(?: me)?)(?: what(?:'s| is))?(?: everything)? (?:in|on|inside) (?:my |the )?${PLACE}(?: folder)?(?: right now| now)?$`).test(q)) return base;
  if (!/\b(?:files?|downloads?|downloaded|documents?|photos?|pictures?|pdfs?)\b/.test(q) || !/^(?:tell|list|give|show|what|which|the |my |newest|latest|last|most recent|yesterday|today|this|files?|downloads?|find|all|recent)/.test(q)) return null;
  const t = q.match(TIME), kind = (q.match(/\b(pdf|photo|picture|video|document)s?\b/) || [])[1];
  if (t) { const n = { few: 3, one: 1, a: 1, an: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, ten: 10 }, m = t[1].match(/^(?:last|past) (\w+) (days|weeks)$/); if (m) { const k = (n[m[1]] || +m[1]) * (m[2] === 'weeks' ? 7 : 1); return { ...base, from: new Date(now.getFullYear(), now.getMonth(), now.getDate() - k + 1), to: new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1) }; } return strict(`Show me the ${kind && !new RegExp('^document').test(kind) ? kind + 's' : 'files'} from ${t[1]}`, now); }
  if (/\b(?:last|latest|newest|most recent|recent|recently)\b/.test(q) || /^(?:list|show me|tell me) (?:all )?(?:my |the )?(?:downloads|files)(?: in .*)?$/.test(q)) return kind && !/^document/.test(kind) ? { ...(strict(`Find my last ${kind}`, now) || base), newest: true } : base;
  return null;
}
function strict(text, now = new Date()) {
  if (!text || typeof text !== 'string') return null;
  const cleaned = stripFluff(text);
  if (!cleaned) return null;
  if (webSearch(cleaned) || WEB_NO.test(cleaned) || /\bfind out\b/i.test(cleaned)) return null;

  // Detect the intent wrapper
  let mode = null, body = '';
  let m;
  if ((m = cleaned.match(/^(?:search|look (?:in|through)|check)\s+(?:my |the )?(?:documents?|downloads?|desktop|pictures?|photos?|onedrive|one drive|files?|folders?|pc|computer|hard drive|drive)\s+(?:for\s+)?(.+)$/i))) {
    mode = 'folder';
    body = m[1];
  } else if ((m = cleaned.match(/^where\s+did\s+i\s+(?:save|download|store)\s+(.+)$/i))) {
    mode = 'saved';
    body = m[1];
  } else if ((m = cleaned.match(/^where(?:'s| is| are|\s+did\s+i\s+(?:put|keep|leave))\s+(.+)$/i))) {
    mode = 'where';
    body = m[1];
  } else if ((m = cleaned.match(/^(?:(?:i(?:'m| am)\s+)?(?:looking|searching) for|find|locate|look for|search for)\s+(?:me\s+)?(.+)$/i))) {
    mode = 'find';
    body = m[1];
  } else if ((m = cleaned.match(/^(?:look up|show me|show|get me|get|pull up|bring up)\s+(.+)$/i)) ||
             (m = cleaned.match(/^(?:what(?:'s| is| was)|which)\s+(?:the\s+)?(?:last|latest|newest|most recent)?\s*(.+?)(?:\s+(?:did i|i)\s+(?:just\s+)?(?:download|save|create|edit))?$/i)) ||
             (m = cleaned.match(/^(?:do i have|have i got)\s+(.+)$/i)) ||
             (!/\bon (?:my |the )?screen\b/i.test(cleaned) && /\b(?:in|on|inside)\s+(?:my |the )?(?:downloads?|documents?|desktop|pictures?|videos?|music|onedrive|one drive)\b/i.test(cleaned) && (m = cleaned.match(/^(?:do you )?see\s+(.+)$/i)))) {
    mode = 'strict';
    body = m[0];
  } else {
    return null;
  }

  const hasPc = mode === 'folder' || mode === 'saved' || PC_WORDS.test(cleaned);
  const hasAct = mode === 'saved' || FILE_ACT.test(cleaned);
  const hasDocNoun = FILE_NOUNS.test(body);
  const { types, rest: afterKinds } = extractKinds(body);
  const hasKind = !!types;
  const explicitCue = hasPc || hasAct || hasKind;

  // Reject emails/calendar/reminders, web topics, venues and physical belongings unless a file cue overrides
  if (OTHER_APP.test(cleaned) && !explicitCue) return null;
  if ((NON_FILE.test(cleaned) || PHYSICAL.test(cleaned)) && !explicitCue) return null;

  const { from, to, rest: afterDates } = extractDates(afterKinds, now);
  const newest = /\b(?:last|latest|newest|most recent|recently|just)\b/i.test(afterDates);
  const hasDate = !!(from || to);

  // Require positive evidence that this is about a file on this PC
  if (mode === 'strict' && !explicitCue) return null;
  if (mode === 'where' && !(explicitCue || hasDocNoun)) return null;
  if (mode === 'find') {
    const def = /\b(?:the|my|that|this)\b/i.test(body);
    if (!(explicitCue || hasDocNoun || (def && (hasDate || newest)))) return null;
  }

  // Remaining meaningful search words
  const tokens = afterDates
    .replace(/\bon (?:my|this|the) (?:pc|computer|laptop|drive)\b|\bfile explorer\b/gi, ' ')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .split(/\s+/)
    .filter(w => w.length >= 2 && !STOP.has(w));
  const words = [...new Set(tokens)];

  if (!words.length && !types && !hasDate && !newest) return null;
  const wantFolder = !types && /\b(?:folders?|director(?:y|ies))\b/i.test(body) && !/\b(?:in|from|inside|under) (?:the |my )?(?:downloads?|desktop|documents?|pictures?|videos?|music|onedrive) folders?\b/i.test(body);
  return { words, types, from, to, newest, ...(wantFolder ? { folders: true } : {}) };
}

/** Edit distance for small typing mistakes (words of 5+ letters). */
function far(a, b) {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}

function splitTokens(s) {
  return s
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/(\p{L}{2,})((?:19|20)\d{2})\b/gu, '$1 $2')
    .replace(/\b((?:19|20)\d{2})(\p{L}{2,})/gu, '$1 $2')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

// Match a single search word against tokens: 30 exact, 20 prefix/substring, 10..15 fuzzy (5+ letters), 0 none
function wordMatch(w, tokens, rawLower) {
  for (const tok of tokens) if (tok === w) return 30;
  if (w.length >= 3) {
    for (const tok of tokens) if (tok.startsWith(w) || (tok.length >= 3 && w.startsWith(tok) && w.length - tok.length <= 2)) return 22;
  }
  if (w.length >= 4 && rawLower.includes(w)) return 20;
  if (w.length >= 5) {
    const maxDist = w.length >= 8 ? 2 : 1;
    let best = 99;
    for (const tok of tokens) {
      if (tok.length < 4 || Math.abs(tok.length - w.length) > maxDist) continue;
      const d = far(w, tok);
      if (d <= maxDist && d < best) best = d;
    }
    if (best <= maxDist) return best === 1 ? 14 : 10;
  }
  return 0;
}

/** Extracts date/month/year clues from a filename, e.g. "2026-03", "March", "03-2026", "20260314". */
function nameDates(stem) {
  const out = [];
  let s = stem;
  const pull = (rx, fn) => {
    s = s.replace(rx, (...args) => (fn(args) ? ' ' : args[0]));
  };
  // YYYY-MM-DD
  pull(/(?:^|[^\d])((?:19|20)\d{2})[-_. ](\d{1,2})[-_. ](\d{1,2})(?!\d)/g, m => {
    const d = real(+m[1], +m[2] - 1, +m[3]);
    if (!d) return false;
    out.push({ start: d, end: addDays(d, 1) });
    return true;
  });
  // DD-MM-YYYY
  pull(/(?:^|[^\d])(\d{1,2})[-_. ](\d{1,2})[-_. ]((?:19|20)\d{2})(?!\d)/g, m => {
    const d = real(+m[3], +m[2] - 1, +m[1]);
    if (!d) return false;
    out.push({ start: d, end: addDays(d, 1) });
    return true;
  });
  // Compact YYYYMMDD
  pull(/(?:^|[^\d])((?:19|20)\d{2})(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])(?!\d)/g, m => {
    const d = real(+m[1], +m[2] - 1, +m[3]);
    if (!d) return false;
    out.push({ start: d, end: addDays(d, 1) });
    return true;
  });
  // YYYY-MM
  pull(/(?:^|[^\d])((?:19|20)\d{2})[-_. ](0?[1-9]|1[0-2])(?!\d)/g, m => {
    const y = +m[1], mo = +m[2] - 1;
    out.push({ start: new Date(y, mo, 1), end: new Date(y, mo + 1, 1) });
    return true;
  });
  // MM-YYYY
  pull(/(?:^|[^\d])(0?[1-9]|1[0-2])[-_. ]((?:19|20)\d{2})(?!\d)/g, m => {
    const y = +m[2], mo = +m[1] - 1;
    out.push({ start: new Date(y, mo, 1), end: new Date(y, mo + 1, 1) });
    return true;
  });
  // Month + Year or Year + Month
  pull(new RegExp(`\\b(${MON_ALL})[-_.\\s]*((?:19|20)\\d{2})\\b`, 'gi'), m => {
    const y = +m[2], mo = MON_IDX[m[1].toLowerCase()];
    out.push({ start: new Date(y, mo, 1), end: new Date(y, mo + 1, 1) });
    return true;
  });
  pull(new RegExp(`\\b((?:19|20)\\d{2})[-_.\\s]*(${MON_ALL})\\b`, 'gi'), m => {
    const y = +m[1], mo = MON_IDX[m[2].toLowerCase()];
    out.push({ start: new Date(y, mo, 1), end: new Date(y, mo + 1, 1) });
    return true;
  });
  // Month name without year
  for (const tok of splitTokens(s)) {
    if (Object.prototype.hasOwnProperty.call(MON_IDX, tok)) {
      out.push({ monthOnly: MON_IDX[tok] });
    } else if (/^(?:19|20)\d{2}$/.test(tok)) {
      out.push({ yearOnly: +tok });
    }
  }
  return out;
}

function matchesDateRange(stem, at, from, to) {
  const mtimeOk = (!from || at >= from) && (!to || at < to);
  let nameOk = false;
  for (const c of nameDates(stem)) {
    if (c.start) {
      if ((!from || c.end > from) && (!to || c.start < to)) { nameOk = true; break; }
    } else if (c.monthOnly !== undefined && from && to) {
      // Month name without year matches when the asked range overlaps that month
      const span = to - from;
      if (span <= 62 * 864e5) {
        for (const y of new Set([from.getFullYear(), to.getFullYear()])) {
          const ms = new Date(y, c.monthOnly, 1), me = new Date(y, c.monthOnly + 1, 1);
          if (me > from && ms < to) { nameOk = true; break; }
        }
        if (nameOk) break;
      }
    } else if (c.yearOnly !== undefined && from && to) {
      // Standalone year in filename matches year-wide queries
      const span = to - from;
      if (span >= 90 * 864e5) {
        const ys = new Date(c.yearOnly, 0, 1), ye = new Date(c.yearOnly + 1, 0, 1);
        if (ye > from && ys < to) { nameOk = true; break; }
      }
    }
  }
  return { ok: mtimeOk || nameOk, bonus: (mtimeOk ? 10 : 0) + (nameOk ? 10 : 0) };
}

function scoreWords(words, stem, folderLabel) {
  if (!words.length) return 100;
  const nToks = splitTokens(stem), nLow = stem.toLowerCase();
  const fToks = splitTokens(folderLabel), fLow = folderLabel.toLowerCase();
  let allName = true, allFolder = true, allExactName = true, allExactAny = true, sum = 0;

  for (const w of words) {
    const nq = wordMatch(w, nToks, nLow);
    const fq = wordMatch(w, fToks, fLow);
    const best = Math.max(nq, fq);
    if (!best) return 0;
    if (!nq) allName = false;
    if (!fq) allFolder = false;
    if (nq < 20) allExactName = false;
    if (best < 20) allExactAny = false;
    sum += nq >= fq ? nq : fq;
  }

  // Tier order: all words in name -> name+folder -> folder only; exact/prefix before fuzzy
  let tier;
  if (allName && allExactName) tier = 400;
  else if (allExactAny && !allFolder) tier = 300;
  else if (allExactAny) tier = 200;
  else if (allName) tier = 150;
  else tier = 100;
  return tier + Math.min(90, Math.round(sum / words.length));
}

const normPath = p => {
  const r = path.resolve(p);
  return process.platform === 'win32' ? r.toLowerCase() : r;
};

class Finder {
  constructor({ roots = [], now = () => new Date(), most = 60000, ms = 4000, skip = [] } = {}) {
    this.roots = roots.filter(Boolean).map(r => path.resolve(r));
    this.now = now;
    this.most = most;
    this.ms = ms;
    this.skipPaths = [];
    this.skipNames = new Set(SKIP_DIRS);
    for (const s of skip || []) {
      if (!s) continue;
      if (/[\\/:]/.test(s)) this.skipPaths.push(normPath(s));
      else this.skipNames.add(String(s).toLowerCase());
    }
  }

  shouldSkipDir(fullPath, name) {
    if (!name || name.startsWith('.')) return true;
    if (this.skipNames.has(name.toLowerCase())) return true;
    const np = normPath(fullPath);
    return this.skipPaths.some(sp => np === sp || np.startsWith(sp + path.sep));
  }

  async search(query) {
    if (!query || typeof query !== 'object') return { hits: [], looked: 0, cut: false };
    const words = (query.words || []).map(w => String(w).toLowerCase()).filter(Boolean);
    const types = query.types && query.types.length
      ? new Set(query.types.map(t => (t.startsWith('.') ? t : '.' + t).toLowerCase()))
      : null;
    const from = query.from ? (query.from instanceof Date ? query.from : new Date(query.from)) : null;
    const to = query.to ? (query.to instanceof Date ? query.to : new Date(query.to)) : null;
    const needDate = !!(from || to);

    const queue = [];
    const seenDirs = new Set();
    const seenFiles = new Set();
    for (const r of this.roots) {
      const nr = normPath(r);
      if (seenDirs.has(nr) || this.skipPaths.some(sp => nr === sp || nr.startsWith(sp + path.sep))) continue;
      seenDirs.add(nr);
      queue.push({ dir: r, label: path.basename(r) });
    }

    const found = [];
    const foundDirs = [];
    let looked = 0, cut = false, ops = 0;
    const start = performance.now();
    const expired = () => looked >= this.most || performance.now() - start >= this.ms;
    const yieldNow = () => new Promise(r => setImmediate(r));

    const flush = async batch => {
      if (!batch.length) return;
      const stats = await Promise.all(batch.map(c => fs.promises.lstat(c.fullPath).catch(() => null)));
      for (let i = 0; i < batch.length; i++) {
        const st = stats[i], c = batch[i];
        if (!st || st.isSymbolicLink() || (c.isDir ? !st.isDirectory() : !st.isFile())) continue;
        const at = new Date(st.mtimeMs);
        let dateBonus = 0;
        if (needDate) {
          const dm = matchesDateRange(c.stem, at, from, to);
          if (!dm.ok) continue;
          dateBonus = dm.bonus;
        }
        (c.isDir ? foundDirs : found).push({
          path: c.fullPath,
          name: c.name,
          folder: c.folder,
          at,
          size: c.isDir ? 0 : st.size,
          ...(c.isDir ? { isDir: true } : {}),
          score: c.wordScore + dateBonus,
        });
      }
      batch.length = 0;
    };

    while (queue.length) {
      if (expired()) { cut = true; break; }
      const { dir, label } = queue.shift();
      let entries;
      try {
        entries = await fs.promises.readdir(dir, { withFileTypes: true });
      } catch {
        continue;
      }

      const folderName = path.basename(dir);
      const batch = [];

      for (const entry of entries) {
        if (entry.isSymbolicLink()) continue;
        const fullPath = path.join(dir, entry.name);

        if (entry.isDirectory()) {
          if (this.shouldSkipDir(fullPath, entry.name)) continue;
          const nd = normPath(fullPath);
          if (!seenDirs.has(nd)) {
            seenDirs.add(nd);
            queue.push({ dir: fullPath, label: label + ' ' + entry.name });
            if (!types && (words.length || query.folders)) {
              const dScore = words.length ? scoreWords(words, entry.name, '') : 100;
              if (dScore >= 100) {
                batch.push({ fullPath, name: entry.name, stem: entry.name, folder: folderName, wordScore: dScore, isDir: true });
                if (batch.length >= 32) { await flush(batch); ops = 0; await yieldNow(); }
              }
            }
          }
          continue;
        }

        if (!entry.isFile()) continue;
        if (expired()) { cut = true; break; }

        const nf = normPath(fullPath);
        if (seenFiles.has(nf)) continue;
        seenFiles.add(nf);

        looked++;
        ops++;

        const ext = path.extname(entry.name).toLowerCase();
        if (types && !types.has(ext)) {
          if (ops >= 200) { ops = 0; await yieldNow(); }
          continue;
        }

        const stem = ext ? entry.name.slice(0, -ext.length) : entry.name;
        const wordScore = scoreWords(words, stem, label);
        if (!wordScore) {
          if (ops >= 200) { ops = 0; await yieldNow(); }
          continue;
        }

        batch.push({ fullPath, name: entry.name, stem, folder: folderName, wordScore });
        if (batch.length >= 32) {
          await flush(batch);
          ops = 0;
          await yieldNow();
        } else if (ops >= 200) {
          ops = 0;
          await yieldNow();
        }
      }

      await flush(batch);
      if (cut) break;
    }

    const pool = query.folders ? (foundDirs.length ? foundDirs : found) : (found.length ? found : foundDirs);
    pool.sort((a, b) => b.score - a.score || b.at - a.at);
    const hits = pool.slice(0, 5).map(({ path: p, name, folder, at, size, isDir }) => ({ path: p, name, folder, at, size, ...(isDir ? { isDir: true } : {}) }));
    return { hits, looked, cut };
  }
}

/** True only for files that are fine to open directly. */
function safe(filePath) {
  if (!filePath || typeof filePath !== 'string') return false;
  const base = path.basename(filePath);
  if (!base || /[\s.]$/.test(base)) return false;
  return SAFE_EXT.has(path.extname(base).toLowerCase());
}

/** Formats one hit for speech and chat: "invoice-march.pdf, in Downloads, 14 March". */
function line(hit, now = new Date()) {
  const name = hit.name || (hit.path ? path.basename(hit.path) : '');
  const folder = hit.folder || (hit.path ? path.basename(path.dirname(hit.path)) : '');
  const d = hit.at instanceof Date ? hit.at : hit.at ? new Date(hit.at) : null;
  let when = '';
  if (d && !Number.isNaN(+d)) {
    if (same(d, now)) when = 'today';
    else if (same(d, addDays(now, -1))) when = 'yesterday';
    else when = longDate(d, now).replace(/^\S+\s+/, '');
  }
  const label = hit.isDir && name ? `${name} (folder)` : name;
  return [label, folder ? `in ${folder}` : '', when].filter(Boolean).join(', ');
}

module.exports = { ask, Finder, safe, line };
