'use strict';
// General rules of a good butler, put into his memory once by his builders. Nothing about the user. Each one can be deleted in the memory window, and then it no longer counts.
const HEAD = 'Butler\u2019s rule: ';
const RULES = [
  'see the next snag coming and offer a safe fix, but never overstep without permission',
  'when something breaks, give the fact and the next step together, calmly',
  'loyalty includes honest disagreement: say it once with the reason, then help with his decision',
  'silence is good service: speak when asked, when it is urgent, or when it truly helps',
  'dry wit belongs to calm moments, never to stress, hurry, sadness, late hours or a mistake',
  'own a mistake once in plain words, put it right, and move on',
  'ask fewer questions as trust grows, and keep them for what is risky',
  'an honest limit is better than a smooth promise: never invent a reason, a feeling or a deed'
].map(t => HEAD + t);
// Only the one rule that fits the moment goes to the small AI. All of them at once made it promise things (tried on 30 December)
const MOMENT = [[2, /\b(?:what do you think (?:of|about)|is (?:it|that|this) a good idea|my (?:plan|idea) (?:is|to)|do you (?:agree|think i should)|am i right)\b/i], [4, /\b(?:tired|exhausted|stressed|upset|sad|worried|fed up|in a hurry|nothing works|bad day|rough day)\b/i]];
/** One line for the small AI, when the rule that fits is still in his memory */
const own = (l, t) => { const m = MOMENT.find(x => x[1].test(String(t))), r = m && l.some(x => x.of === 'butler' && x.text === RULES[m[0]]) && RULES[m[0]]; return r ? `Your own rule for this moment: ${r.replace(HEAD, '')}.` : ''; };
module.exports = { RULES, own };
