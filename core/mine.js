'use strict';
// Closing Alfred's own windows by voice: his day, the memories and the settings. Other programs are never touched here.
// It looks at which words are there, not at one fixed sentence. One word it does not know means: this is about something else.
const LEAD = /^(?:(?:okay|ok|so|now|and|then|well|right|alright|yes|yeah|please|alfred|hey|just|actually|also|can|could|would|will|you|i (?:want|need|would like) you to|i'd like you to|let's|let us|(?:i'?m|i am|we'?re|we are) (?:done|finished)(?: with (?:this|that|it|these|those|them|the \w+|my \w+|your \w+))?|that's (?:all|enough|it)|thank you|thanks)[\s,.]+)+/;
const VERB = /^(close|closes|closed|clothes|cloths|clothe|hide|shut|exit|quit|dismiss|put away|put|take away|take|turn off|switch off|get rid of|remove|clear|tidy up|tidy|clean up|clean|make)\b\s*/;
const SOFT = /^(?:remove|clear|tidy|clean|get rid|take|put|turn|switch|make)/; // these can also mean deleting or something else, so a word for a window must be there
const FILL = new Set("all of the your you're my own those these this that them both it everything any what which you have had got opened open up alfred alfred's alfreds please now for me down away off and or again just showed shown show are is on screen i asked right here there other last one again go sir so to from ai online".split(' '));
const BOX = /^(?:windows?|tabs?|pages?|pop-?ups?|pops|pop|ups|box|boxes|panels?)$/, MANY = /^(?:windows|tabs|pages|pop-?ups|pops|ups|boxes|panels|all|both|them|these|those|everything|any|what)$/;
const SUB = [['settings', /^settings?$/], ['memories', /^memor(?:y|ies)$/], ['day', /^(?:day|today|calendar)$/], ['chat', /^(?:chat|conversation)$/], ['team', /^(?:team|log)$/]];
/** open = the names of his windows that are open now, the newest last. null when it is about something else. */
function closeMine(raw, open) {
  let q = String(raw).toLowerCase().replace(/[\u2019]/g, "'").replace(/[!?.,]+(?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim().replace(LEAD, '');
  const v = q.match(VERB); if (!v) return null; q = q.slice(v[0].length);
  const verb = v[1], words = q.split(' ').filter(Boolean), has = r => words.some(w => r.test(w)), soft = SOFT.test(verb), tidy = /^(?:clear|tidy|clean)/.test(verb);
  const subs = [...new Set(words.map(w => SUB.find(([, r]) => r.test(w))?.[0]).filter(Boolean))], box = has(BOX);
  if (words.length > 12 || !words.every(w => FILL.has(w) || BOX.test(w) || SUB.some(([, r]) => r.test(w)))) return null;
  if (verb === 'make' && !/\bgo away$/.test(q)) return null; if (/^(?:take|put)$/.test(verb) && !/\b(?:away|down)\b/.test(q)) return null;
  const screen = tidy && (!words.length || has(/^screen$/)); if (soft && !box && !screen && !(/away/.test(q) && has(/^(?:them|these|those)$/))) return null;
  const bye = (which, say = 'Very good, {sir}.') => ({ say, act: 'shutmine', which });
  if (subs.length) { const on = subs.filter(n => n === 'chat' ? !soft : open.includes(n)); return on.length ? bye(on) : null; }
  const his = /\b(?:your|alfred'?s?|you (?:have |had |just )?(?:opened|open|got|showed|have))\b/.test(q) || /\bor your\b|\ball you\b/.test(q), many = has(MANY) || screen;
  if (!open.length) return his && box ? { say: 'None of my windows is open, {sir}.' } : null;
  if (his && box || his && many) return bye(open);
  if (has(/^tab$/) && !has(/^(?:both|all)$/)) return null; // "close this tab" is a page in the browser
  if (many) return bye(open, box && has(/^(?:tabs|pages|windows)$/) ? 'My own windows are closed, {sir}. I left your other programs alone.' : 'Very good, {sir}.');
  return words.length || verb === 'dismiss' ? has(/^(?:it|this|that|one|window|page|pop-?up|pop|box|panel)$/) || verb === 'dismiss' ? bye([open.at(-1)]) : null : null;
}
module.exports = { closeMine };
