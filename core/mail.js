'use strict';
// Reads the emails that Thunderbird keeps on this PC. It only reads. There is no code here that sends, deletes or changes anything.
const fs = require('fs'), path = require('path');
const dec = (b, cs) => { try { return new TextDecoder(cs || 'utf-8').decode(b); } catch { return new TextDecoder('utf-8').decode(b); } }, bin = s => Buffer.from(s, 'latin1');
const qp = s => bin(s.replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/gi, (_m, h) => String.fromCharCode(parseInt(h, 16))));
const word = s => String(s || '').replace(/\?=\s+=\?/g, '?==?').replace(/=\?([^?]+)\?([BQ])\?([^?]*)\?=/gi, (_m, cs, e, t) => dec(/b/i.test(e) ? Buffer.from(t, 'base64') : qp(t.replace(/_/g, ' ')), cs.split('*')[0])).replace(/\s+/g, ' ').trim();
function heads(s) { const h = {}; for (const l of s.replace(/\r?\n[ \t]+/g, ' ').split(/\r?\n/)) { const i = l.indexOf(':'); if (i > 0) { const k = l.slice(0, i).toLowerCase(); h[k] ??= l.slice(i + 1).trim(); } } return h; }
const utf = s => { const b = bin(s); try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { return s; } };
const cut = s => { const m = /\r?\n\r?\n/.exec(s); return m ? [s.slice(0, m.index), s.slice(m.index + m[0].length)] : [s, '']; };
const plain = h => h.replace(/<(script|style|head)[\s\S]*?<\/\1>/gi, ' ').replace(/<br\s*\/?>|<\/(?:p|div|tr|li|h\d)>/gi, '\n').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/gi, ' ').replace(/&amp;/gi, '&').replace(/&lt;/gi, '<').replace(/&gt;/gi, '>').replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'").replace(/&pound;/gi, '\u00a3').replace(/&#(\d+);/g, (_m, n) => String.fromCodePoint(Math.min(+n, 0x10ffff)));
function body(raw, deep = 0) {
  const [H, B] = cut(raw), h = heads(H), ct = h['content-type'] || 'text/plain', bd = /boundary="?([^";]+)"?/i.exec(ct);
  if (/^multipart\//i.test(ct) && bd && deep < 6) { const p = B.split('--' + bd[1]).slice(1).filter(x => !x.startsWith('--')).map(x => body(x.replace(/^\r?\n/, ''), deep + 1)).filter(Boolean); return p.find(x => x.kind === 'plain' && x.text.trim()) || p.find(x => x.text.trim()) || null; }
  if (/attachment/i.test(h['content-disposition'] || '') || !/^text\//i.test(ct)) return null; const e = (h['content-transfer-encoding'] || '').toLowerCase(), cs = /charset="?([\w-]+)"?/i.exec(ct)?.[1], t = dec(e.includes('base64') ? Buffer.from(B, 'base64') : e.includes('quoted') ? qp(B) : bin(B), cs), html = /^text\/html/i.test(ct); return { kind: html ? 'html' : 'plain', text: html ? plain(t) : t };
}
class Mail {
  constructor(roots = []) { this.roots = roots.filter(Boolean); this.last = []; }
  /** Every account's inbox */
  boxes() { const out = [], ls = d => { try { return fs.readdirSync(d, { withFileTypes: true }); } catch { return []; } }; for (const r of this.roots) for (const p of ls(r)) if (p.isDirectory()) for (const k of ['ImapMail', 'Mail']) for (const a of ls(path.join(r, p.name, k))) if (a.isDirectory()) for (const f of ls(path.join(r, p.name, k, a.name))) if (f.isFile() && /^inbox$/i.test(f.name)) out.push(path.join(r, p.name, k, a.name, f.name)); return out; }
  get there() { return this.boxes().length > 0; }
  /** The newest emails, newest first. Big inboxes are read from the end only. */
  async latest({ max = 40, since = 0, most = 32 * 2 ** 20 } = {}) {
    const all = [], ids = new Set(); for (const f of this.boxes()) try {
      const h = await fs.promises.open(f, 'r'); try { const { size } = await h.stat(); let n = Math.min(size, 3 * 2 ** 20), l = []; for (;;) { const b = Buffer.alloc(n); await h.read(b, 0, n, size - n); const s = b.toString('latin1'), at = [...s.matchAll(/(?:^|\n)From [^\n]*\n/g)].map(m => m.index + m[0].length); l = at.map((a, i) => { const e = i + 1 < at.length ? s.lastIndexOf('\nFrom ', at[i + 1]) : s.length; return s.slice(a, e); }); const live = l.filter(r => !(parseInt(heads(cut(r)[0])['x-mozilla-status'] || '0', 16) & 8)); if (live.length < max && n < size && n < most) { n = Math.min(size, n * 3, most); continue; } l = live; break; } for (const raw of l.slice(-max * 2)) { const H = heads(cut(raw)[0]), st = parseInt(H['x-mozilla-status'] || '0', 16); if (!H.from) continue; const id = H['message-id'] || raw.slice(0, 200), at = +new Date(H.date || 0) || 0; if (ids.has(id) || at < since) continue; ids.add(id); const from = word(utf(H.from)), nm = from.replace(/<[^>]*>/, '').replace(/^["'\s]+|["'\s]+$/g, '') || from.replace(/[<>]/g, ''); all.push({ from: nm.slice(0, 80), mail: (/<([^>]+)>/.exec(from) || [, from])[1].toLowerCase(), subject: (word(utf(H.subject)) || 'No subject').slice(0, 160), at, seen: !!(st & 1), bulk: !!(H['list-unsubscribe'] || /bulk|list/i.test(H.precedence || '')), raw }); } } finally { await h.close(); }
    } catch { /* this inbox could not be read */ } return all.sort((a, b) => b.at - a.at).slice(0, max);
  }
  text(m, n = 5000) { const b = body(m.raw); return (b?.text || '').replace(/[ \t\u00a0\u200b\u200c\u034f\u00ad]+/g, ' ').replace(/\s*\n\s*\n\s*/g, '\n\n').trim().slice(0, n); }
}
/** What is asked about the emails, or null */
function asks(q, recent) {
  if (/\b(?:what|when|why) did (?:i|we|you)\b|\b(?:if i (?:say|ask|tell)|when i (?:say|ask|tell)|from now on|in future|how you (?:answer|reply|handle|format))\b/.test(q)) return null;
  const M = /\b(?:e-?mails?|inbox|mail(?:box)?)\b/, EXP = /\b(?:expand|more details?|full details?|in detail|bullet points?|elaborate)\b/, N = { first: 1, '1st': 1, top: 1, latest: 1, newest: 1, last: 1, second: 2, '2nd': 2, third: 3, '3rd': 3, fourth: 4, '4th': 4, fifth: 5 }, o = q.match(/\b(first|1st|top|latest|newest|last|second|2nd|third|3rd|fourth|4th|fifth)\b/) || q.match(/\bnumber (\d)\b/), num = o ? N[o[1]] || +o[1] : null;
  if (!M.test(q)) {
    if (!recent) return null;
    if (/\bmark\b.*\b(?:read|red|unread|seen|unseen|spam|junk)\b/.test(q) || /\b(?:archive|unsubscribe)\s+(?:it|them|both|those|these|that|this|all)\b/.test(q)) return { op: 'change' };
    if (/^(?:reply|respond|forward)\b/.test(q) && /\b(?:it|them|both|those|these|that|this|one|first|second|third|latest|last)\b/.test(q)) return { op: 'send' };
    if (EXP.test(q) && (num || /\b(?:it|that|this|that one|this one|on that|on it)\b|^expand\b/.test(q))) return { op: 'read', n: num || 0, style: 'expand' };
    return num && /^(?:read|open|show|what(?:'s| is| does)|tell me|summari[sz]e|sum up)\b/.test(q) && (/\b(?:one|say|about|\d)\b/.test(q) || /^(?:read|summari[sz]e|sum up) (?:the )?(?:first|1st|top|latest|newest|last|second|2nd|third|3rd|fourth|4th|fifth)$/.test(q)) ? { op: 'read', n: num, style: 'short' } : null;
  }
  if (/^(?:add|put|set|create|make|note|schedule|remember)\b/.test(q)) return null; if (/^(?:what|who|how|why) (?:is|are|do|does) (?:an? )?(?:e-?mails?|mail)\b(?! from)/.test(q)) return null; if (/^how (?:to|do i|can i|could i|should i)\b/.test(q)) return null; if (/\b(?:send|reply|forward|answer)\b/.test(q) && !/^(?:did|has|have)\b/.test(q)) return { op: 'send' }; if (/\b(?:delete|remove|move|archive|unsubscribe|clean up|mark)\b/.test(q)) return { op: 'change' }; if (/\b(?:write|draft|address|remind|open (?:my |the )?(?:e-?mails?|mail|inbox)$)\b/.test(q)) return null;
  const who = (q.match(/\bfrom (?!today|yesterday|this|last|the last)(?:the )?([\p{L}\p{N}' .&-]{2,40}?)(?= say| about| today| yesterday| this| please|[?.,]|$)/u) || [])[1] || null, days = /\btoday\b/.test(q) ? 1 : /\byesterday\b/.test(q) ? 2 : /\bweek\b/.test(q) ? 7 : null;
  if (EXP.test(q) && (num || who || /\b(?:that|this|the) e-?mail\b/.test(q))) return { op: 'read', n: num || 0, who, style: 'expand' };
  if (/\b(?:read|what (?:does|did)|say|says|summari[sz]e|sum up)\b/.test(q) && (num || who) && !/\bemails\b/.test(q)) return { op: 'read', n: num || 1, who, style: EXP.test(q) ? 'expand' : 'short' }; if (/\b(?:important|urgent|need|matter|should i|worth)\b/.test(q)) return { op: 'important', days };
  return /\b(?:any|do i|have i|what|check|show|read|list|find(?! out)|search|new|latest|last|recent|look(?:ing)?|how (?:many|are|is)|tell|get|got|unread)\b/.test(q) ? { op: 'list', who, days } : null;
}
module.exports = { Mail, asks, word, body };
