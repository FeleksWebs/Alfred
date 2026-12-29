'use strict';
// What writing and changing events have in common: dates and lines of a calendar file, and copies of it before a change.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const p2 = n => String(n).padStart(2, '0');
const cap = s => s ? s[0].toUpperCase() + s.slice(1) : '';
/** Removes spoken filler and politeness from the start and end of a sentence. */
function stripPolite(raw) {
  let t = String(raw || '').trim().replace(/[\u2018\u2019]/g, "'").replace(/[.!?]+$/, '').trim(), was;
  do {
    was = t;
    t = t.replace(/^(?:(?:hey|hi|oh|listen|like)(?=,)|(?:hey|hi)(?=\s+(?:can|could|would|will) you)|(?:hey |ok |okay )?alfred|no,?\s+i (?:mean|meant)|i (?:mean|meant)|sorry|actually|well|u[mh]+|erm|so|and|then|now|okay|ok|please|(?:can|could|would|will|may|shall)\s+(?:you|we|i)(?:\s+please)?|i(?:'d| would) like(?:\s+you)?(?:\s+to)?|i (?:want|need)(?:\s+you)?(?:\s+to)?|let'?s|let us)[,.!]?\s+(?=\S)/i, '');
  } while (t !== was);
  do {
    was = t;
    if (t.split(/\s+/).length > 2) t = t.replace(/,?\s+(?:please|for me|real quick|quickly|right now|if you can|will you|would you|thank you|thanks|okay|ok|alfred)$/i, '');
  } while (t !== was);
  return t.trim();
}
const escIcs = s => String(s || '').replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/;/g, '\\;').replace(/,/g, '\\,');
const fmtDate = d => `${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}`;
const fmtUtc = d => `${d.getUTCFullYear()}${p2(d.getUTCMonth() + 1)}${p2(d.getUTCDate())}T${p2(d.getUTCHours())}${p2(d.getUTCMinutes())}${p2(d.getUTCSeconds())}Z`;
/** Folds an iCalendar line to at most 75 UTF-8 bytes without splitting code points. */
function fold(line, eol) {
  if (Buffer.byteLength(line, 'utf8') <= 75) return line;
  const out = [];
  let cur = '', bytes = 0;
  for (const ch of line) {
    const n = Buffer.byteLength(ch, 'utf8');
    if (bytes + n > 75 && cur) {
      out.push(cur);
      cur = ' ' + ch;
      bytes = 1 + n;
    } else {
      cur += ch;
      bytes += n;
    }
  }
  if (cur) out.push(cur);
  return out.join(eol);
}
function makeBackup(file, backupDir, now) {
  const dir = backupDir || path.join(path.dirname(file), 'backup');
  fs.mkdirSync(dir, { recursive: true });
  const name = `${path.basename(file)}.${fmtUtc(now)}-${crypto.randomBytes(3).toString('hex')}.bak`;
  const dest = path.join(dir, name);
  fs.copyFileSync(file, dest);
  return dest;
}
function restoreBackup(file, backup) {
  const tmp = path.join(path.dirname(file), `.${path.basename(file)}.restore.${crypto.randomBytes(4).toString('hex')}.tmp`);
  try {
    fs.copyFileSync(backup, tmp);
    fs.renameSync(tmp, file);
  } catch {
    try { if (fs.existsSync(tmp)) fs.unlinkSync(tmp); } catch { /* ignore */ }
    fs.copyFileSync(backup, file);
  }
}
const fmtLocal = d => `${fmtDate(d)}T${p2(d.getHours())}${p2(d.getMinutes())}${p2(d.getSeconds())}`;
module.exports = { p2, cap, stripPolite, escIcs, fmtDate, fmtUtc, fold, makeBackup, restoreBackup, fmtLocal };
