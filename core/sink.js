'use strict';
// Choosing which speakers or headphones Alfred talks through, separate from the Windows default.
const norm = s => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();
const stem = w => w.length > 3 && w.endsWith('s') ? w.slice(0, -1) : w;
const GROUPS = [
  ['headphone', 'headphones', 'headset', 'earphone', 'earphones', 'earbud', 'earbuds', 'buds', 'airpod', 'airpods'],
  ['speaker', 'speakers', 'loudspeaker', 'loudspeakers']
];

/** Keeps real audio outputs and drops Chromium's virtual default/communications entries. */
function cleanSinks(list) {
  if (!Array.isArray(list)) return [];
  const out = [], seen = new Set();
  for (const d of list) {
    if (!d || typeof d !== 'object') continue;
    if (d.kind && d.kind !== 'audiooutput') continue;
    const id = String(d.id ?? d.deviceId ?? '').trim();
    if (!id || id === 'default' || id === 'communications' || seen.has(id)) continue;
    seen.add(id);
    out.push({ id, label: String(d.label || '').trim() });
  }
  return out;
}

/** Picks the live device matching saved { id, label }: by id first, then by label, or null when gone. */
function pickSink(saved, list) {
  if (!saved || typeof saved !== 'object') return null;
  const sid = String(saved.id || '').trim(), slabel = String(saved.label || '').trim();
  if (!sid && !slabel) return null;
  const items = cleanSinks(list);
  if (sid && sid !== 'default' && sid !== 'communications') {
    const byId = items.find(d => d.id === sid);
    if (byId) return { id: byId.id, label: byId.label || slabel };
  }
  if (slabel) {
    const want = norm(slabel);
    const byLabel = items.find(d => d.label && norm(d.label) === want);
    if (byLabel) return { id: byLabel.id, label: byLabel.label };
  }
  return null;
}

/** Matches a spoken output name such as "headphones" or "realtek speakers" against the live list. */
function matchSink(want, list) {
  const items = cleanSinks(list).filter(d => d.label);
  const clean = norm(want).replace(/^(?:the|my|your|a|an)\s+/g, '').replace(/[,.!?]+$/g, '').trim();
  if (!clean || !items.length) return null;
  const exact = items.find(d => norm(d.label) === clean);
  if (exact) return { one: exact };
  const byWords = phrase => {
    const words = phrase.split(/[^a-z0-9]+/).filter(Boolean).map(stem);
    if (!words.length) return [];
    return items.filter(d => {
      const low = norm(d.label);
      return words.every(w => low.includes(w));
    });
  };
  let hits = byWords(clean);
  if (!hits.length) {
    const stripped = clean.replace(/\s+(?:sound |audio )?(?:output|device)$/, '').trim();
    if (stripped && stripped !== clean) hits = byWords(stripped);
  }
  if (!hits.length) {
    const words = clean.split(/[^a-z0-9]+/).filter(Boolean);
    const group = GROUPS.find(g => words.some(w => g.includes(w)));
    if (group) {
      const extra = words.filter(w => !group.includes(w) && !/^(?:sound|audio|output|device)$/.test(w)).map(stem);
      hits = items.filter(d => {
        const low = norm(d.label);
        return group.some(g => low.includes(g)) && extra.every(w => low.includes(w));
      });
    }
  }
  if (hits.length === 1) return { one: hits[0] };
  if (hits.length > 1) return { many: hits };
  return null;
}

