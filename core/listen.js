'use strict';
// The first look at a sentence, before any rule: spaces, dots, "okay" at the start, and "don't ...", which must never do the thing itself.
const OKAY = /^(?:ok(?:ay)?|alright|all right|right|great|good|perfect|cool|nice|yeah|yep|yes|thanks|thank you)(?:,\s*|\.\s+|\s+)(?=(?:(?:now|then|so|and|please|alfred),?\s+)*(?:(?:can|could|would|will) you\b|(?:please )?(?:remind|set|add|put|make|create|start|open|close|show|move|change|delete|remove|cancel|take|cross|tick|mark|buy|schedule|book|remember|note|write|play|pause|turn|summari[sz]e|read|check|stop|every|tell|send|find|hide|go|launch|give|update|switch|let's make|from now on|what|when|which|how|is|are|do i|have i)\b)\s*\S)/i;
/** idle: nothing is waiting for a yes or a no */
function clean(raw, idle = true) {
  let t = String(raw).replace(/[\u2019\u2018]/g, "'").replace(/\s+/g, ' ').trim().replace(/(?:\.[.\u2026 ]*[.\u2026]|\u2026)$/, '').trim().replace(/\s+([,.;!?])/g, '$1');
  if (idle && t.split(' ').length > 2) t = t.replace(OKAY, '').replace(/^(?:ok|okay|alright)[,.]?\s+(?!(?:thanks?|thank you|stop|quiet|bye|goodbye|good ?night|never ?mind|that|leave|forget|alfred|google|corral)\b)(?=\S+\s+\S)/i, '');
  if (idle) t = t.replace(/(?<!\b(?:mr|mrs|ms|dr|st|vs|etc|[a-z]\.[a-z]))\.$/i, '').replace(/(^|\s)i(?=\s|'(?:m|ve|d|ll)\b)/g, '$1I');
  if (/^(?:(?:hey |ok |okay )?alfred,? |please |um,? |so )*(?:can|could|would|will) you\b/i.test(t)) t = t.replace(/\?+$/, '');
  return t || String(raw).trim();
}
const { days } = require('./misheard');
const DO = '(?:set|add|make|create|start|put|open|launch|run|schedule|book|play|pause|turn|write|stick|pop|throw|send|save|move|shift|change|reschedule|summari[sz]e|close|mark|tick|cross|note|jot|stop)';
const NOT = new RegExp(`^(?:(?:no|please|alfred|hey),?\\s+)*(?:do not|don't|dont|never)\\s+(?:(?:you|ever|please|now)\\s+)*${DO}\\b(?!\\s+(?:out|sure)\\b)(?<!make(?=\\s+up\\b))`, 'i'), WHAT = /\b(?:reminders?|timers?|alarms?|countdown|lists?|calendar|event|appointment|schedule|note|notes|reminded|groceries|music|song|volume|pop-?up|animation|(?:how|way) you|yourself|your (?:exit|entrance|look|style)|time are|it|that|this|anything|them)\b/i;
const CANCEL = "(?:(?:do not|don't|dont)(?: you)? (?:do (?:that|it|this)|worry(?: about (?:that|it|this))?|bother(?: with (?:that|it|this))?|remind me(?: about (?:that|it|this))?|(?:set|add|put|save|note|keep|write|log) (?:that|it|this)(?: down)?)|never ?mind(?: (?:that|it|this))?|(?:forget (?:about )?|leave|cancel|scratch|scrub|skip|drop) (?:it|that|this)|no need(?: (?:for (?:that|it|this)|to(?: do (?:that|it|this))?))?|(?:i(?:'m| am) not (?:going to|gonna)|i (?:won't|will not)|i (?:do not|don't|dont) (?:want|need)(?: you)? to) (?:do )?(?:that|it|this)|i(?:'ve| have)? changed my mind)";
const TAIL = "(?:[,.;!?]*\\s+(?:(?:it(?:'s| is)|that(?:'s| is)|i(?:'m| am)) (?:fine|ok|okay|alright|all right|good)|no worries|no problem|never ?mind|forget (?:about )?(?:it|that)|thanks?|thank you|please|alfred)){0,3}[.!?]*$";
const ABORT = new RegExp(`(?:^|[.\\u2026?!,;]\\s+|\\s+)(?:actually|wait)[,.\\s]+(?:(?:actually|wait)[,.\\s]+)?(?:(?:no|nope)[,.\\s]+)?${CANCEL}${TAIL}|[.\\u2026?!,;]\\s+(?:(?:no|nope)[,.\\s]+)?${CANCEL}${TAIL}|^(?:(?:no|nope)[,.\\s]+)?(?:do not|don't|dont) do (?:that|it|this)${TAIL}`, 'i');
/** "Don't set a timer, add eggs to my list" -> { rest: "add eggs to my list" }; "Don't set a timer" -> { rest: "" }; anything else -> null */
function not(t, known = () => false) {
  { const a = ABORT.exec(t); if (a && !((a.index === 0 && /^(?:actually|wait)\b/i.test(t) || a.index > 0 && /^(?:(?:no|nope|wait|oh|actually|okay|ok|not that(?: one)?|not this one|wrong one|that(?:'s| was) the wrong one|the other one)[,.\s]*)+$/i.test(t.slice(0, a.index))) && !/^(?:(?:no|nope)[,.\s]+)?(?:do not|don't|dont) do\b|^actually[,.\s]+(?:no[,.\s]+)?(?:do not|don't|dont|never)\b/i.test(t))) return { rest: '' }; } // "No, cancel that" is about what was done before
  const m = t.match(NOT); if (!m) return null; const p = t.split(/(?:[,;.]\s+(?:but\s+|and\s+|just\s+|instead,?\s+)*|\s+but\s+(?:just\s+)?|\s+just\s+|\s+instead,?\s+)/i), first = p[0].replace(m[0], ''), rest = p.slice(1).join(', ').replace(/[.!?]+$/, '').trim();
  if (!WHAT.test(p[0]) && !known(first.replace(/[.!?]+$/, '').trim())) return null; // "don't open emails from strangers" is talk
  return { rest: new RegExp(`^(?:please )?(?:${DO}|remind|delete|remove|cancel|show|tell|give|remember|go|stop|find|read)\\b`, 'i').test(rest) ? rest : '' };
}
module.exports = { clean: (t, idle) => days(clean(t, idle)), not };
