'use strict';

// Fallback handler for everyday spoken questions and small utilities.
// Pure and deterministic: clock (now) and randomness (rnd) are passed in.

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const MONTH_MAP = {
  january: 0, jan: 0,
  february: 1, feb: 1,
  march: 2, mar: 2,
  april: 3, apr: 3,
  may: 4,
  june: 5, jun: 5,
  july: 6, jul: 6,
  august: 7, aug: 7,
  september: 8, sep: 8, sept: 8,
  october: 9, oct: 9,
  november: 10, nov: 10,
  december: 11, dec: 11,
};

const WEEKDAYS = [
  'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday',
];

const WEEKDAY_MAP = {
  sunday: 'Sunday',
  monday: 'Monday',
  tuesday: 'Tuesday',
  wednesday: 'Wednesday',
  thursday: 'Thursday',
  friday: 'Friday',
  saturday: 'Saturday',
};

const QUARTER_WORDS = ['first', 'second', 'third', 'fourth'];

// Topics belonging to other Alfred modules or external knowledge.
const BLOCKED_RE = /\b(list|lists|todo|to-do|reminder|reminders|remind|calendar|calendars|appointment|appointments|schedule|scheduled|email|emails|inbox|file|files|folder|folders|document|documents|music|song|songs|playlist|volume|louder|quieter|mute|unmute|monitor|monitors|screen|screens|display|displays|weather|forecast|rain|raining|snow|snowing|sunrise|sunset)\b/i;

const UNITS_NUM = {
  zero: 0, one: 1, two: 2, three: 3, four: 4,
  five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14,
  fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
};

const TENS_NUM = {
  twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50,
  sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};

const ORDINAL_WORDS = {
  first: 1, second: 2, third: 3, fourth: 4, fifth: 5,
  sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10,
  eleventh: 11, twelfth: 12, thirteenth: 13, fourteenth: 14, fifteenth: 15,
  sixteenth: 16, seventeenth: 17, eighteenth: 18, nineteenth: 19, twentieth: 20,
  thirtieth: 30,
};

const UNIT_GROUPS = {
  km: 'length', miles: 'length', m: 'length', feet: 'length', cm: 'length', inches: 'length',
  kg: 'mass', pounds: 'mass', grams: 'mass',
  litres: 'volume', pints: 'volume',
  celsius: 'temp', fahrenheit: 'temp',
};

// Multi-word unit aliases first so trailing extraction prefers the longest match.
const UNIT_ALIASES = [
  ['degrees fahrenheit', 'fahrenheit'],
  ['degrees farenheit', 'fahrenheit'],
  ['degree fahrenheit', 'fahrenheit'],
  ['degrees centigrade', 'celsius'],
  ['degrees celsius', 'celsius'],
  ['degrees celcius', 'celsius'],
  ['degree celsius', 'celsius'],
  ['centi metres', 'cm'],
  ['centi meters', 'cm'],
  ['centi metre', 'cm'],
  ['centi meter', 'cm'],
  ['kilo metres', 'km'],
  ['kilo meters', 'km'],
  ['kilo metre', 'km'],
  ['kilo meter', 'km'],
  ['kilo grams', 'kg'],
  ['kilo gram', 'kg'],
  ['degrees f', 'fahrenheit'],
  ['degree f', 'fahrenheit'],
  ['degrees c', 'celsius'],
  ['degree c', 'celsius'],
  ['centimetres', 'cm'],
  ['centimeters', 'cm'],
  ['centimetre', 'cm'],
  ['centimeter', 'cm'],
  ['kilogrammes', 'kg'],
  ['kilogramme', 'kg'],
  ['kilograms', 'kg'],
  ['kilogram', 'kg'],
  ['kilometres', 'km'],
  ['kilometers', 'km'],
  ['kilometre', 'km'],
  ['kilometer', 'km'],
  ['fahrenheit', 'fahrenheit'],
  ['farenheit', 'fahrenheit'],
  ['farhenheit', 'fahrenheit'],
  ['centigrade', 'celsius'],
  ['celsius', 'celsius'],
  ['celcius', 'celsius'],
  ['grammes', 'grams'],
  ['gramme', 'grams'],
  ['inches', 'inches'],
  ['pounds', 'pounds'],
  ['litres', 'litres'],
  ['liters', 'litres'],
  ['metres', 'm'],
  ['meters', 'm'],
  ['miles', 'miles'],
  ['grams', 'grams'],
  ['kilos', 'kg'],
  ['pints', 'pints'],
  ['litre', 'litres'],
  ['liter', 'litres'],
  ['metre', 'm'],
  ['meter', 'm'],
  ['pound', 'pounds'],
  ['inch', 'inches'],
  ['mile', 'miles'],
  ['gram', 'grams'],
  ['kilo', 'kg'],
  ['pint', 'pints'],
  ['feet', 'feet'],
  ['foot', 'feet'],
  ['kms', 'km'],
  ['cms', 'cm'],
  ['kgs', 'kg'],
  ['lbs', 'pounds'],
  ['pts', 'pints'],
  ['km', 'km'],
  ['cm', 'cm'],
  ['kg', 'kg'],
  ['lb', 'pounds'],
  ['ft', 'feet'],
  ['mi', 'miles'],
  ['pt', 'pints'],
  ['m', 'm'],
  ['g', 'grams'],
  ['l', 'litres'],
  ['c', 'celsius'],
  ['f', 'fahrenheit'],
];

const TIME_UNITS = {
  second: { sec: 1, singular: 'second', plural: 'seconds', article: 'a' },
  seconds: { sec: 1, singular: 'second', plural: 'seconds', article: 'a' },
  sec: { sec: 1, singular: 'second', plural: 'seconds', article: 'a' },
  secs: { sec: 1, singular: 'second', plural: 'seconds', article: 'a' },
  minute: { sec: 60, singular: 'minute', plural: 'minutes', article: 'a' },
  minutes: { sec: 60, singular: 'minute', plural: 'minutes', article: 'a' },
  min: { sec: 60, singular: 'minute', plural: 'minutes', article: 'a' },
  mins: { sec: 60, singular: 'minute', plural: 'minutes', article: 'a' },
  hour: { sec: 3600, singular: 'hour', plural: 'hours', article: 'an' },
  hours: { sec: 3600, singular: 'hour', plural: 'hours', article: 'an' },
  hr: { sec: 3600, singular: 'hour', plural: 'hours', article: 'an' },
  hrs: { sec: 3600, singular: 'hour', plural: 'hours', article: 'an' },
  day: { sec: 86400, singular: 'day', plural: 'days', article: 'a' },
  days: { sec: 86400, singular: 'day', plural: 'days', article: 'a' },
  week: { sec: 604800, singular: 'week', plural: 'weeks', article: 'a' },
  weeks: { sec: 604800, singular: 'week', plural: 'weeks', article: 'a' },
};