const BLOCK = /\b(?:play|playing|music|songs?|tracks?|spotify|youtube|video|videos|movie|movies|film|films|game|games|volume|louder|quieter|softer|mute|unmute|buy|bought|broken|price|cost|review|reviews|open|close|settings|screen|display|monitor(?!(?:s)?\s+(?:speakers?|audio|sound|output)))\b/;
const DEF_ANY = /^(?:normal|default|system|windows(?:\s+default)?|usual|standard)(?:\s+(?:windows\s+)?(?:sound\s+|audio\s+)?(?:output|device|speakers?))?$/;
const DEF_FULL = /^(?:(?:normal|default|system|windows(?:\s+default)?|usual|standard)\s+(?:windows\s+)?(?:sound\s+|audio\s+)?(?:output|device|speakers?)|windows\s+default)$/;
const OUT_TALK = /\b(?:speakers?|headphones?|headsets?|earphones?|earbuds?|buds|airpods?|soundbars?|outputs?|audio|sound|devices?|bluetooth|usb|hdmi|spdif|dac|line[\s-]?out)\b/;
const OUT_USE = /\b(?:speakers?|headphones?|headsets?|earphones?|earbuds?|buds|airpods?|soundbars?|(?:sound|audio)\s+(?:output|device)|bluetooth\s+(?:speakers?|headphones?|headset|audio|output)|usb\s+(?:speakers?|headphones?|headset|audio|output)|hdmi\s+(?:audio|output)|line[\s-]?out|spdif|dac)\b/;

/** Understands spoken requests about Alfred's own voice output; returns null for everything else. */
function sinkAsk(raw) {
  if (typeof raw !== 'string') return null;
  let q = raw.toLowerCase().replace(/[\u2019]/g, "'").replace(/[,.!?]+/g, ' ').replace(/\s+/g, ' ').trim();
  let was;
  do { was = q; q = q.replace(/^(?:okay|ok|so|well|now|please|alfred|hey|and|can you|could you|would you|will you|i want you to|i need you to|i would like you to|i'd like you to) /, ''); } while (q !== was);
  do { was = q; q = q.replace(/ (?:please|now|right now|instead|for me|alfred)$/, ''); } while (q !== was);
  q = q.trim();
  if (!q || q.split(' ').length > 14 || BLOCK.test(q)) return null;
  if (/^(?:(?:list|show(?: me)?) (?:all )?(?:the |my |your )?(?:available )?(?:sound|audio) (?:outputs?|devices?)|(?:what|which) (?:are (?:all )?(?:the |my |your )?(?:available )?(?:sound|audio) (?:outputs?|devices?)|(?:sound|audio) (?:outputs?|devices?) (?:are there|do (?:i|you) have|can you use|do you see))|what (?:speakers?|headphones?) (?:are there|do you see|can you use))$/.test(q)) return { op: 'list' };
  if (/^(?:which|what) (?:(?:sound|audio) (?:output|device)|output|speakers?|headphones?|headset) (?:do you (?:use|talk through|speak through)|are you (?:using|talking through|speaking through|on))$|^(?:where|what) (?:is your voice (?:coming from|playing on|using)|are you (?:talking|speaking) (?:through|on|from))$/.test(q)) return { op: 'which' };
  if (/^(?:reset|clear) (?:your |the |my )?(?:voice |sound |audio )?(?:output|device)$/.test(q)) return { op: 'default' };
  let m = /^(?:set|change|switch|put|send|route|move) (?:your |alfred'?s )?(?:voice|speech|(?:sound|audio) (?:output|device)) (?:back )?(?:to|on|onto|through|via) (.+)$/.exec(q);
  if (m) {
    const target = m[1].replace(/^(?:the|my|your|a|an) /, '').trim();
    if (!target || target.split(' ').length > 6) return null;
    return DEF_ANY.test(target) ? { op: 'default' } : { op: 'set', want: target };
  }
  m = /^(?:(talk|speak|answer)(?: to me)? (?:through|via|over|out of|on)|(use|switch(?: back)? to|go back to|change to)) (.+)$/.exec(q);
  if (m) {
    const target = m[3].replace(/^(?:the|my|your|a|an) /, '').trim();
    if (!target || target.split(' ').length > 6) return null;
    if (DEF_FULL.test(target)) return { op: 'default' };
    if (m[1] ? OUT_TALK.test(target) : OUT_USE.test(target)) return { op: 'set', want: target };
  }
  return null;
}

module.exports = { cleanSinks, pickSink, matchSink, sinkAsk };
