'use strict';
// When he cannot do something he says so and asks: shall the AI team build it into him now, or does it go on the list for later?
const { missed } = require('./wishes'), { yesNo } = require('./answers');
// things he must never do, however he is asked: no offer to build them
const NEVER = /\b(?:send|write and send|reply to|forward|delete|trash)\b.{0,40}\b(?:e-?mails?|mails?|messages?|texts?)\b|\b(?:delete|erase|wipe|remove|trash|rm)\b.{0,40}\b(?:files?|folders?|director(?:y|ies)|drives?)\b|\b(?:pay|buy|purchase|transfer|order)\b.{0,40}\b(?:for me|money|online|from amazon|it|that|this|bill|invoice)\b|\b(?:my |the )?(?:passwords?|pin|card number|bank)\b/i;
// asked for so clearly, and missing for certain, that the small AI does not have to try first
const LACKS = [
  [/^(?:just |quickly )*(?:read|look at|see|check|explain|translate)(?: out| to me| for me)* (?:this|that|these|the)(?: (?:thing|page|text|screen|picture|image|photo|window|website|article|message|bit|part|stuff|writing))?(?: (?:here|there|for me|to me|out|out loud|aloud|on (?:my|the) screen|i have open))*$/i, 'Read what is on the screen'],
  [/\bwhat(?:'s| is| does it say| do you see)(?: \w+)? on (?:my|the) screen\b|\b(?:can you|do you) see (?:my|the) screen\b/i, 'See the screen'],
  [/^(?:take|make) (?:a )?(?:screenshot|screen shot|photo|picture)\b/i, 'Take a screenshot'],
  [/^(?:print) (?:this|that|it|my|the)\b/i, 'Print something'],
  [/^(?:call|phone|ring) (?!me\b|it\b|yourself\b|this\b|that\b)(?:my )?\w+(?: for me| now)?$/i, 'Make a phone call'],
  [/^(?:turn|switch) (?:on|off) (?:the |my )?(?:lights?|lamp|heating|tv|television|fan|kettle)\b|^(?:turn|switch) (?:the |my )?(?:lights?|lamp|heating|tv|television|fan|kettle) (?:on|off)\b/i, 'Switch lights and other things at home'],
  [/^(?:translate) (?:this|that|it) (?:page|screen|window|website)\b/i, 'Translate what is on the screen'],
  [/^record (?:my|the) (?:screen|voice|meeting)\b/i, 'Record the screen or the voice']
];
const bare = t => String(t).trim().replace(/[\u2019]/g, "'").replace(/^(?:(?:hey|hi|okay|ok|alfred|please|so|um|uh|well|now)[,.!]?\s+)+/i, '').replace(/^(?:can|could|would|will) you (?:please |just |quickly )*/i, '').replace(/^(?:i (?:want|need) you to|i'd like you to) /i, '').replace(/[?.!]+$/, '').replace(/ (?:please|alfred|sir)$/i, '').trim();
const never = t => NEVER.test(bare(t));
/** A thing he lacks for certain -> the wish for the list, or null */
const lacks = t => { const b = bare(t), m = LACKS.find(x => x[0].test(b)); return m ? m[1] : null; };
/** After the small AI has answered: was this something he cannot do? wish: what the AI wrote down itself */
const cannot = (asked, answer, wish = null) => { const m = wish || missed(asked, answer); return m && !never(asked) && !never(m) ? m : null; };
const ASK = { build: ['Shall I ask the AI team to build it into me now, or put it on the list for later?', 'Would you like the AI team to build that into me now, or shall I write it on the list for later?', 'Shall the AI team teach me that now, or does it go on the list for later?'], list: ['Shall I write it on the list for my builders?'] };
const OPEN = ['I do not know how to do that yet, {sir}. It is not built into me.', 'I do not have that skill yet, {sir}.', 'That is not built into me, {sir}, so I cannot do it yet.'], OPTIONS = ['Build it now', 'Put it on the list', 'No'];
const one = (l, n) => l[Math.abs(n) % l.length];
/** What he says. now: can it be built on this PC right now? again: he asked for it before */
const words = ({ now = true, again = false, n = 0 } = {}) => ({ open: one(OPEN, n), ask: (again ? 'You have asked for this before. ' : '') + one(now ? ASK.build : ASK.list, n), choices: now ? OPTIONS : ['Yes', 'No'] });
/** His answer -> 'build' | 'list' | 'team' | 'no' | null (he speaks of something else) */
function answer(t, now = true) {
  const q = String(t).toLowerCase().replace(/\u2019/g, "'").replace(/[.!?,]+/g, ' ').replace(/\s+/g, ' ').trim(); if (!q || q.split(' ').length > 16) return null;
  if (/\b(?:not now|later|(?:on|to|in|onto) (?:the|my|your|a) (?:\w+ )?list|the list|list it|write it down|another time|some other time|next time|the second(?: one)?|tomorrow|keep it for)\b/.test(q) && !/^(?:show|what|read)\b/.test(q)) return 'list';
  if (/\b(?:build|install|add|teach|make|learn|develop|code|implement|create)\b.*\b(?:it|that|this|now|you|yourself|feature|skill)\b|^(?:now|right now|the first(?: one)?|build|install|go ahead|do it|do it now|yes now|first one|start)\b/.test(q) && !/\b(?:don't|do not|not|never|reminder|calendar|to-?do)\b/.test(q)) return now ? 'build' : 'list';
  if (/^(?:(?:yes|yeah|ok|okay|sure|please) )*(?:ask|let|get|tell|use) (?:the |my |your )?(?:online |ai )*(?:team|ai|gemini|claude|them)\b/.test(q)) return now ? 'build' : 'list';
  const y = yesNo(t); return y === true ? now ? 'build' : 'list' : y === false || /^(?:no|never ?mind|leave it|forget it|cancel|neither)\b/.test(q) ? 'no' : null;
}
/** "Build that into yourself", "put the new skill in", "take the new skill out", "how far is the new skill" -> op or null */
function talk(t) {
  const q = bare(t).toLowerCase(), S = '(?:the |that |my |your )?(?:new |last |latest )?(?:skill|feature|ability|build)';
  if (new RegExp(`^(?:put|install|add|use|switch on|activate) ${S}(?: in| into you| into yourself| now)*$|^put (?:it|that) into you(?:rself)?$`).test(q)) return 'install';
  if (new RegExp(`^(?:remove|take out|undo|uninstall|delete|get rid of|switch off) ${S}(?: again| out)*$|^take ${S} (?:out|away)(?: again)?$`).test(q)) return 'remove';
  if (new RegExp(`^(?:how far (?:is|are)|how is|what about|is) ${S}(?: going| ready| done| finished| coming along)*$|^how far (?:is|are) (?:the )?(?:ai )?team(?: with (?:it|that))?$`).test(q)) return 'status';
  if (new RegExp(`^(?:stop|cancel|don't) (?:building|build)(?: ${S}| it| that)?$`).test(q)) return 'stop';
  return null;
}
/** "Build a way to read PDFs aloud into yourself" / "learn how to print" -> the wish or null */
function order(t) { const m = bare(t).match(/^(?:(?:ask|tell|get|let) (?:the )?(?:online |ai )*team to )?(?:build|install|develop|implement)(?: (?:yourself|you))? (?:a |an |the )?(?:new )?(?:skill|feature|ability|way|function)(?: (?:that|to|for|so|which|where|called))? (.{6,200}?)(?: (?:in|into) (?:you|yourself|alfred))?$/i) || bare(t).match(/^(?:teach yourself|learn) (?:how )?to (.{4,200})$/i); return m && !never(m[1]) ? m[1][0].toUpperCase() + m[1].slice(1) : null; }
module.exports = { lacks, never, cannot, words, answer, talk, order, OPTIONS, bare };