const FRONT_FILLER_RE = /^(?:um+|uh+m?|erm?|hm+|well|so|hey|hi|hello|okay|ok|alright|right|please|alfred|al fred|all fred|excuse me|pardon me|sorry|actually|just|quick question|can you|could you|would you|will you|do you happen to know|do you know|tell me|i want to know|i'd like to know|i would like to know|let me know)(?:[\s,;:!-]+|$)/i;

const BACK_FILLER_RE = /(?:[\s,;!-]+|^)(?:please|alfred|al fred|all fred|right now|for now|now|at the moment|currently|for me|if you can|if you could|if you have one|if you don't mind|thanks|thank you|mate|buddy)$/i;

function normalizeSpace(text) {
  return text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripFront(text) {
  let out = text.trim();
  for (let i = 0; i < 10; i++) {
    const next = out.replace(FRONT_FILLER_RE, '').trim();
    if (next === out) break;
    out = next;
  }
  return out;
}

function stripBack(text) {
  let out = text.replace(/[?!.]+$/, '').trim();
  for (let i = 0; i < 10; i++) {
    const next = out.replace(BACK_FILLER_RE, '').replace(/[,;!?.\s]+$/, '').trim();
    if (next === out) break;
    out = next;
  }
  return out;
}

// Fix common speech recognition slips without touching literal user payloads.
function fixSpeech(text) {
  return text
    .replace(/\bwhats\b/gi, "what's")
    .replace(/\btodays\b/gi, "today's")
    .replace(/\bper cent\b/gi, 'percent')
    .replace(/\bleep year\b/gi, 'leap year')
    .replace(/\bday of the weak\b/gi, 'day of the week')
    .replace(/\b(what|which)\s+weak\b/gi, '$1 week')
    .replace(/\bin a weak\b/gi, 'in a week')
    .replace(/\bout of site\b/gi, 'out of sight')
    .replace(/\broll a dye\b/gi, 'roll a die')
    .replace(/\broll to dice\b/gi, 'roll two dice')
    .replace(/\bcelcius\b/gi, 'celsius')
    .replace(/\bfarenheit\b/gi, 'fahrenheit')
    .replace(/\bfarhenheit\b/gi, 'fahrenheit')
    .replace(/\bfebuary\b/gi, 'february')
    .replace(/\bjanury\b/gi, 'january')
    .replace(/\bseptmber\b/gi, 'september')
    .replace(/\bnovemeber\b/gi, 'november')
    .replace(/\bdecemeber\b/gi, 'december')
    .replace(/\bwendsday\b/gi, 'wednesday')
    .replace(/\bwensday\b/gi, 'wednesday')
    .replace(/\bthrusday\b/gi, 'thursday')
    .replace(/\btueseday\b/gi, 'tuesday')
    .replace(/\bsaterday\b/gi, 'saturday');
}

function fmtNum(n, maxDecimals = 2) {
  if (!Number.isFinite(n)) return null;
  const factor = Math.pow(10, maxDecimals);
  const rounded = Math.round((n + Math.sign(n) * 1e-12) * factor) / factor;
  const clean = Object.is(rounded, -0) ? 0 : rounded;
  return String(clean);
}

function randInt(min, max, rnd) {
  const raw = Number(rnd());
  const clamped = Number.isFinite(raw) ? Math.min(0.999999999999, Math.max(0, raw)) : 0;
  return min + Math.floor(clamped * (max - min + 1));
}

function capitalize(word) {
  if (!word) return '';
  return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
}

function parseIntWords(tokens) {
  let total = 0;
  let current = 0;
  let hasAny = false;
  let lastKind = null;

  for (let i = 0; i < tokens.length; i++) {
    const w = tokens[i];
    if (w === 'a') {
      if (hasAny || lastKind !== null) return null;
      current = 1;
      lastKind = 'a';
    } else if (w === 'and') {
      if (lastKind !== 'hundred' && lastKind !== 'scale') return null;
      lastKind = 'and';
    } else if (Object.prototype.hasOwnProperty.call(UNITS_NUM, w)) {
      const val = UNITS_NUM[w];
      if (val === 0) {
        if (hasAny || lastKind !== null || tokens.length !== 1) return null;
        return 0;
      }
      if (val < 10) {
        if (lastKind !== null && lastKind !== 'ten' && lastKind !== 'hundred' && lastKind !== 'scale' && lastKind !== 'and') {
          return null;
        }
        current += val;
        lastKind = 'unit';
      } else {
        if (lastKind !== null && lastKind !== 'hundred' && lastKind !== 'scale' && lastKind !== 'and') {
          return null;
        }
        current += val;
        lastKind = 'teen';
      }
      hasAny = true;
    } else if (Object.prototype.hasOwnProperty.call(TENS_NUM, w)) {
      if (lastKind !== null && lastKind !== 'hundred' && lastKind !== 'scale' && lastKind !== 'and') {
        return null;
      }
      current += TENS_NUM[w];
      lastKind = 'ten';
      hasAny = true;
    } else if (w === 'hundred') {
      if (current <= 0 || current >= 100) return null;
      if (lastKind !== 'a' && lastKind !== 'unit' && lastKind !== 'teen') return null;
      current *= 100;
      lastKind = 'hundred';
      hasAny = true;
    } else if (w === 'thousand' || w === 'million') {
      const scale = w === 'thousand' ? 1000 : 1000000;
      if (current <= 0 || lastKind === 'scale' || lastKind === 'and') return null;
      total += current * scale;
      current = 0;
      lastKind = 'scale';
      hasAny = true;
    } else {
      return null;
    }
  }

  if (!hasAny || lastKind === 'and' || lastKind === 'a') return null;
  return total + current;
}

function parseNumber(raw, allowNegative = false) {
  if (typeof raw !== 'string') return null;
  let s = raw.trim().toLowerCase();
  if (!s) return null;

  let sign = 1;
  if (allowNegative) {
    if (s.startsWith('-')) {
      sign = -1;
      s = s.slice(1).trim();
    } else if (/^(?:minus|negative)\s+/.test(s)) {
      sign = -1;
      s = s.replace(/^(?:minus|negative)\s+/, '').trim();
    }
  }
  if (!s) return null;

  // Plain digits (with optional thousands commas and decimal part).
  if (/^(?:\d+(?:\.\d+)?|\d{1,3}(?:,\d{3})+(?:\.\d+)?|\.\d+)$/.test(s)) {
    const n = Number(s.replace(/,/g, ''));
    return Number.isFinite(n) ? sign * n : null;
  }

  // Spoken decimal numbers with "point".
  const parts = s.split(/\bpoint\b/);
  if (parts.length > 2) return null;

  let intPart = 0;
  const left = parts[0].trim();
  if (left) {
    if (/^\d+$/.test(left)) {
      intPart = Number(left);
    } else {
      const parsed = parseIntWords(left.split(/[\s-]+/).filter(Boolean));
      if (parsed === null) return null;
      intPart = parsed;
    }
  } else if (parts.length === 1) {
    return null;
  }

  if (parts.length === 1) return sign * intPart;

  const right = parts[1].trim();
  if (!right) return null;
  const fracTokens = right.split(/[\s-]+/).filter(Boolean);
  let digits = '';
  for (let i = 0; i < fracTokens.length; i++) {
    const t = fracTokens[i];
    if (/^\d+$/.test(t)) {
      digits += t;
    } else if (t === 'oh') {
      digits += '0';
    } else if (Object.prototype.hasOwnProperty.call(UNITS_NUM, t) && UNITS_NUM[t] < 10) {
      digits += String(UNITS_NUM[t]);
    } else {
      // Allow a single compound number like "point twenty five".
      const compound = parseIntWords(fracTokens);
      if (compound === null) return null;
      digits = String(compound);
      break;
    }
  }
  if (!digits) return null;
  const frac = Number('0.' + digits);
  return Number.isFinite(frac) ? sign * (intPart + frac) : null;
}

function parseYear(raw) {
  if (typeof raw !== 'string') return null;
  const s = raw.trim().toLowerCase();
  if (/^\d{4}$/.test(s)) return Number(s);

  const direct = parseNumber(s, false);
  if (direct !== null && Number.isInteger(direct) && direct >= 1000 && direct <= 9999) {
    return direct;
  }

  // Spoken two-part years like "nineteen ninety" or "twenty twenty eight".
  const tokens = s.split(/[\s-]+/).filter(Boolean);
  if (tokens.length >= 2 && tokens.length <= 4) {
    const century = parseIntWords([tokens[0]]);
    if (century !== null && century >= 10 && century <= 29) {
      const rest = tokens.slice(1);
      if (rest[0] === 'oh' && rest.length === 2) {
        const ones = parseIntWords([rest[1]]);
        if (ones !== null && ones >= 1 && ones <= 9) return century * 100 + ones;
      } else {
        const tail = parseIntWords(rest);
        if (tail !== null && tail >= 1 && tail <= 99) return century * 100 + tail;
      }
    }
  }
  return null;
}

function parseOrdinal(raw) {
  if (typeof raw !== 'string') return null;
  const s = raw.trim().toLowerCase();
  const numMatch = s.match(/^(\d{1,2})(?:st|nd|rd|th)?$/);
  if (numMatch) {
    const n = Number(numMatch[1]);
    return n >= 1 && n <= 31 ? n : null;
  }
  if (Object.prototype.hasOwnProperty.call(ORDINAL_WORDS, s)) {
    return ORDINAL_WORDS[s];
  }
  const parts = s.split(/[\s-]+/).filter(Boolean);
  if (parts.length === 2 && Object.prototype.hasOwnProperty.call(TENS_NUM, parts[0])) {
    const ones = ORDINAL_WORDS[parts[1]] || UNITS_NUM[parts[1]];
    if (ones >= 1 && ones <= 9) {
      const n = TENS_NUM[parts[0]] + ones;
      return n >= 1 && n <= 31 ? n : null;
    }
  }
  const plain = parseNumber(s, false);
  if (plain !== null && Number.isInteger(plain) && plain >= 1 && plain <= 31) {
    return plain;
  }
  return null;
}

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function daysInMonth(year, monthIndex) {
  return new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
}

function dayOfYear(date) {
  const start = Date.UTC(date.getFullYear(), 0, 1);
  const cur = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  return Math.floor((cur - start) / 86400000) + 1;
}

function formatBritishDate(year, monthIndex, day) {
  const weekday = new Date(Date.UTC(year, monthIndex, day)).getUTCDay();
  return WEEKDAYS[weekday] + ' ' + day + ' ' + MONTHS[monthIndex] + ' ' + year;
}

function lookupUnit(raw) {
  const s = raw.trim().toLowerCase().replace(/\s+/g, ' ');
  for (let i = 0; i < UNIT_ALIASES.length; i++) {
    if (UNIT_ALIASES[i][0] === s) return UNIT_ALIASES[i][1];
  }
  return null;
}

function extractTrailingUnit(raw) {
  const s = raw.trim().toLowerCase().replace(/\s+/g, ' ');
  for (let i = 0; i < UNIT_ALIASES.length; i++) {
    const alias = UNIT_ALIASES[i][0];
    const canon = UNIT_ALIASES[i][1];
    if (s.endsWith(' ' + alias)) {
      const numPart = s.slice(0, s.length - alias.length).trim();
      return { numPart, unit: canon };
    }
  }
  // Also support attached units like "10km" or "20c".
  const attached = s.match(/^(-?\d+(?:\.\d+)?)([a-z]+)$/);
  if (attached) {
    const canon = lookupUnit(attached[2]);
    if (canon) return { numPart: attached[1], unit: canon };
  }
  return null;
}

function handleTime(s) {
  const patterns = [
    /^time$/,
    /^(?:the\s+)?current\s+time$/,
    /^the\s+time$/,
    /^(?:what(?:'s|\s+is)\s+)?the\s+time(?:\s+(?:is\s+it|it\s+is))?$/,
    /^what\s+time\s+(?:is\s+it|it\s+is|have\s+we\s+got|have\s+you\s+got|do\s+you\s+have|do\s+we\s+have)$/,
    /^(?:do\s+you\s+have|have\s+you\s+got|got|give\s+me|check)\s+the\s+(?:current\s+)?time$/,
    /^how\s+(?:late|early)\s+(?:is\s+it|it\s+is)(?:\s+getting)?$/,
    /^what(?:'s|\s+does|\s+is)?\s+the\s+clock\s+(?:say|saying)$/,
    /^check\s+the\s+clock$/,
  ];
  for (let i = 0; i < patterns.length; i++) {
    if (patterns[i].test(s)) return { as: 'what time is it' };
  }
  return null;
}

function handleDateDayWeek(s) {
  const datePatterns = [
    /^(?:the\s+)?(?:current\s+)?date(?:\s+today)?$/,
    /^today's\s+date$/,
    /^(?:what(?:'s|\s+is)\s+)(?:the\s+date(?:\s+today)?|today's\s+date)$/,
    /^what\s+date\s+(?:is\s+it|it\s+is|is\s+today)(?:\s+today)?$/,
    /^(?:do\s+you\s+have|have\s+you\s+got|got|give\s+me)\s+(?:the\s+date|today's\s+date)$/,
    /^(?:what|which)\s+day(?:\s+of\s+the\s+week)?\s+(?:is\s+it|it\s+is|is\s+today)(?:\s+today)?$/,
    /^day\s+of\s+the\s+week$/,
    /^is\s+(?:today|it)\s+(?:sunday|monday|tuesday|wednesday|thursday|friday|saturday)\s+or\s+(?:what|which)\s+day(?:\s+of\s+the\s+week)?\s+(?:is\s+it|it\s+is)$/,
  ];
  for (let i = 0; i < datePatterns.length; i++) {
    if (datePatterns[i].test(s)) return { as: "what's the date" };
  }

  if (/^(?:(?:what|which)\s+week(?:\s+number|\s+of\s+the\s+year)?\s+(?:is\s+it|it\s+is|are\s+we\s+in|we\s+are\s+in)|week\s+number)$/.test(s)) {
    return { as: 'what week is it' };
  }

  const untilMatch = s.match(/^(?:how\s+long|how\s+many\s+days)(?:\s+(?:is\s+it|are\s+there|are\s+left))?\s+(?:until|till|til|to)\s+(sunday|monday|tuesday|wednesday|thursday|friday|saturday)$/);
  if (untilMatch) {
    return { as: 'how long until ' + WEEKDAY_MAP[untilMatch[1]] };
  }

  return null;
}

function parseDateExpr(raw, now) {
  const s = raw.trim().replace(/^on\s+/i, '').trim();
  const nowY = now.getFullYear();
  const nowM = now.getMonth();
  const nowD = now.getDate();

  let day = null;
  let month = null;
  let year = null;
  let hasYear = false;

  const iso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (iso) {
    year = Number(iso[1]);
    month = Number(iso[2]) - 1;
    day = Number(iso[3]);
    hasYear = true;
  } else {
    const monthNames = Object.keys(MONTH_MAP).join('|');
    const dmyRe = new RegExp('^(?:the\\s+)?(.+?)\\s+(?:of\\s+)?(' + monthNames + ')(?:\\s*,?\\s+(.+))?$', 'i');
    const dmy = s.match(dmyRe);
    if (dmy) {
      day = parseOrdinal(dmy[1]);
      month = MONTH_MAP[dmy[2].toLowerCase()];
      if (dmy[3]) {
        year = parseYear(dmy[3]);
        if (year === null) return null;
        hasYear = true;
      }
    } else {
      const mdyRe = new RegExp('^(' + monthNames + ')\\s+(?:the\\s+)?(.+)$', 'i');
      const mdy = s.match(mdyRe);
      if (!mdy) return null;
      month = MONTH_MAP[mdy[1].toLowerCase()];
      let tail = mdy[2].trim();
      const commaYear = tail.match(/^(.+?)\s*,\s*(.+)$/);
      const spaceYear = tail.match(/^(.+?)\s+(\d{4})$/);
      if (commaYear) {
        day = parseOrdinal(commaYear[1]);
        year = parseYear(commaYear[2]);
        if (year === null) return null;
        hasYear = true;
      } else if (spaceYear) {
        day = parseOrdinal(spaceYear[1]);
        year = Number(spaceYear[2]);
        hasYear = true;
      } else {
        day = parseOrdinal(tail);
      }
    }
  }

  if (day === null || month === null || month < 0 || month > 11) return null;

  if (!hasYear) {
    if (month === 1 && day === 29) {
      for (let y = nowY; y <= nowY + 8; y++) {
        if (!isLeapYear(y)) continue;
        if (y > nowY || nowM < 1 || (nowM === 1 && nowD <= 29)) {
          year = y;
          break;
        }
      }
      if (year === null) return null;
    } else {
      year = (month < nowM || (month === nowM && day < nowD)) ? nowY + 1 : nowY;
    }
  }

  if (day < 1 || day > daysInMonth(year, month)) return null;
  return { year, month, day };
}

function handleCalendar(s, now) {
  const year = now.getFullYear();
  const month = now.getMonth();
  const day = now.getDate();

  // Check "is today <weekday>" (standalone yes/no).
  const todayCheck = s.match(/^is\s+(?:today|it)\s+(sunday|monday|tuesday|wednesday|thursday|friday|saturday)$/);
  if (todayCheck) {
    const actual = WEEKDAYS[now.getDay()];
    const asked = WEEKDAY_MAP[todayCheck[1]];
    if (actual === asked) {
      return { say: 'Yes, {sir}, today is ' + actual + '.' };
    }
    return { say: 'No, {sir}, today is ' + actual + '.' };
  }

  // Month questions.
  if (/^(?:(?:what|which)\s+month\s+(?:is\s+it|it\s+is|is\s+this|are\s+we\s+in|we\s+are\s+in)(?:\s+(?:today|now|right\s+now))?|what(?:'s|\s+is)\s+the\s+(?:current\s+)?month|current\s+month)$/.test(s)) {
    return { say: 'It is ' + MONTHS[month] + ', {sir}.' };
  }
  if (/^(?:what(?:'s|\s+is)\s+next\s+month|what\s+month\s+is\s+next(?:\s+month)?)$/.test(s)) {
    return { say: 'Next month is ' + MONTHS[(month + 1) % 12] + ', {sir}.' };
  }
  if (/^(?:what\s+was\s+last\s+month|what\s+month\s+was\s+last(?:\s+month)?)$/.test(s)) {
    return { say: 'Last month was ' + MONTHS[(month + 11) % 12] + ', {sir}.' };
  }

  // Year questions.
  if (/^(?:(?:what|which)\s+year\s+(?:is\s+it|it\s+is|are\s+we\s+in|we\s+are\s+in)(?:\s+(?:today|now|right\s+now))?|what(?:'s|\s+is)\s+the\s+(?:current\s+)?year|current\s+year)$/.test(s)) {
    return { say: 'It is ' + year + ', {sir}.' };
  }

  // Leap year questions.
  if (/^(?:is\s+(?:it|this|this\s+year)\s+a\s+leap\s+year|are\s+we\s+in\s+a\s+leap\s+year)$/.test(s)) {
    if (isLeapYear(year)) return { say: 'Yes, {sir}, ' + year + ' is a leap year.' };
    return { say: 'No, {sir}, ' + year + ' is not a leap year.' };
  }
  const leapMatch = s.match(/^(?:is|was|will)\s+(.+?)\s+(?:be\s+)?a\s+leap\s+year$/);
  if (leapMatch) {
    const y = parseYear(leapMatch[1]);
    if (y !== null) {
      const verb = y < year ? 'was' : 'is';
      if (isLeapYear(y)) return { say: 'Yes, {sir}, ' + y + ' ' + verb + ' a leap year.' };
      return { say: 'No, {sir}, ' + y + ' ' + verb + ' not a leap year.' };
    }
  }

  // Quarter of the year.
  if (/^(?:(?:what|which)\s+quarter(?:\s+of\s+the\s+year)?(?:\s+(?:is\s+it|it\s+is|are\s+we\s+in|we\s+are\s+in))?|what(?:'s|\s+is)\s+the\s+(?:current\s+)?quarter(?:\s+of\s+the\s+year)?)$/.test(s)) {
    const q = Math.floor(month / 3);
    return { say: 'We are in the ' + QUARTER_WORDS[q] + ' quarter of the year, {sir}.' };
  }

  // Day of the year.
  if (/^(?:(?:what|which)\s+day\s+of\s+the\s+year(?:\s+(?:is\s+it|it\s+is|are\s+we\s+on|we\s+are\s+on))?|day\s+of\s+the\s+year)$/.test(s)) {
    const doy = dayOfYear(now);
    const total = isLeapYear(year) ? 366 : 365;
    return { say: 'Today is day ' + doy + ' of ' + total + ', {sir}.' };
  }

  // Days left in this year.
  if (/^(?:how\s+many\s+)?days\s+(?:are\s+)?(?:left|remaining|remain)\s+in\s+(?:this|the)\s+year$|^how\s+many\s+days\s+(?:until|till|to)\s+the\s+end\s+of\s+(?:this|the)\s+year$/.test(s)) {
    const total = isLeapYear(year) ? 366 : 365;
    const left = total - dayOfYear(now);
    if (left === 0) return { say: 'This is the last day of the year, {sir}.' };
    if (left === 1) return { say: 'There is 1 day left in this year, {sir}.' };
    return { say: 'There are ' + left + ' days left in this year, {sir}.' };
  }

  // Days left in this month.
  if (/^(?:how\s+many\s+)?days\s+(?:are\s+)?(?:left|remaining|remain)\s+in\s+(?:this|the)\s+month$|^how\s+many\s+days\s+(?:until|till|to)\s+the\s+end\s+of\s+(?:this|the)\s+month$/.test(s)) {
    const left = daysInMonth(year, month) - day;
    const mName = MONTHS[month];
    if (left === 0) return { say: 'This is the last day of ' + mName + ', {sir}.' };
    if (left === 1) return { say: 'There is 1 day left in ' + mName + ', {sir}.' };
    return { say: 'There are ' + left + ' days left in ' + mName + ', {sir}.' };
  }

  // How many days in this month / a named month / a year.
  if (/^how\s+many\s+days\s+(?:does\s+this\s+month\s+have|(?:are\s+)?(?:there\s+)?in\s+this\s+month)$/.test(s)) {
    const count = daysInMonth(year, month);
    if (month === 1) return { say: 'February has ' + count + ' days in ' + year + ', {sir}.' };
    return { say: MONTHS[month] + ' has ' + count + ' days, {sir}.' };
  }
  const monthNames = Object.keys(MONTH_MAP).join('|');
  const monthDaysRe = new RegExp('^how\\s+many\\s+days\\s+(?:does\\s+(' + monthNames + ')(?:\\s+(.+?))?\\s+have|(?:are\\s+)?(?:there\\s+)?in\\s+(' + monthNames + ')(?:\\s+(.+?))?)$', 'i');
  const mdMatch = s.match(monthDaysRe);
  if (mdMatch) {
    const mKey = (mdMatch[1] || mdMatch[3]).toLowerCase();
    const yRaw = mdMatch[2] || mdMatch[4];
    const mIdx = MONTH_MAP[mKey];
    let targetYear = year;
    let explicitYear = false;
    if (yRaw) {
      const parsedY = parseYear(yRaw);
      if (parsedY === null) return null;
      targetYear = parsedY;
      explicitYear = true;
    }
    const count = daysInMonth(targetYear, mIdx);
    if (explicitYear) {
      return { say: MONTHS[mIdx] + ' ' + targetYear + ' has ' + count + ' days, {sir}.' };
    }
    if (mIdx === 1) {
      return { say: 'February has ' + count + ' days in ' + targetYear + ', {sir}.' };
    }
    return { say: MONTHS[mIdx] + ' has ' + count + ' days, {sir}.' };
  }

  // What weekday was / is / will be <date>.
  const wdMatch = s.match(/^(?:what|which)\s+(?:week\s?day|day(?:\s+of\s+the\s+week)?)\s+(?:(?:is|was|will(?:\s+be)?|does|falls\s+on)\s+)?(.+?)(?:\s+(?:is|was|be|fall\s+on|falls\s+on))?$/);
  if (wdMatch) {
    const parsed = parseDateExpr(wdMatch[1], now);
    if (parsed) {
      const british = formatBritishDate(parsed.year, parsed.month, parsed.day);
      const targetKey = parsed.year * 10000 + parsed.month * 100 + parsed.day;
      const nowKey = year * 10000 + month * 100 + day;
      if (targetKey === nowKey) return { say: 'That is today, ' + british + ', {sir}.' };
      if (targetKey < nowKey) return { say: 'That was ' + british + ', {sir}.' };
      return { say: 'That will be ' + british + ', {sir}.' };
    }
  }

  // Age from birth year.
  const agePatterns = [
    /^how\s+old\s+(?:is|would)\s+(?:someone|a\s+person)\s+(?:who\s+was\s+)?born\s+in\s+(.+?)(?:\s+be)?(?:\s+this\s+year)?$/,
    /^how\s+old\s+(?:am\s+i|are\s+you)\s+if\s+(?:i\s+was|you\s+were)\s+born\s+in\s+(.+?)(?:\s+this\s+year)?$/,
    /^what\s+age\s+(?:is|would)\s+(?:someone|a\s+person)\s+born\s+in\s+(.+?)(?:\s+be)?(?:\s+this\s+year)?$/,
    /^if\s+(?:someone|a\s+person)\s+was\s+born\s+in\s+(.+?)(?:,)?\s+how\s+old\s+are\s+they(?:\s+this\s+year)?$/,
  ];
  for (let i = 0; i < agePatterns.length; i++) {
    const am = s.match(agePatterns[i]);
    if (am) {
      const birthYear = parseYear(am[1]);
      if (birthYear !== null && birthYear >= 1880 && birthYear <= year) {
        const age = year - birthYear;
        if (age === 0) return { say: 'Someone born in ' + birthYear + ' is less than a year old, {sir}.' };
        return { say: 'Someone born in ' + birthYear + ' turns ' + age + ' this year, {sir}.' };
      }
    }
  }

  return null;
}

function handleMath(s) {
  // Percentages (answered directly).
  const pctOff = s.match(/^(?:(?:what(?:'s|\s+is)|take)\s+)?(.+?)\s*(?:percent|%)\s+off\s+(.+)$/);
  if (pctOff) {
    const pct = parseNumber(pctOff[1], false);
    const base = parseNumber(pctOff[2], false);
    if (pct !== null && base !== null) {
      const res = fmtNum(base * (1 - pct / 100));
      return { say: fmtNum(pct, 4) + ' percent off ' + fmtNum(base, 4) + ' is ' + res + ', {sir}.' };
    }
  }
  const pctOf = s.match(/^(?:what(?:'s|\s+is)\s+)?(.+?)\s*(?:percent|%)\s+of\s+(.+)$/);
  if (pctOf) {
    const pct = parseNumber(pctOf[1], false);
    const base = parseNumber(pctOf[2], false);
    if (pct !== null && base !== null) {
      const res = fmtNum(base * (pct / 100));
      return { say: fmtNum(pct, 4) + ' percent of ' + fmtNum(base, 4) + ' is ' + res + ', {sir}.' };
    }
  }

  // Square root (answered directly).
  const sqrtMatch = s.match(/^(?:what(?:'s|\s+is)\s+)?(?:the\s+)?(?:square\s+root\s+of|sqrt(?:\s+of)?)\s+(.+)$/);
  if (sqrtMatch) {
    const n = parseNumber(sqrtMatch[1], true);
    if (n !== null) {
      if (n < 0) return { say: 'A negative number has no real square root, {sir}.' };
      return { say: 'The square root of ' + fmtNum(n, 4) + ' is ' + fmtNum(Math.sqrt(n)) + ', {sir}.' };
    }
  }

  // Squared / cubed (answered directly).
  const powMatch = s.match(/^(?:what(?:'s|\s+is)\s+)?(.+?)\s+(squared|cubed)$/);
  if (powMatch) {
    const n = parseNumber(powMatch[1], true);
    if (n !== null) {
      const exp = powMatch[2] === 'squared' ? 2 : 3;
      const val = fmtNum(Math.pow(n, exp));
      if (val !== null) return { say: fmtNum(n, 4) + ' ' + powMatch[2] + ' is ' + val + ', {sir}.' };
    }
  }

  // Average / mean (answered directly).
  const avgMatch = s.match(/^(?:what(?:'s|\s+is)\s+)?(?:the\s+)?(?:average|mean)\s+of\s+(.+)$/);
  if (avgMatch) {
    const parts = avgMatch[1]
      .split(/\s*,\s*and\s+|\s*,\s*|\s+and\s+/)
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.length >= 2) {
      const nums = [];
      let allValid = true;
      for (let i = 0; i < parts.length; i++) {
        const n = parseNumber(parts[i], true);
        if (n === null) {
          allValid = false;
          break;
        }
        nums.push(n);
      }
      if (allValid) {
        const sum = nums.reduce((a, b) => a + b, 0);
        return { say: 'The average is ' + fmtNum(sum / nums.length) + ', {sir}.' };
      }
    }
  }

  // Rounding (answered directly).
  const roundWhole = s.match(/^round\s+(.+?)\s+to\s+(?:the\s+)?(?:nearest\s+whole\s+number|an?\s+integer)$/);
  if (roundWhole) {
    const n = parseNumber(roundWhole[1], true);
    if (n !== null) {
      return { say: fmtNum(n, 6) + ' rounded to the nearest whole number is ' + fmtNum(n, 0) + ', {sir}.' };
    }
  }
  const roundDec = s.match(/^round\s+(.+?)\s+to\s+(.+?)\s+decimal(?:s|\s+places?)?$/);
  if (roundDec) {
    const n = parseNumber(roundDec[1], true);
    const d = parseNumber(roundDec[2], false);
    if (n !== null && d !== null && Number.isInteger(d) && d >= 0 && d <= 2) {
      const rounded = fmtNum(n, d);
      if (d === 0) {
        return { say: fmtNum(n, 6) + ' rounded to the nearest whole number is ' + rounded + ', {sir}.' };
      }
      const label = d === 1 ? '1 decimal place' : d + ' decimal places';
      return { say: fmtNum(n, 6) + ' rounded to ' + label + ' is ' + rounded + ', {sir}.' };
    }
  }

  // Basic arithmetic forwarded to Alfred via { as }.
  const addMatch = s.match(/^add\s+(.+?)\s+(?:and|to|plus)\s+(.+?)(?:\s+together)?$/);
  if (addMatch) {
    const a = parseNumber(addMatch[1], true);
    const b = parseNumber(addMatch[2], true);
    if (a !== null && b !== null) return { as: 'what is ' + fmtNum(a, 6) + ' plus ' + fmtNum(b, 6) };
  }
  const sumMatch = s.match(/^(?:what(?:'s|\s+is)\s+)?the\s+sum\s+of\s+(.+?)\s+and\s+(.+)$/);
  if (sumMatch) {
    const a = parseNumber(sumMatch[1], true);
    const b = parseNumber(sumMatch[2], true);
    if (a !== null && b !== null) return { as: 'what is ' + fmtNum(a, 6) + ' plus ' + fmtNum(b, 6) };
  }

  const takeMatch = s.match(/^(?:take|subtract)\s+(.+?)\s+(?:away\s+)?from\s+(.+)$/);
  if (takeMatch) {
    const a = parseNumber(takeMatch[1], true);
    const b = parseNumber(takeMatch[2], true);
    if (a !== null && b !== null) return { as: 'what is ' + fmtNum(b, 6) + ' minus ' + fmtNum(a, 6) };
  }

  const mulMatch = s.match(/^multiply\s+(.+?)\s+(?:by|and|times)\s+(.+)$/);
  if (mulMatch) {
    const a = parseNumber(mulMatch[1], true);
    const b = parseNumber(mulMatch[2], true);
    if (a !== null && b !== null) return { as: 'what is ' + fmtNum(a, 6) + ' times ' + fmtNum(b, 6) };
  }

  const divMatch = s.match(/^divide\s+(.+?)\s+by\s+(.+)$/);
  if (divMatch) {
    const a = parseNumber(divMatch[1], true);
    const b = parseNumber(divMatch[2], true);
    if (a !== null && b !== null) {
      if (b === 0) return { say: 'You cannot divide by zero, {sir}.' };
      return { as: 'what is ' + fmtNum(a, 6) + ' divided by ' + fmtNum(b, 6) };
    }
  }

  const fracMatch = s.match(/^(?:what(?:'s|\s+is)\s+)?(?:(?:a|one)\s+)?(half|third|quarter)\s+of\s+(.+)$/);
  if (fracMatch) {
    const n = parseNumber(fracMatch[2], true);
    if (n !== null) {
      const divisor = fracMatch[1] === 'half' ? 2 : fracMatch[1] === 'third' ? 3 : 4;
      return { as: 'what is ' + fmtNum(n, 6) + ' divided by ' + divisor };
    }
  }

  const halveMatch = s.match(/^halve\s+(.+)$/);
  if (halveMatch) {
    const n = parseNumber(halveMatch[1], true);
    if (n !== null) return { as: 'what is ' + fmtNum(n, 6) + ' divided by 2' };
  }

  const multWordMatch = s.match(/^(?:what(?:'s|\s+is)\s+)?(double|twice|triple|treble)\s+(.+)$/);
  if (multWordMatch) {
    const n = parseNumber(multWordMatch[2], true);
    if (n !== null) {
      const factor = (multWordMatch[1] === 'double' || multWordMatch[1] === 'twice') ? 2 : 3;
      return { as: 'what is ' + fmtNum(n, 6) + ' times ' + factor };
    }
  }

  const infixMatch = s.match(/^(?:what(?:'s|\s+is)\s+)?(.+?)\s+(plus|\+|minus|take\s+away|-|times|multiplied\s+by|x|\*|divided\s+by|\/)\s+(.+)$/);
  if (infixMatch) {
    const a = parseNumber(infixMatch[1], true);
    const b = parseNumber(infixMatch[3], true);
    if (a !== null && b !== null) {
      const opRaw = infixMatch[2];
      let op = null;
      if (opRaw === 'plus' || opRaw === '+') op = 'plus';
      else if (opRaw === 'minus' || opRaw === '-' || opRaw.startsWith('take')) op = 'minus';
      else if (opRaw === 'times' || opRaw === 'x' || opRaw === '*' || opRaw.startsWith('multiplied')) op = 'times';
      else if (opRaw === '/' || opRaw.startsWith('divided')) op = 'divided by';
      if (op === 'divided by' && b === 0) return { say: 'You cannot divide by zero, {sir}.' };
      if (op) return { as: 'what is ' + fmtNum(a, 6) + ' ' + op + ' ' + fmtNum(b, 6) };
    }
  }

  return null;
}

function handleUnits(s) {
  // Compound height: feet and inches to centimetres or metres.
  const ftInForward = s.match(/^(?:what(?:'s|\s+is)\s+|convert\s+)?(.+?)\s+(?:feet|foot|ft)\s+(?:and\s+)?(.+?)\s+(?:in|to|into)\s+(cm|cms|centimetres?|centimeters?|m|metres?|meters?)$/);
  const ftInReverse = s.match(/^how\s+many\s+(cm|cms|centimetres?|centimeters?|m|metres?|meters?)\s+(?:is|are(?:\s+in)?|in)\s+(.+?)\s+(?:feet|foot|ft)\s+(?:and\s+)?(.+)$/);
  if (ftInForward || ftInReverse) {
    const feetRaw = ftInForward ? ftInForward[1] : ftInReverse[2];
    const inchRaw = (ftInForward ? ftInForward[2] : ftInReverse[3]).replace(/\s+(?:inches|inch)$/, '').trim();
    const targetRaw = ftInForward ? ftInForward[3] : ftInReverse[1];
    const feet = parseNumber(feetRaw, false);
    const inches = parseNumber(inchRaw, false);
    if (feet !== null && inches !== null && feet >= 0 && inches >= 0 && inches < 12) {
      const totalCm = (feet * 12 + inches) * 2.54;
      const toMetres = targetRaw === 'm' || targetRaw.startsWith('met');
      const value = toMetres ? fmtNum(totalCm / 100) : fmtNum(totalCm);
      const unitWord = toMetres ? 'metres' : 'centimetres';
      const ftLabel = fmtNum(feet, 4) + (feet === 1 ? ' foot' : ' feet');
      const inLabel = inches === 0 ? '' : ' ' + fmtNum(inches, 4) + (inches === 1 ? ' inch' : ' inches');
      return { say: ftLabel + inLabel + ' is ' + value + ' ' + unitWord + ', {sir}.' };
    }
  }

  // Time unit conversions (answered directly).
  const timeHowMany = s.match(/^how\s+many\s+([a-z]+)\s+(?:are\s+)?(?:there\s+)?(?:in|make)\s+(a|an|one|.+?)\s+([a-z]+)$/);
  const timeConvert = s.match(/^(?:(?:what(?:'s|\s+is)|convert)\s+)?(a|an|one|.+?)\s+([a-z]+)\s+(?:in|to|into)\s+([a-z]+)$/);
  if (timeHowMany || timeConvert) {
    const toKey = timeHowMany ? timeHowMany[1] : timeConvert[3];
    const qtyRaw = timeHowMany ? timeHowMany[2] : timeConvert[1];
    const fromKey = timeHowMany ? timeHowMany[3] : timeConvert[2];
    const toUnit = TIME_UNITS[toKey];
    const fromUnit = TIME_UNITS[fromKey];
    if (toUnit && fromUnit && toUnit.singular !== fromUnit.singular) {
      const qty = (qtyRaw === 'a' || qtyRaw === 'an') ? 1 : parseNumber(qtyRaw, false);
      if (qty !== null && qty > 0) {
        const result = (qty * fromUnit.sec) / toUnit.sec;
        const resStr = fmtNum(result);
        const toLabel = result === 1 ? toUnit.singular : toUnit.plural;
        const fromLabel = qty === 1
          ? fromUnit.article + ' ' + fromUnit.singular
          : fmtNum(qty, 4) + ' ' + fromUnit.plural;
        const verb = result === 1 ? 'There is ' : 'There are ';
        return { say: verb + resStr + ' ' + toLabel + ' in ' + fromLabel + ', {sir}.' };
      }
    }
  }

  // Standard unit conversions forwarded to Alfred via { as }.
  const howMany = s.match(/^how\s+many\s+(.+?)\s+(?:is|are\s+in|are|in|make|equals?)\s+(.+)$/);
  if (howMany) {
    const toUnit = lookupUnit(howMany[1]);
    const fromExtracted = extractTrailingUnit(howMany[2]);
    if (toUnit && fromExtracted) {
      const fromUnit = fromExtracted.unit;
      const allowNeg = UNIT_GROUPS[fromUnit] === 'temp';
      const val = parseNumber(fromExtracted.numPart, allowNeg);
      if (val !== null && fromUnit !== toUnit && UNIT_GROUPS[fromUnit] === UNIT_GROUPS[toUnit]) {
        return { as: fmtNum(val, 6) + ' ' + fromUnit + ' in ' + toUnit };
      }
    }
  }

  const stripped = s.replace(/^(?:what(?:'s|\s+is)|convert|change|turn)\s+/, '');
  const split = stripped.split(/\s+(?:in|to|into)\s+/);
  if (split.length === 2) {
    const toUnit = lookupUnit(split[1]);
    const fromExtracted = extractTrailingUnit(split[0]);
    if (toUnit && fromExtracted) {
      const fromUnit = fromExtracted.unit;
      const allowNeg = UNIT_GROUPS[fromUnit] === 'temp';
      const val = parseNumber(fromExtracted.numPart, allowNeg);
      if (val !== null && fromUnit !== toUnit && UNIT_GROUPS[fromUnit] === UNIT_GROUPS[toUnit]) {
        return { as: fmtNum(val, 6) + ' ' + fromUnit + ' in ' + toUnit };
      }
    }
  }

  return null;
}

function handleFun(s, cleanCase, rnd) {
  // Jokes.
  const jokePatterns = [
    /^(?:a\s+|another\s+|one\s+more\s+)?(?:good\s+|quick\s+|short\s+|funny\s+)?joke$/,
    /^(?:any\s+)?(?:good\s+|quick\s+|short\s+|funny\s+)?jokes$/,
    /^(?:got|have\s+you\s+got|know)\s+(?:any\s+|a\s+)?(?:good\s+|quick\s+|short\s+|funny\s+)?jokes?$/,
    /^(?:tell|give|share|say)(?:\s+(?:me|us))?\s+(?:a|another|one\s+more)\s+(?:good\s+|quick\s+|short\s+|funny\s+)?joke$/,
    /^make\s+me\s+laugh$/,
  ];
  for (let i = 0; i < jokePatterns.length; i++) {
    if (jokePatterns[i].test(s)) return { as: 'tell me a joke' };
  }

  // Standard 6-sided single die.
  if (/^(?:roll|throw|toss)\s+(?:(?:a|the|one)\s+)?(?:(?:6|six)[\s-]+sided\s+)?(?:dice|die)$/.test(s)
    || /^(?:roll|throw|toss)\s+(?:a\s+)?(?:1\s*)?d\s*6$/.test(s)) {
    return { as: 'roll a dice' };
  }

  // Custom single die: "roll a twenty sided die", "roll a d20".
  const singleDie = s.match(/^(?:roll|throw|toss)\s+(?:a\s+|an\s+|one\s+)?(?:(.+?)[\s-]+sided\s+(?:die|dice)|d\s*(\d+))$/);
  if (singleDie) {
    const sides = singleDie[2] ? Number(singleDie[2]) : parseNumber(singleDie[1], false);
    if (sides !== null && Number.isInteger(sides) && sides >= 2 && sides <= 1000) {
      if (sides === 6) return { as: 'roll a dice' };
      const rolled = randInt(1, sides, rnd);
      return { say: 'You rolled ' + rolled + ' on a ' + sides + '-sided die, {sir}.' };
    }
  }

  // Multiple dice: "roll two dice", "roll 3d6", "roll two 20-sided dice".
  const multiNotation = s.match(/^(?:roll|throw|toss)\s+(\d+)\s*d\s*(\d+)$/);
  const multiWords = s.match(/^(?:roll|throw|toss)\s+(.+?)\s+(?:(.+?)[\s-]+sided\s+)?dice$/);
  if (multiNotation || multiWords) {
    const count = multiNotation ? Number(multiNotation[1]) : parseNumber(multiWords[1], false);
    const sides = multiNotation
      ? Number(multiNotation[2])
      : (multiWords[2] ? parseNumber(multiWords[2], false) : 6);
    if (count !== null && sides !== null && Number.isInteger(count) && Number.isInteger(sides)
      && count >= 2 && count <= 20 && sides >= 2 && sides <= 1000) {
      const rolls = [];
      let total = 0;
      for (let i = 0; i < count; i++) {
        const r = randInt(1, sides, rnd);
        rolls.push(r);
        total += r;
      }
      const listed = rolls.length === 2
        ? rolls[0] + ' and ' + rolls[1]
        : rolls.slice(0, -1).join(', ') + ' and ' + rolls[rolls.length - 1];
      return { say: 'You rolled ' + listed + ', making ' + total + ', {sir}.' };
    }
  }

  // Pick a random number between A and B.
  const pickNum = s.match(/^(?:(?:pick|choose|select|give\s+me|think\s+of)\s+)?(?:a\s+)?(?:random\s+)?number\s+(?:between|from)\s+(.+?)\s+(?:and|to)\s+(.+)$/);
  if (pickNum) {
    const a = parseNumber(pickNum[1], true);
    const b = parseNumber(pickNum[2], true);
    if (a !== null && b !== null && Number.isInteger(a) && Number.isInteger(b)) {
      const low = Math.min(a, b);
      const high = Math.max(a, b);
      return { say: 'I pick ' + randInt(low, high, rnd) + ', {sir}.' };
    }
  }

  // Pick one / choose between options (preserve original case).
  const choiceMatch = cleanCase.match(/^(?:(?:pick|choose)\s+one\s*[:\-]\s*|(?:pick|choose|decide)\s+between\s+)(.+)$/i);
  if (choiceMatch) {
    const opts = choiceMatch[1]
      .split(/\s*,\s*(?:or|and)\s+|\s+(?:or|and)\s+|\s*,\s*/i)
      .map((o) => o.replace(/^["']|["']$/g, '').replace(/[?!.]+$/, '').trim())
      .filter(Boolean);
    const valid = opts.length >= 2 && opts.length <= 10
      && opts.every((o) => /[a-z0-9]/i.test(o) && o.split(/\s+/).length <= 6);
    if (valid) {
      const picked = opts[randInt(0, opts.length - 1, rnd)];
      return { say: 'I would go with ' + picked + ', {sir}.' };
    }
  }

  // Coin flip.
  if (/^(?:(?:flip|toss)\s+a\s+coin|heads\s+or\s+tails)$/.test(s)) {
    const side = randInt(0, 1, rnd) === 0 ? 'heads' : 'tails';
    return { say: 'It landed on ' + side + ', {sir}.' };
  }

  // Yes or no / make a decision.
  if (/^(?:(?:say|give\s+me|pick)\s+)?(?:a\s+)?yes\s+or\s+no$|^make\s+a\s+decision$|^decide$/.test(s)) {
    const answer = randInt(0, 1, rnd) === 0 ? 'yes' : 'no';
    return { say: 'I say ' + answer + ', {sir}.' };
  }

  return null;
}

function handleHide(s) {
  const patterns = [
    /^(?:stay|keep)\s+(?:hidden|out\s+of\s+sight)$/,
    /^(?:step|get|go|move|duck)\s+out\s+of\s+sight$/,
    /^(?:go\s+)?hide(?:\s+yourself|\s+away)?$/,
  ];
  for (let i = 0; i < patterns.length; i++) {
    if (patterns[i].test(s)) return { as: 'stay hidden' };
  }
  return null;
}

function matchSpellWord(candidate) {
  const patterns = [
    /^how\s+(?:do\s+you|to)\s+spell\s+(.+)$/i,
    /^how\s+is\s+(.+?)\s+(?:spelled|spelt)$/i,
    /^spell(?:\s+out|\s+the\s+word)?\s+(.+)$/i,
  ];
  for (let i = 0; i < patterns.length; i++) {
    const m = candidate.match(patterns[i]);
    if (m) {
      const word = m[1].replace(/^["']|["']$/g, '').trim();
      if (/^[a-z]+$/i.test(word)) return word;
    }
  }
  return null;
}

function handleLettersAndWords(frontStripped, backStripped) {
  // Count words in explicit colon or quoted text (before back-filler stripping).
  const countColon = frontStripped.match(/^(?:count\s+the\s+words\s+in|how\s+many\s+words\s+(?:are\s+)?(?:there\s+)?in|word\s+count\s+(?:of|for|in))\s*:\s*(.+)$/i);
  const countQuoted = frontStripped.match(/^(?:count\s+the\s+words\s+in|how\s+many\s+words\s+(?:are\s+)?(?:there\s+)?in|word\s+count\s+(?:of|for|in))\s+["'](.+?)["'][?!.]*$/i);
  if (countColon || countQuoted) {
    const payload = (countColon ? countColon[1] : countQuoted[1]).trim();
    const words = payload.match(/[a-z0-9]+(?:['-][a-z0-9]+)*/gi) || [];
    if (words.length === 0) return null;
    if (words.length === 1) return { say: 'There is 1 word in that text, {sir}.' };
    return { say: 'There are ' + words.length + ' words in that text, {sir}.' };
  }

  // Spell a single word: try back-stripped first, then front-stripped (for e.g. "spell please").
  const spellWord = matchSpellWord(backStripped)
    || matchSpellWord(frontStripped.replace(/[?!.]+$/, '').trim());
  if (spellWord) {
    const spelled = spellWord.toUpperCase().split('').join('-');
    return { say: capitalize(spellWord) + ' is spelled ' + spelled + ', {sir}.' };
  }

  // Count letters in a single word.
  const letterMatch = backStripped.match(/^(?:how\s+many\s+letters\s+(?:are\s+)?(?:there\s+)?in|count\s+the\s+letters\s+in|letter\s+count\s+(?:of|for|in))\s+(?:the\s+word\s+)?(.+)$/i);
  if (letterMatch) {
    const word = letterMatch[1].replace(/^["']|["']$/g, '').trim();
    if (/^[a-z]+$/i.test(word)) {
      const len = word.length;
      const lower = word.toLowerCase();
      if (len === 1) return { say: 'There is 1 letter in ' + lower + ', {sir}.' };
      return { say: 'There are ' + len + ' letters in ' + lower + ', {sir}.' };
    }
  }

  // Reverse a single word.
  const revPatterns = [
    /^reverse\s+the\s+word\s+(.+)$/i,
    /^reverse\s+["'](.+?)["']$/i,
    /^spell\s+(?:the\s+word\s+)?(.+?)\s+(?:backwards|backward|in\s+reverse)$/i,
    /^what(?:'s|\s+is)\s+(?:the\s+word\s+)?(.+?)\s+(?:(?:spelled|spelt)\s+)?(?:backwards|backward|in\s+reverse)$/i,
  ];
  for (let i = 0; i < revPatterns.length; i++) {
    const rm = backStripped.match(revPatterns[i]);
    if (rm) {
      const word = rm[1].replace(/^["']|["']$/g, '').trim();
      if (/^[a-z]+$/i.test(word)) {
        const reversed = word.toLowerCase().split('').reverse().join('');
        return { say: capitalize(word) + ' backwards is ' + reversed + ', {sir}.' };
      }
    }
  }

  return null;
}

function ask(text, now = new Date(), rnd = Math.random) {
  if (typeof text !== 'string') return null;
  const normalized = normalizeSpace(text);
  if (!normalized) return null;

  const clock = (now instanceof Date && !Number.isNaN(now.getTime())) ? now : new Date();
  const random = typeof rnd === 'function' ? rnd : Math.random;

  const frontStripped = stripFront(normalized);
  if (!frontStripped) return null;
  const backStripped = stripBack(frontStripped);

  // Check explicit word-count payloads before the domain blocklist so any text can be counted.
  if (/^(?:count\s+the\s+words\s+in|how\s+many\s+words\s+(?:are\s+)?(?:there\s+)?in|word\s+count\s+(?:of|for|in))\s*(?::|["'])/i.test(frontStripped)) {
    return handleLettersAndWords(frontStripped, backStripped);
  }

  if (BLOCKED_RE.test(normalized)) return null;

  const wordResult = handleLettersAndWords(frontStripped, backStripped);
  if (wordResult) return wordResult;

  if (!backStripped) return null;
  const spoken = fixSpeech(backStripped).toLowerCase();

  return (
    handleTime(spoken)
    || handleDateDayWeek(spoken)
    || handleHide(spoken)
    || handleCalendar(spoken, clock)
    || handleUnits(spoken)
    || handleMath(spoken)
    || handleFun(spoken, backStripped, random)
    || null
  );
}

module.exports = { ask };
