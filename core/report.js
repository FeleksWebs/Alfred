'use strict';
// A report about something that went wrong. The user sees every word before it goes out, and private bits are taken out first.
const RULES = [
  ['email address', /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g],
  ['web address', /\bhttps?:\/\/\S+|\bwww\.\S+/gi],
  ['password or code', /\b(?:pass ?words?|passcodes?|pin(?: code| number)?|security code|api key|token)\b(?:\s+(?:is|was|for \w+ is|to)|\s*[:=])\s*\S+/gi],
  ['card or account number', /\b(?:\d[ -]?){12,18}\d\b|\b\d{2}-\d{2}-\d{2}\b|\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){3,7}(?: ?[A-Z0-9]{1,3})?\b/g],
  ['phone number', /(?<![\w.])(?:\+\d{1,3}[ -]?)?\(?0?\d{2,5}\)?(?:[ -]?\d{3,4}){2,3}(?![\w.])/g],
  ['postcode', /\b[A-Z]{1,2}\d[A-Z\d]? ?\d[A-Z]{2}\b/gi],
  ['amount of money', /[£$€]\s?\d[\d,.]*\d?(?:\s?(?:k|m|million|thousand)\b)?|\b\d[\d,.]*\s?(?:pounds?|quid|euros?|dollars?|gbp|eur|usd)\b/gi],
  ['name in a folder', /(?<=[A-Z]:\\Users\\)[^\\\s"']+/gi],
  ['long number', /\b\d{6,}\b/g]
];
/** Takes private bits out. Returns { text, found: { 'phone number': 2 } } */
function hide(text) { const found = {}; let t = String(text || ''); for (const [name, r] of RULES) t = t.replace(r, () => { found[name] = (found[name] || 0) + 1; return `[${name}]`; }); return { text: t, found }; }
const TOPICS = [['health', /\b(?:doctor|hospital|gp|medicine|tablets|illness|diagnos\w+|therapy|clinic)\b/i], ['money', /\b(?:salary|wages?|bank|loan|debt|mortgage|overdraft|payslip)\b/i], ['an address', /\b\d{1,4} [A-Z][a-z]+ (?:street|road|lane|avenue|close|drive|way|court|gardens)\b/i], ['family or friends', /\b(?:mum|dad|mother|father|wife|husband|girlfriend|boyfriend|sister|brother|son|daughter)\b/i]];
const topics = t => TOPICS.filter(([, r]) => r.test(t)).map(([n]) => n);
const count = f => Object.entries(f).map(([n, k]) => `${k} ${k === 1 ? n : n.replace(/address$/, 'addresse').replace(/^password or code$/, 'passwords or code').replace(/^amount of/, 'amounts of').replace(/^name in a folder$/, 'names in folders') + (/money|folder/.test(n) ? '' : 's')}`).join(', ');
/** The whole report as it would go out, and what to warn about. log: [text, 1 = the user, 'mail'] */
function compose({ what = '', log = null, facts = [] }) {
  const lines = (log || []).map(([t, me, kind]) => `${me ? 'Me' : 'Alfred'}: ${kind === 'mail' ? '[an answer with emails or file names, left out]' : String(t).replace(/\s*\n\s*/g, ' / ').slice(0, 400)}`);
  const a = hide(what.trim()), b = hide(lines.join('\n')), found = { ...a.found }; for (const [k, n] of Object.entries(b.found)) found[k] = (found[k] || 0) + n;
  const text = `What went wrong:\n${a.text || '(nothing written)'}\n${lines.length ? `\nThe chat:\n${b.text}\n` : ''}\nAbout the app:\n${facts.join('\n')}\n`;
  return { text, hidden: count(found), topics: topics(a.text + '\n' + b.text) };
}
module.exports = { hide, compose, topics };
