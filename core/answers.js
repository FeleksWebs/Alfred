'use strict';
// Plain yes and no in many ways. Anything mixed or doubtful is null, so Alfred asks again and never guesses.
const YES = /^(?:(?:oh |well |ok(?:ay)?,? )?(?:yes|yeah|yep|yup|ya|aye|sure|of course|go ahead|go on|do it|please do|certainly|absolutely|correct|that'?s right|sounds good|fine|ok|okay|alright|all right|why not|definitely))\b/i;
const NO = /^(?:(?:oh |well )?(?:no|nope|nah|not now|not yet|don'?t|do not|stop|cancel|leave it|never mind|nevermind|rather not|i'?d rather not|absolutely not|definitely not|of course not|not really))\b/i;
function yesNo(t) {
  const s = t.trim().replace(/[\u2019]/g, "'").replace(/^alfred,?\s*/i, '');
  if (/^(no problem|not a problem|no worries)\b/i.test(s)) return true;
  const n = NO.test(s), y = YES.test(s);
  if (y && /\b(but|not|don'?t|except|unless|wait|actually no)\b/i.test(s.replace(/\bwhy not\b/i, ''))) return n ? false : null;
  if (n) return /\b(yes|actually yes|go ahead)\b/i.test(s) ? null : false;
  return y ? true : null;
}
module.exports = { yesNo };
