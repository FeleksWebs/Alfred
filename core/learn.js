'use strict';
// Learns how the user is: mood, the kind of answers he likes, when jobs get done, and what he says about himself. Plain counting and plain rules, all on this PC.
// Of a mood only the name, the day and the time are kept, never the sentence. A sentence about danger to himself is never counted.
const { mood } = require('./manner'), DAY = 864e5, WEEK = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const WORDS = { cross: 'irritated', tired: 'tired', sad: 'low', glad: 'in good spirits', joking: 'in a joking mood' };
const moodOf = t => { const m = mood(t); return WORDS[m] ? m : null; };
/** "Shorter please", "explain it more simply": how he wants the answer */
function styleOf(t) {
  const s = String(t).toLowerCase().replace(/[\u2019]/g, "'").replace(/[.!?]+$/, '').trim(); if (s.split(/\s+/).length > 12) return null;
  if (/\b(?:shorter|too long|keep it short|(?:a )?short (?:answer|version)|in short|briefly|be brief|less text|too much text|talk(?:ing)? too much|get to the point|one sentence)\b/.test(s) && !/\b(?:list|film|movie|walk|route|way|hair|trousers|jeans|song|email)\b/.test(s)) return 'short';
  if (/\b(?:simpler|more simply|in simple words|simple (?:words|english)|easier words|too complicated|too difficult|like i'?m (?:five|5))\b/.test(s)) return 'simple';
  if (/^(?:(?:can|could) you )?(?:please )?(?:(?:tell|give) me more(?: about (?:it|that|this))?|(?:give me )?more details?|in (?:more )?detail|expand(?: on)?(?: (?:it|that|this))?|go on|elaborate|explain (?:it|that|this) (?:more|in detail|further)|a longer (?:answer|version)|make it longer)(?: please)?$/.test(s)) return 'long';
  if (/\b(?:for example|give (?:me )?an? example|an example|show me an example|such as what)\b/.test(s)) return 'example';
  if (/\b(?:step by step|one step at a time|the steps)\b/.test(s)) return 'steps'; return null;
}
const STYLE = { short: 'You like short answers', simple: 'You like simple words', long: 'You like answers with more detail', example: 'You like an example with an explanation', steps: 'You like things explained step by step' };
// said about himself, lasting, and nothing that needs his yes first
const ME = /^(?:(?:well|so|and|but|actually|honestly|you know|by the way|oh|yeah|yes|no|just so you know|to be honest),? )*(?:i (?:really |also |just |absolutely |quite |do )*(?:like|love|enjoy|prefer|hate|dislike|adore|collect|(?:do not|don't) (?:really )?(?:like|enjoy|eat|drink)|(?:can't|cannot) stand|usually|normally|always|never|often|work (?:as|at|in|from|on)|play (?:the |chess|football|tennis|guitar|piano|games)|grew up|was born|speak|study|drive an?|have an? (?:dog|cat|brother|sister|son|daughter|garden|motorbike|car|allotment))\b|i(?:'m| am) (?:an? (?!bit\b|little\b|lot\b|few\b|moment\b|minute\b|mess\b|fool\b|idiot\b)|(?:really |very )?(?:into|interested in|keen on|good at|bad at|learning|a fan of|left[- ]handed|right[- ]handed)\b)|my (?:favou?rite|hobby|hobbies|job|dream|goal)\b.{0,40}\b(?:is|are)\b)/i;
const NOW = /\b(?:this|that|these|those|it|you|your|today|tonight|tomorrow|yesterday|right now|at the moment|just now|last (?:night|week)|again|said|meant|told|asked|would|could|if)\b|\?/i;
const CARE = /\b(?:veg(?:an|etarian)|coeliac|celiac|allerg\w*|diabet\w*|asthma|adhd|autis\w*|dyslex\w*|depress\w*|anxi\w*|disab\w*|disorder|illness|ill|sick|disease|cancer|epilep\w*|therap\w*|doctor|dentist|hospital|clinic|surgery|medic\w*|pills?|tablets|insulin|pregnan\w*|alcohol\w*|sober|addict\w*|smok\w*|gay|lesbian|bi(?:sexual)?|trans(?:gender)?|queer|straight|christian|catholic|muslim|jewish|hindu|buddhist|sikh|atheist|religio\w*|church|mosque|pray\w*|god|vot\w*|labour|tory|conservative|liberal|democrat|republican|politic\w*|union|salary|wage|earn\w*|debt|loan|mortgage|bank|owe|rich|poor|black|white|asian|immigrant|visa|police|prison|court|divorc\w*|girlfriend|boyfriend|wife|husband|partner|ex|sex\w*)\b/i;
// these are never kept, also not after a yes
const NEVER = /\b(?:suicid\w*|self[- ]harm\w*|hurt(?:ing)? myself|kill\w*|abus\w*|arrest\w*|crimin\w*|starv\w*|purg\w*|binge\w*|under ?age|years old|year[- ]old)\b/i;
/** A lasting thing he says about himself in passing -> { text, careful } or null */
function fact(t) {
  const s = String(t).replace(/[\u2019]/g, "'").replace(/\s+/g, ' ').trim(), n = s.split(' ').length; if (n < 3 || n > 16 || !ME.test(s) || NOW.test(s) || NEVER.test(s)) return null;
  const x = s.replace(/^(?:(?:well|so|and|but|actually|honestly|you know|by the way|oh|yeah|yes|no|just so you know|to be honest),? )*/i, '').replace(/[.!]+$/, ''); return mood(x) && !/^i (?:usually|always|often|normally)/i.test(x) ? null : { text: x, careful: CARE.test(x) };
}
const hm = m => `${Math.floor(m / 60) % 24}:${String(m % 60).padStart(2, '0')}`, half = m => Math.round(m / 30) * 30, part = m => m < 300 ? 'at night' : m < 720 ? 'in the morning' : m < 1050 ? 'in the afternoon' : m < 1320 ? 'in the evening' : 'at night';
/** The most common one, when it is clearly the most common */
const most = (l, share) => { const c = new Map(); for (const x of l) c.set(x, (c.get(x) || 0) + 1); const [k, n] = [...c].sort((a, b) => b[1] - a[1])[0] || []; return n >= 3 && n >= l.length * share ? k : null; };
const day = d => new Date(d + 'T12:00').getDay();
/** What the counts of core/habits.js say. days(kind, key, back) -> [[day, first minute, times, last minute]]; jobs: the to-do items */
function found(days, keys, jobs = [], now = new Date()) {
  const out = [];
  for (const k of keys('mood')) { const l = days('mood', k, 35); if (l.length < 4 || !WORDS[k]) continue; const w = most(l.map(e => day(e[0])), .6), p = most(l.map(e => part(e[1])), .7); if (w !== null) out.push(['mood', `${k}:day`, `You are often ${WORDS[k]} on ${WEEK[w]}s`]); else if (p) out.push(['mood', `${k}:part`, `You are often ${WORDS[k]} ${p}`]); }
  for (const k of keys('style')) { const l = days('style', k, 35); if (l.length < 4 || !STYLE[k] || (k === 'short' && days('style', 'long', 35).length >= l.length) || (k === 'long' && days('style', 'short', 35).length >= l.length)) continue; const p = most(l.map(e => part(e[1])), .8); out.push(['style', k, STYLE[k] + (p && l.length >= 6 ? `, most of all ${p}` : '')]); }
  const done = jobs.filter(i => i.done && +now - i.done < 60 * DAY), m = done.map(i => { const d = new Date(i.done); return d.getHours() * 60 + d.getMinutes(); }); if (done.length >= 8) { const p = most(m.map(part), .6); if (p) out.push(['tasks', 'when', `You get most of your jobs done ${p}`]); const w = most(done.map(i => new Date(i.done).getDay()), .5); if (w !== null) out.push(['tasks', 'day', `You get most of your jobs done on ${WEEK[w]}s`]); }
  const slow = jobs.filter(i => i.made && (i.done || +now) - i.made > 10 * DAY && +now - i.made < 120 * DAY), T = [['bills and money', /\b(?:bills?|pay|invoice|tax|bank|insurance|money)\b/i], ['emails and letters', /\b(?:e-?mails?|letter|reply|write to|answer)\b/i], ['phone calls', /\b(?:call|ring|phone)\b/i], ['paperwork', /\b(?:form|forms|paperwork|application|contract|documents?|renew)\b/i], ['cleaning and tidying', /\b(?:clean|tidy|hoover|wash|sort|declutter)\b/i], ['repairs', /\b(?:fix|repair|mend)\b/i]];
  for (const [name, r] of T) { const all = jobs.filter(i => r.test(i.text)).length, n = slow.filter(i => r.test(i.text)).length; if (n >= 3 && n >= all * .5) out.push(['tasks', 'slow:' + name, `You tend to put off ${name}`]); }
  return out.map(([kind, key, text]) => ({ id: `${kind}:${key}`, kind, text, careful: false }));
}
/** The learned things that should shape every answer. l: active memories. A new one of the same sort takes the place of the old one. */
const shape = l => { const s = [...l].filter(m => ['style', 'mood', 'tasks'].includes(m.of)).sort((a, b) => b.made - a.made), k = new Set(); return s.filter(m => { const x = m.of === 'style' ? m.text : m.habit; if (k.has(x)) return false; k.add(x); return true; }).slice(0, 6).map(m => m.text); };
/** Does a learned mood say that this hour is a hard one? */
const heavy = (l, now) => l.some(m => m.of === 'mood' && /often (?:irritated|tired|low)\b/.test(m.text) && (m.text.includes(WEEK[now.getDay()]) || m.text.endsWith(part(now.getHours() * 60 + now.getMinutes()))));
/** "How was my mood this week?" */
function week(days, keys, back = 7) { const l = keys('mood').filter(k => WORDS[k]).map(k => [days('mood', k, back).length, k]).filter(x => x[0]).sort((a, b) => b[0] - a[0]); return l.length ? `In the last ${back === 7 ? 'week' : back + ' days'}, {sir}, you were ${l.map(([n, k], i) => `${WORDS[k]} on ${n} ${n === 1 ? 'day' : 'days'}`).join(', ')}. I only count what you tell me.` : 'I have not seen much of your mood yet, {sir}. I only count what you tell me.'; }
/** Sentences about this -> { op: 'on' | 'off' | 'mood' | 'news' | 'forget', kind? } */
function talk(t) {
  const q = String(t).toLowerCase().replace(/[\u2019]/g, "'").replace(/[.!?,]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^(?:(?:okay|ok|alfred|please|can you|could you|tell me) )+/, ''), V = '(?:sav(?:e|ing)|keep(?:ing)?|stor(?:e|ing)|remember(?:ing)?|not(?:e|ic(?:e|ing))|learn(?:ing)?|count(?:ing)?|track(?:ing)?|record(?:ing)?|watch(?:ing)?)', W = '(?:my |how my |about my |from my )?(moods?|feelings?|how i feel|how i like (?:my |your |the )?answers|answer style|my jobs)', K = x => /mood|feel/.test(x) ? 'mood' : /job/.test(x) ? 'tasks' : 'style'; let m;
  if (/^(?:how (?:was|is|has|were) (?:my moods?|i feeling)(?: been)?|what(?:'s| was| is| were) my moods?|my moods?)(?: like)?(?: (?:this|the last|last|past|the past) (?:week|days|month)| lately| recently| so far)?$|^(?:how have i been|how did i feel)(?: feeling)?(?: (?:this|last|the last) week| lately| recently)$/.test(q)) return { op: 'mood', back: /month/.test(q) ? 30 : 7 };
  if (/^what (?:did|have) you learn(?:ed|t)?(?: about me)? (?:this|the last|in the last|last) week$|^(?:show me )?what you(?:'ve| have)? learn(?:ed|t) (?:about me )?this week$|^what(?:'s| is) new about me$/.test(q)) return { op: 'news' };
  if ((m = q.match(new RegExp(`^(?:stop|quit|don't|do not|never|no more) ${V} ${W}(?: any ?more)?$`)))) return { op: 'off', kind: K(m[1]) }; if ((m = q.match(new RegExp(`^(?:forget|delete|wipe|clear|erase) (?:all )?(?:my |about my )?(moods?|feelings)$`)))) return { op: 'forget', kind: 'mood' };
  if ((m = q.match(new RegExp(`^(?:you (?:can|may|could) |start |i want you to |feel free to )?${V} ${W}(?: again| too| from now on| if you want)?$`)))) return { op: 'on', kind: K(m[1]) }; return null;
}
/** What he must know before he speaks of food: diets and allergies, also when no word of the question is in them */
const FOOD = /\b(?:eat|cook|dinner|lunch|breakfast|supper|snack|recipe|restaurant|takeaway|meal|food|bake|pizza|cake|hungry|menu|ingredients?|dish)\b/i, DIET = /\b(?:veg(?:an|etarian)|allerg\w*|coeliac|celiac|intoleran\w*|gluten|halal|kosher|(?:don't|do not|never|cannot|can't) (?:eat|drink|have))\b/i;
const diet = (t, l) => FOOD.test(t) ? l.filter(m => DIET.test(m.text)).slice(0, 4) : [];
module.exports = { diet, moodOf, styleOf, fact, found, shape, heavy, week, talk, WORDS };
