'use strict';
// What Alfred really can do. For "can you ...?", and as a check when the small local AI says no although the skill is there.
// id, what the question is about, does this Alfred have it, what he says, a sentence that works
const ALL = [
  ['pdf', /\b(?:pdfs?|word (?:files?|documents?)|excel (?:files?|sheets?)|spreadsheets?|powerpoints?|text files?|documents?|word (?:doc|file))\b/, k => k.finds, 'I can open, read and summarize documents', 'summarize my newest PDF'],
  ['files', /\b(?:files?|folders?|downloads?|downloaded|photos?|spreadsheets?|(?:[a-z] )?drives?(?: [a-z])?)\b/, k => k.finds, 'I can find files by name or date, also on another drive', 'what is on my F drive'],
  ['screens', /\b(?:move|go|jump|switch|fly|hop|walk|change)\b.*\b(?:monitors?|screens?|displays?)\b/, () => true, 'I can move between your monitors', 'go to my main monitor'],
  ['windows', /\bside by side\b|\bfull screen\b|\b(?:minimi[sz]e|maximi[sz]e)\b/, k => k.opens, 'I can move windows and put them side by side', 'put the calculator and the notepad side by side'],
  ['mail', /\b(?:e-?mails?|inbox)\b/, k => k.mail, 'I can read your emails, but I never send any', 'do I have any important emails'],
  ['calendar', /\b(?:calendar|diary|appointments?|events?)\b/, k => k.calendar, 'I can look in your calendar, and change it after your yes', "what's on tomorrow"],
  ['reminders', /\b(?:reminders?|timers?|alarms?|remind me)\b/, k => k.reminders, 'I can set reminders and timers', 'remind me at four to water the plants'],
  ['lists', /\b(?:to-?do|shopping) lists?\b/, k => k.todo, 'I can keep your to-do list and your shopping list', "what's on my list"],
  ['programs', /\b(?:open|start|launch|run)\b.*\b(?:programs?|apps?|applications?|websites?|games?)\b/, k => k.opens, 'I can open programs and websites', 'open the calculator'],
  ['music', /\b(?:pause|stop|play|skip)\b.*\b(?:music|songs?)\b|\bvolume\b/, k => k.keys, 'I can play and pause music, and change the volume', 'pause the music'],
  ['team', /\b(?:gemini|claude|(?:ai|online) team)\b/, k => k.team, 'I can ask the AI team, after your yes', 'ask the AI team how a heat pump works'],
  ['past', /\b(?:we (?:talked|spoke) about|(?:last|earlier|past|our) (?:talks?|chats?|conversations?))\b/, k => k.past || k.journal, 'I can look back at our talks', 'what did we talk about yesterday']
];
const plain = t => String(t).toLowerCase().replace(/[\u2019]/g, "'").replace(/[^\p{L}\p{N}' -]+/gu, ' ').replace(/\s+/g, ' ').trim();
// What is asked together with the topic and is NOT in him: then his no is right
const NOT_MINE = /\b(?:send|reply|forward|delete|erase|remove|print|edit|rewrite|convert|translate|upload|share|record|buy|pay|sign|fix|repair|rename|copy|encrypt|see my screen|on (?:my|the) screen|watch)\b/;
const topic = (t, k) => { const q = plain(t); return NOT_MINE.test(q) ? null : ALL.find(a => a[1].test(q) && a[2](k)) || null; };
// "Can you ...?", "Do you have access to ...?" as a question about him, not an order for one certain thing
const ASKS = /^(?:(?:hey|hi|okay|ok|so|and|um|uh|well|alfred|fred|wait|tell me)[, ]+)*(?:(?:can|could) you|are you (?:even |actually |still )?(?:able|allowed) to|do you (?:even |actually |still )?(?:have (?:any |the |an )?(?:access|ability|way|option|skill)|know how)|is it possible for you)\b/;
const CERTAIN = /\b(?:this|that|the|it|at|tomorrow|today|tonight|called|named)\b/;
/** An ability question that nothing else understood -> what he says, or null */
function question(t, k) {
  const q = plain(t); if (!ASKS.test(q) || q.split(' ').length > 14) return null; const access = /\b(?:access|ability|skill|know how|able|allowed|possible)\b/.test(q); if (!access && CERTAIN.test(q.replace(/^.*?\byou\b/, ''))) return null;
  const a = topic(t, k); return a ? `Yes, {sir}. ${a[3]}. Try: ${a[4]}.` : null;
}
const REFUSES = /\b(?:i (?:can(?:'|\u2019)?t|cannot|can not|am (?:not able|unable)|do not have|don(?:'|\u2019)t have)|i have no (?:access|way|tool)|(?:not|isn't) (?:something|possible) (?:i can|for me)|is beyond me|i (?:only|can only) (?:read|see|help))\b/i;
const NEEDS_INFO = /\b(?:without (?:knowing |having )?(?:a |an |the |its |their |more )?(?:name|date|time|day|title|folder|file ?name|subject|details?)|unless you (?:tell|give) me)\b/i;
/** The small AI has answered. Was it a no to something he can do? -> { id, say } or null */
function wrongNo(asked, answer, k) {
  const a0 = String(answer); if (!REFUSES.test(a0) || NEEDS_INFO.test(a0)) return null; const q = plain(asked); if (q.split(' ').length > 40 || /^(?:(?:hey|okay|so|well|alfred|and) )*(?:why|explain|how (?:do|does|did|is|was|were|many|much|old)|remind me why|what (?:is|are|was|'s) (?:an? |the difference)|what's the difference|who (?:invented|made|was))\b/.test(q) || /\bis (?:that|it) right$/.test(q)) return null; // a question about the world, not about him
  const a = topic(asked, k); return a ? { id: a[0], say: `I misunderstood you, {sir}. ${a[3]}. Would you say it another way? For example: ${a[4]}.` } : null;
}
/** One line for the small AI, so that it knows what there is */
const rules = () => `The program around you can also do this, by code, when the user asks in plain words: ${ALL.map(a => a[3].replace(/^I can /, '')).join('; ')}. Never say that you cannot do one of these or have no access. When such a request reaches you, say that you did not catch it and ask the user to say it in other words.`;
// The small AI likes to promise work that it cannot do: "I will remove only those for you"
const PROMISE = /\b(?:i(?:'|\u2019)ll|i (?:will|shall|can)|let me)\b(?:\s+(?:just|gladly|happily|quickly|quietly|safely|easily|also|now|simply|straightaway|help you(?: to)?|go ahead and|try to)){0,3}\s+(?:delet\w*|remov\w*|mov(?:e|ing) (?:them|it|the|your)|handle (?:it|that|this|them|those)|back(?:ing)? (?:it |them )?up|install\w*|send\w*|updat\w*|renam\w*|cop(?:y|ying)|clean\w* up|take care of|sort (?:it|this|that) out)\b(?!\s+(?:(?:the|that|this|your|my|a|an)\s+)?(?:reminders?|timers?|alarms?|windows?|events?|appointments?|to-?do|tasks?|jobs?)\b)(?![^.!?]{0,40}\b(?:in|from|on) (?:your |the )?(?:calendar|to-?do|list)\b)/i;
/** Takes such sentences out. did: did he really do something in this answer? */
function noPromise(answer, did = false) { const t = String(answer); if (did || !PROMISE.test(t) || /\n/.test(t)) return t; const l = t.match(/[^.!?]+(?:[.!?]+["'\u201d\u2019)]*|$)\s*/g) || [t], kept = l.filter(s => /\?\s*$/.test(s) && !/^\s*(?:shall|may|can) i\b/i.test(s) || !PROMISE.test(s)); if (kept.length === l.length) return t; const k = kept.join('').trim(); return k ? `${k} I cannot do that part myself, {sir}.` : 'I cannot do that myself, {sir}.'; }
module.exports = { noPromise, question, wrongNo, rules, topic, ALL };
