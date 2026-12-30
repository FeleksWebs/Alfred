'use strict';
// Takes the tags out of an email or a page in one walk, so that a broken or nasty one can never hold Alfred up.
const PART = /<(script|style|head)\b/gi;
function strip(h) {
  h = String(h); const low = h.toLowerCase(), none = new Set(); let out = '', at = 0, m; PART.lastIndex = 0;
  while ((m = PART.exec(h))) { if (m.index < at) continue; const k = m[1].toLowerCase(); if (none.has(k)) continue; const e = low.indexOf('</' + k, m.index); if (e < 0) { none.add(k); continue; } const z = h.indexOf('>', e); out += h.slice(at, m.index) + ' '; at = z < 0 ? h.length : z + 1; PART.lastIndex = at; }
  return (out + h.slice(at)).replace(/<br\s*\/?>|<\/(?:p|div|tr|li|h\d)>/gi, '\n').replace(/<[^<>]+>/g, ' ');
}
module.exports = { strip };
