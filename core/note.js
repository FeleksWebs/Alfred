'use strict';
// "Remember that ..." is spoken, so the words are messy. The local AI writes down in one short sentence what he means; code checks that no name or number got lost.
const { secret } = require('./memory');
const SYSTEM = `You write one short memory for Alfred, a butler program. The user told Alfred to remember something, often by voice, so the words can be messy or repeated. Write down what he means, not his words.
Rules: one sentence, at most 16 words, plain English. Keep names, numbers, days and times exactly. Add nothing.
Something about the user: begin with "You". Example: "um so basically I really like, I like my coffee without sugar okay" -> You drink coffee without sugar.
Something about how Alfred must behave: begin with "Alfred". Example: "okay from now on when I say good night I don't want you to tell me jokes or anything just say good night" -> Alfred answers "good night" with only good night, no jokes.
Something about another person or thing: begin with its name. Example: "so my cousin Tara she has her birthday on 4 May" -> Your cousin Tara has her birthday on 4 May.
Answer with the memory only.`;
const words = s => String(s).split(/\s+/).filter(Boolean), DAY = /^(?:mon|tues|wednes|thurs|fri|satur|sun)days?$/i;
/** Short and clean already: nothing to do */
const clean = t => words(t).length <= 9 && !/\b(?:okay|um|uh|like|you know|basically|so yeah|alfred|you|tell|ask)\b/i.test(t);
/** Is the new sentence a fair short form of what he said? */
function good(out, said) {
  const o = String(out || '').trim(), n = words(o).length; if (!o || /\n/.test(o) || n < 3 || n > 26 || n > words(said).length + 6 || secret(o) || /\?$|^(?:sure|here|okay|i |i'm|as an)\b/i.test(o)) return false;
  const nums = s => (s.match(/\d+(?:[:.]\d+)?/g) || []), names = [...String(said).matchAll(/(?<=[\p{Ll},\d] )(\p{Lu}[\p{L}'\u2019-]+)/gu)].map(m => m[1]).filter(x => !/^(?:I'\w+|Alfred|Okay|And|But|So)$/.test(x));
  return nums(o).every(x => nums(said).includes(x)) && nums(said).every(x => nums(o).includes(x)) && names.every(x => o.toLowerCase().includes(x.toLowerCase().replace(/['\u2019]s$/, '').replace(DAY, m => m.replace(/s$/i, ''))));
}
/** once(system, text): the local AI. -> the short sentence, or null */
async function short(once, said) {
  const t = String(said).replace(/\s+/g, ' ').trim(); if (clean(t)) return null; for (let i = 0; i < 2; i++) { const o = String(await once(SYSTEM, `He said: "${t}"${i ? '\nKeep every name and number, and write at most 16 words.' : ''}`) || '').trim().replace(/^["\u201c]|["\u201d]$/g, '').replace(/^(?:memory|answer): /i, '').replace(/[.\s]+$/, ''); if (good(o, t)) return o; } return null;
}
/** A rule for Alfred counts in every answer, not only when its words come up */
const rule = t => /^Alfred\b|\bAlfred\b/.test(t) || /^You (?:want|prefer|like|asked)\b.*\b(?:answers?|repl(?:y|ies)|yes or no|lists?|speaking|voice)\b/i.test(t);
/** Written before this was so: worth a second look */
const messy = m => m.source === 'said' && !m.neat && !m.of && (words(m.text).length > 16 || /\byou (?:want|need) you\b|\btell you if you\b/i.test(m.text));
module.exports = { short, good, clean, rule, messy, SYSTEM };
