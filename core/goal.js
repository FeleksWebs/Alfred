'use strict';
// A small goal of his own: to misunderstand the user less. Every number comes from his journal; without enough of them he says nothing.
const { iso } = require('./dates'), KINDS = new Set(['not understood', 'said no although he can', 'he said it was wrong', 'asked again and again']);
const times = n => n === 0 ? 'not once' : n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`;
/** trouble: [{ at, kind }]. -> how often he got it wrong on that day */
const count = (trouble, day) => (trouble || []).filter(x => x && KINDS.has(x.kind) && Number.isFinite(+new Date(x.at)) && iso(new Date(x.at)) === day).length;
/** What he says about it, in the evening, once a day. used: did the user talk to him today? -> text or null */
function tell(trouble, now = new Date(), { used = true, first = false } = {}) {
  if (!used || now.getHours() < 18) return null; const t = count(trouble, iso(now)), y = count(trouble, iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1))); if (t + y < 4) return null;
  const goal = first ? 'I have set myself a goal, {sir}: to misunderstand you less. ' : 'About my goal to misunderstand you less, {sir}. ', sums = `Yesterday I got it wrong ${times(y)}, today ${times(t)}.`;
  return goal + sums + (t < y ? ' It is a start.' : t > y ? ' Not my best day. My builders have the list.' : ' No better yet, but I have not given up.');
}
/** "What are your goals?" */
const asks = q => /^(?:(?:so|and|alfred|hey|please)[, ]+)*(?:do you have (?:any |a )?(?:goals?|ambitions?)(?: of your own)?|(?:tell me )?what(?: is| are|'s) your (?:own )?(?:goals?|ambitions?)|tell me (?:about )?your (?:own )?(?:goals?|ambitions?)|how (?:is|are) your goals?(?: (?:going|coming along))?)(?: (?:right now|now|at the moment))?[?.! ]*$/i.test(String(q).trim());
const about = (trouble, now = new Date()) => `To misunderstand you less, {sir}. So far today I got it wrong ${times(count(trouble, iso(now)))}, as far as I noticed.`;
module.exports = { count, tell, asks, about };
