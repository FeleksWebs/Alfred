'use strict';
// For the time being: when he fails at something or wrongly says no, he writes a short report by himself. To take him out: delete this file, its test, and the lines in main.js and talk.js with "checker".
const DAY = 864e5, MOST = 3;
/** Names of files, links and long numbers do not go into a report */
const mask = t => String(t || '').replace(/https?:\/\/\S+/gi, '(link)').replace(/[A-Za-z]:\\[^\n"]*/g, '(path)').replace(/[^\s"\u201c]+\.(?:pdf|docx?|xlsx?|pptx?|txt|csv|jpe?g|png|zip|mp[34])\b/gi, '(file)').replace(/\+?\d[\d ()-]{6,}\d/g, '(number)').replace(/\s+/g, ' ').trim().slice(0, 300);
const key = (kind, asked) => `${kind}:${mask(asked).toLowerCase().replace(/[^\p{L} ]/gu, '').split(' ').filter(w => w.length > 3).slice(0, 5).join(' ')}`;
class Checker {
  constructor(d = {}, now = () => Date.now()) { this.d = { on: true, sent: [], ...d }; if (!Array.isArray(this.d.sent)) this.d.sent = []; this.now = now; }
  /** -> the text of a report, or null: switched off, enough for today, or reported before */
  catch(kind, asked, answer, more = '') {
    const n = this.now(); this.d.sent = this.d.sent.filter(x => n - x.at < 7 * DAY); const k = key(kind, asked); if (!this.d.on || !String(asked).trim() || this.d.sent.some(x => x.k === k) || this.d.sent.filter(x => n - x.at < DAY).length >= MOST) return null;
    this.d.sent.push({ k, at: n }); return `What went wrong:\nWritten by the checker, not by the user. ${kind}\n\nThe chat:\nMe: ${mask(asked)}\nAlfred: ${mask(answer)}\n${more ? `\nMore: ${mask(more)}\n` : ''}`;
  }
}
/** "Switch the checker off" -> false, on -> true, or null */
function order(t) { const m = String(t).toLowerCase().match(/^(?:(?:please|alfred)[, ]+)*(?:turn|switch) (?:(on|off) (?:the |your )?checker|(?:the |your )?checker (on|off))\b/); return m ? (m[1] || m[2]) === 'on' : null; }
module.exports = { Checker, order, mask };
