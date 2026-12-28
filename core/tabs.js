'use strict';
// Pure understanding, matching and spoken naming for single browser tabs.
const { SITES } = require('./open');

// Sites from SITES that are also commonly installed as desktop apps:
// bare "close Spotify" stays a desktop-app close; only "close the Spotify tab/page" targets a browser tab.
const APP_TOO = new Set(['spotify', 'discord', 'whatsapp', 'outlook', 'onedrive']);

// Things that are never a single browser tab when said without a specific page topic.
const BLOCK_BARE = new Set([
  'browser', 'web browser', 'internet', 'window', 'windows', 'chat', 'door', 'pc', 'computer', 'laptop',
  'firefox', 'mozilla firefox', 'chrome', 'google chrome', 'edge', 'microsoft edge', 'brave', 'opera',
  'alfred', 'music', 'song', 'video', 'settings', 'memories', 'file explorer', 'explorer', 'thunderbird',
  'notepad', 'calculator', 'word', 'excel', 'powerpoint', 'steam', 'vs code', 'vscode', 'visual studio code',
  'obs', 'obs studio', 'vlc', 'blender', 'it', 'that', 'this', 'everything', 'all',
]);

// Common speech-to-text splits and synonyms for site names.
const ALIASES = {
  'you tube': 'youtube',
  'u tube': 'youtube',
  'g mail': 'gmail',
  'google mail': 'gmail',
  'git hub': 'github',
  'face book': 'facebook',
  'net flix': 'netflix',
  'red it': 'reddit',
  'tik tok': 'tiktok',
  'linked in': 'linkedin',
  'whats app': 'whatsapp',
  "what's app": 'whatsapp',
  'i player': 'iplayer',
  'bbc i player': 'bbc iplayer',
  'stack over flow': 'stack overflow',
  'chat gpt': 'chatgpt',
  'chat g p t': 'chatgpt',
  'disney+': 'disney plus',
  'prime': 'prime video',
  'wiki': 'wikipedia',
  'insta': 'instagram',
};

const SITE_SYNONYMS = {
  twitter: ['twitter', 'x'],
  x: ['x', 'twitter'],
  gmail: ['gmail', 'google mail'],
  iplayer: ['iplayer', 'bbc iplayer'],
  'bbc iplayer': ['bbc iplayer', 'iplayer'],
  'disney plus': ['disney plus', 'disney'],
  'prime video': ['prime video', 'amazon prime video'],
  maps: ['maps', 'google maps'],
  'google maps': ['google maps', 'maps'],
  laravel: ['laravel', 'laravel docs'],
  'laravel docs': ['laravel docs', 'laravel'],
};

const WEB_SITES = Object.keys(SITES).filter(k => !APP_TOO.has(k) && k.length >= 2);
const ALL_KNOWN_SITES = new Set([
  ...Object.keys(SITES),
  'google search', 'google docs', 'google sheets', 'google slides', 'google mail',
  'amazon prime video', 'bbc', 'guardian', 'the guardian', 'medium', 'notion', 'figma', 'slack',
]);

const CURRENT_WORDS = new Set(['', 'this', 'that', 'current', 'active', 'open', 'front', 'the']);
const STOP_WORDS = new Set([
  'a', 'an', 'the', 'my', 'this', 'that', 'these', 'those', 'of', 'on', 'in', 'at', 'to', 'for', 'from', 'with',
  'about', 'by', 'as', 'and', 'or', 'is', 'are', 'was', 'were', 'it', 'tab', 'page', 'webpage', 'site', 'website',
]);

const DOMAIN_RX = /^(?:https?:\/\/)?(?:www\.)?([a-z0-9-]+(?:\.[a-z0-9-]+)*)\.(?:com|co\.uk|org|net|io|dev|uk|gov\.uk|tv|ai|app|me|info|eu|pl)(?:\/\S*)?$/i;
const BROWSER_SUFFIX_RX = /\s+(?:-|—|–)\s+(?:Mozilla Firefox|Firefox|Google Chrome|Chrome|Microsoft\u200B?\s*Edge|Edge|Brave|Opera)(?:\s*\([^)]*\))?$/i;
const STATUS_SUFFIX_RX = /\s+-\s+(?:Audio playing|Audio muted|High memory usage|Memory Saver|Camera recording|Microphone recording|Playing|Muted)$/i;
const LEAD_NOISE_RX = /^(?:(?:\(\d+\+?\)|\[\d+\+?\])\s*|[▶►▸●•🔊🔇🔴🟢⚪]\s*)+/;
const EMAIL_RX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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

function norm(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/[\u2019\u2018]/g, "'")
    .replace(/\+/g, ' plus ')
    .replace(/[^\p{L}\p{N} ]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function aliasOf(s) {
  const n = norm(s);
  if (!n) return '';
  if (ALIASES[n]) return ALIASES[n];
  const collapsed = n.replace(/ /g, '');
  for (const k of Object.keys(SITES)) {
    if (k.length >= 4 && k.replace(/ /g, '') === collapsed) return k;
  }
  return n;
}

function stripFluff(raw) {
  let t = String(raw || '').trim().replace(/[\u2019\u2018]/g, "'").replace(/[.!?]+$/, '').trim();
  let prev;
  do {
    prev = t;
    t = t.replace(/^(?:(?:hey|hi|oh|um+|uh+|well|so|okay|ok|now|actually|sorry|please|alfred|and|then)[,\s]+|(?:can|could|would|will) you(?: please)?\s+|i(?:'d| would) like(?: you)? to\s+|i (?:want|need)(?: you)? to\s+|go ahead and\s+|just\s+)/i, '').trim();
  } while (t !== prev);
  do {
    prev = t;
    t = t.replace(/,?\s+(?:please|for me|thanks|thank you|real quick|quickly|right now|now|if you can|alfred|in (?:the |my )?(?:browser|firefox|chrome|edge|brave|opera))$/i, '').trim();
  } while (t !== prev);
  return t;
}

function cleanTarget(s) {
  const raw = String(s || '').trim().replace(/[.!?,]+$/, '').trim();
  if (!raw) return '';
  const dom = raw.match(DOMAIN_RX);
  if (dom) {
    const host = dom[1].split('.').pop().toLowerCase();
    return aliasOf(host);
  }
  const stripped = raw
    .replace(/^(?:the|that|this|my|a|an)\s+/i, '')
    .replace(/\s+(?:web\s*)?(?:tab|page|webpage|site|website)$/i, '')
    .trim();
  return aliasOf(stripped);
}

/**
 * Understands spoken requests to close a single browser tab/page.
 * Returns { name }, { name: null, current: true }, or null.
 */
function pageAsk(q) {
  if (typeof q !== 'string') return null;
  const cleaned = stripFluff(q);
  if (!cleaned) return null;

  // Accept close / shut / exit, but never "shut down" or bulk "close all/every/other".
  const vm = cleaned.match(/^(close|shut|exit)\s+(.+)$/i);
  if (!vm) return null;
  const verb = vm[1].toLowerCase();
  const rest = vm[2].trim();
  if (!rest) return null;
  if (verb === 'shut' && /^down\b/i.test(rest)) return null;
  if (/^(?:all|every|both|other)\b/i.test(rest)) return null;
  if (/\b(?:tabs|pages|webpages|windows)\b/i.test(rest)) return null;

  // Pattern A: "(the/that) [site] tab/page about/for/with/on/called <topic>"
  let m = rest.match(/^(?:(?:the|that|this|my|a|an)\s+)?(?:([a-z0-9 .+'-]{1,30}?)\s+)?(?:web\s*)?(?:tab|page|webpage|site|website)\s+(?:about|for|with|on|called|named|titled|showing|from|of)\s+(.+)$/i);
  if (m) {
    const pre = m[1] ? cleanTarget(m[1]) : '';
    const topic = cleanTarget(m[2]);
    if (!topic) return null;
    const preKeep = pre && !CURRENT_WORDS.has(pre) && !BLOCK_BARE.has(pre) ? pre : '';
    return { name: preKeep && preKeep !== topic ? `${topic} ${preKeep}` : topic };
  }

  // Pattern B: "(the/that/this) <name> tab/page" or "close this tab" / "close the tab"
  m = rest.match(/^(?:(?:the|that|this|my|a|an)\s+)?(?:(.+?)\s+)?(?:web\s*)?(?:tab|page|webpage|site|website)$/i);
  if (m) {
    const rawPre = (m[1] || '').toLowerCase().trim();
    const firstWord = rest.toLowerCase().split(/\s+/)[0];
    if (CURRENT_WORDS.has(rawPre)) {
      // "close the tab", "close this tab", "close that page", "close the current tab"
      if (rawPre || /^(?:the|this|that|current|active|tab|page)$/.test(firstWord)) {
        return { name: null, current: true };
      }
    }
    const cur = rawPre.match(/^(?:current|active|front)\s+(.+)$/);
    const name = cleanTarget(cur ? cur[1] : rawPre);
    if (!name) return { name: null, current: true };
    if (CURRENT_WORDS.has(name)) return { name: null, current: true };
    if (/^(?:window|door|pc|computer|browser)$/.test(name)) return null;
    return cur ? { name, current: true } : { name };
  }

  // Pattern C: bare target without "tab"/"page" (e.g. "close YouTube", "close Gmail").
  const bareRaw = rest.replace(/^(?:the|that|this|my|a|an)\s+/i, '').trim();
  const bareNorm = norm(bareRaw);
  if (!bareNorm || BLOCK_BARE.has(bareNorm) || APP_TOO.has(bareNorm)) return null;

  // Explicit web domain, e.g. "close github.com"
  const dom = bareRaw.match(DOMAIN_RX);
  if (dom) {
    const host = aliasOf(dom[1].split('.').pop());
    return host && !BLOCK_BARE.has(host) ? { name: host } : null;
  }

  const aliased = aliasOf(bareRaw);
  if (!aliased || BLOCK_BARE.has(aliased) || APP_TOO.has(aliased)) return null;
  if (WEB_SITES.includes(aliased)) return { name: aliased };

  // Tolerate small speech mistakes on known web-only sites (5+ letters).
  if (aliased.length >= 5) {
    let best = null;
    let bestDist = 99;
    const maxD = aliased.length >= 8 ? 2 : 1;
    for (const site of WEB_SITES) {
      if (site.length < 5 || Math.abs(site.length - aliased.length) > maxD) continue;
      const d = far(aliased, site);
      if (d <= maxD && d < bestDist) {
        bestDist = d;
        best = site;
      }
    }
    if (best) return { name: best };
  }

  return null;
}

function stripBrowserNoise(title) {
  let s = String(title || '').replace(/[\u200B-\u200D\uFEFF]/g, '').replace(/\s+/g, ' ').trim();
  let prev;
  do {
    prev = s;
    s = s.replace(STATUS_SUFFIX_RX, '').replace(BROWSER_SUFFIX_RX, '').trim();
  } while (s !== prev);
  s = s.replace(LEAD_NOISE_RX, '').trim();
  return s;
}

function splitSegments(clean) {
  return clean
    .split(/\s+(?:-|—|–|\||·|•|::|:|\/)\s+/)
    .map(p => p.trim())
    .filter(Boolean);
}

function siteKey(seg) {
  const s = String(seg || '').trim();
  const dom = s.match(DOMAIN_RX);
  if (dom) return aliasOf(dom[1].split('.').pop());
  return aliasOf(s);
}

function tokensOf(s) {
  return norm(s).split(' ').filter(Boolean);
}

function fuzzyEqual(a, b) {
  if (!a || !b) return false;
  if (a === b) return true;
  const minL = Math.min(a.length, b.length);
  const maxL = Math.max(a.length, b.length);
  if (minL < 4 || maxL < 5) return false;
  const maxD = minL >= 8 ? 2 : 1;
  if (Math.abs(a.length - b.length) > maxD) return false;
  return far(a, b) <= maxD;
}

function wordScore(qw, tokens, rawNorm) {
  for (const t of tokens) if (t === qw) return 3;
  if (qw.length >= 3) {
    for (const t of tokens) {
      if (t.startsWith(qw) || (t.length >= 4 && qw.startsWith(t) && qw.length - t.length <= 2)) return 2;
    }
  }
  if (qw.length >= 4 && rawNorm.includes(qw)) return 2;
  if (qw.length >= 4) {
    for (const t of tokens) {
      if (fuzzyEqual(qw, t)) return 1;
    }
  }
  return 0;
}

function scoreTab(query, tab) {
  const clean = stripBrowserNoise(tab?.title || '');
  if (!clean) return 0;

  const segs = splitSegments(clean);
  const lastSeg = segs[segs.length - 1] || clean;
  const firstSeg = segs[0] || clean;
  const lastKey = siteKey(lastSeg);
  const firstKey = siteKey(firstSeg);
  const fullNorm = norm(clean);
  const fullNoSpace = fullNorm.replace(/ /g, '');
  const fullTokens = tokensOf(clean);
  const lastTokens = tokensOf(lastSeg);

  const qAlias = aliasOf(query);
  const qNorm = norm(qAlias);
  if (!qNorm) return 0;
  const qNoSpace = qNorm.replace(/ /g, '');
  const qVariants = SITE_SYNONYMS[qAlias] || [qNorm];
  const qWordsAll = tokensOf(qAlias);
  const qWords = qWordsAll.filter(w => !STOP_WORDS.has(w));
  const words = qWords.length ? qWords : qWordsAll;

  // Tier 6: Exact site name at the end (or whole title is the site name).
  for (const v of qVariants) {
    const vn = norm(v);
    const vns = vn.replace(/ /g, '');
    if (lastKey === vn || (vns.length >= 4 && lastKey.replace(/ /g, '') === vns) || fullNorm === vn) {
      return 600;
    }
  }

  // Tier 5.5: Multi-word query where one part matches the site at the end and every query word matches the title.
  if (words.length >= 2) {
    const siteHit = words.some(w => lastKey === w || lastTokens.includes(w) || fuzzyEqual(w, lastKey));
    if (siteHit && words.every(w => wordScore(w, fullTokens, fullNorm) >= 2)) {
      return 550;
    }
  }

  // Tier 5: Exact site name at the start (e.g. "Reddit - Dive into anything"),
  // only when the trailing segment is not another known site (e.g. "Reddit - Wikipedia").
  if (segs.length > 1 && !ALL_KNOWN_SITES.has(lastKey)) {
    for (const v of qVariants) {
      const vn = norm(v);
      const vns = vn.replace(/ /g, '');
      if (firstKey === vn || (vns.length >= 4 && firstKey.replace(/ /g, '') === vns)) {
        return 500;
      }
    }
  }

  // Tier 4: Site segment at the end contains all query words (e.g. "bbc" in "BBC News", "youtube" in "YouTube Music").
  if (words.every(w => lastTokens.includes(w) || (w.length >= 3 && lastTokens.some(t => t.startsWith(w))))) {
    return 400;
  }

  // Tier 3.5: Small speech mistake against the site name at the end (e.g. "youtub" -> "YouTube").
  if (fuzzyEqual(qNorm, lastKey) || (qNoSpace.length >= 5 && fuzzyEqual(qNoSpace, lastKey.replace(/ /g, '')))) {
    return 350;
  }

  // Tier 3 / 2 / 1: Match against full page title words.
  if (qNoSpace.length >= 5 && fullNoSpace.includes(qNoSpace)) {
    return 300;
  }

  let worst = 3;
  for (const w of words) {
    const s = wordScore(w, fullTokens, fullNorm);
    if (!s) return 0;
    if (s < worst) worst = s;
  }
  if (worst === 3) return 300;
  if (worst === 2) return 200;
  return 100;
}

/**
 * Matches a spoken tab/site name against open browser tabs.
 * Returns { one }, { many }, or null.
 */
function match(name, tabs) {
  if (!name || typeof name !== 'string' || !Array.isArray(tabs) || !tabs.length) return null;
  const cleaned = cleanTarget(name) || norm(name);
  if (!cleaned) return null;

  let best = 0;
  let hits = [];
  for (const tab of tabs) {
    if (!tab || !tab.title) continue;
    const s = scoreTab(cleaned, tab);
    if (!s) continue;
    if (s > best) {
      best = s;
      hits = [tab];
    } else if (s === best) {
      hits.push(tab);
    }
  }

  if (!hits.length) return null;
  if (hits.length === 1) return { one: hits[0] };
  // Keep original order, putting the active tab first if one of the matches is active.
  hits.sort((a, b) => (b.active ? 1 : 0) - (a.active ? 1 : 0));
  return { many: hits };
}

function cutWords(text, limit) {
  if (text.length <= limit) return text;
  if (limit <= 1) return text.slice(0, Math.max(0, limit));
  const slice = text.slice(0, limit - 1);
  const sp = slice.lastIndexOf(' ');
  const head = (sp >= Math.floor(limit * 0.45) ? slice.slice(0, sp) : slice).replace(/[\s,.;:–—-]+$/, '');
  return (head || slice.trim()) + '\u2026';
}

/**
 * Produces a short, clean tab name (<= 60 characters) suitable for saying aloud.
 */
function speak(title) {
  if (typeof title !== 'string') return '';
  const clean = stripBrowserNoise(title);
  if (!clean) return '';

  const rawSegs = splitSegments(clean);
  const segs = [];
  for (let i = 0; i < rawSegs.length; i++) {
    let part = rawSegs[i].replace(/\s*\(\d+\+?\)\s*$/g, '').trim();
    if (!part) continue;
    // Drop email addresses (e.g. "Inbox (3) - user@example.com - Gmail" -> "Inbox - Gmail").
    if (rawSegs.length > 1 && EMAIL_RX.test(part)) continue;
    segs.push(part);
  }

  const joined = (segs.length ? segs.join(' - ') : clean).replace(/\s+/g, ' ').trim();
  if (joined.length <= 60) return joined;

  // If the trailing site name is short, keep it and shorten only the page title part.
  if (segs.length >= 2) {
    const tail = segs[segs.length - 1];
    const suffix = ' - ' + tail;
    if (suffix.length <= 22) {
      const head = segs.slice(0, -1).join(' - ');
      const shortHead = cutWords(head, 60 - suffix.length);
      const out = shortHead + suffix;
      if (out.length <= 60) return out;
    }
  }

  return cutWords(joined, 60);
}

const CHOICE_CARD = { one: 0, two: 1, three: 2, four: 3, five: 4 };
const CHOICE_ORD = { first: 0, second: 1, third: 2, fourth: 3, fifth: 4 };

/**
 * Picks one tab from a numbered choice list (click text, digit, spoken number/ordinal, "last", or title).
 */
function choose(answer, tabs, names = []) {
  if (!Array.isArray(tabs) || !tabs.length) return null;
  const y = String(answer || '').toLowerCase().replace(/[.!?]+$/, '').replace(/,?\s+please$/, '').trim();
  if (!y) return null;
  const exact = names.findIndex(n => n.toLowerCase() === y);
  if (exact >= 0) return tabs[exact] || null;
  if (/^(?:(?:close|shut|pick|choose|the)\s+)*last(?:\s+(?:one|tab|page))?$/.test(y)) return tabs.at(-1);
  const om = y.match(/^(?:(?:close|shut|pick|choose|the)\s+)*(first|second|third|fourth|fifth)(?:\s+(?:one|tab|page))?$/);
  if (om) return tabs[CHOICE_ORD[om[1]]] || null;
  const dm = y.match(/^(?:(?:close|shut|pick|choose|the)\s+)*(?:(?:number|no\.?|option|tab|page)\s+)?([1-5])(?:st|nd|rd|th)?(?:\s+(?:one|tab|page))?$/);
  if (dm) return tabs[dm[1] - 1] || null;
  const cm = y.match(/^(?:(?:close|shut|pick|choose|the)\s+)*(?:(?:number|no\.?|option|tab|page)\s+)?(one|two|three|four|five)$/);
  if (cm) return tabs[CHOICE_CARD[cm[1]]] || null;
  return match(y, tabs)?.one || null;
}

module.exports = { pageAsk, match, speak, choose };
