'use strict';
// At first he asks whether he understood. For each kind of request he slowly stops asking: he learns from every yes, no and undo.
// The yes before closing, deleting, the calendar, sending and buying is about safety, not about understanding. That one never goes away.
const KINDS = [['monitors', /^go to (?:the |screen|monitor)/i], ['windows', /^put .+ (?:on (?:the|screen|monitor)|side by side)\b/i], ['music', /^(?:play|pause|resume|next|previous|turn the volume|mute)\b/i], ['files', /^(?:open the (?:first|second|third|folder)|find|summari[sz]e)\b/i], ['programs', /^open\b/i], ['reminders', /^(?:remind me|set a timer|add \d+ minutes? to the timer)\b/i], ['lists', /^(?:add .+ to (?:my list|the shopping list)|put .+ on my list|tick off)\b/i], ['hiding', /^(?:go away|stop walking)\b/i]];
const SAFE = /\b(?:close|quit|exit|delete|remove|erase|clear|empty|cancel|calendar|send|email|share|ask (?:the|gemini|claude)|(?:un)?install|buy|pay|order|rename|move the reminder|shut|restart|reboot|sleep|hibernate|lock|log out|sign out|call the)\b/i;
const NAME = { monitors: 'monitors', windows: 'windows', music: 'music', files: 'files', programs: 'opening programs', reminders: 'reminders', lists: 'your lists', hiding: 'coming and going' };
/** Which kind of request is this command? null when it always needs a yes, or when it is several in one */
const kind = c => { const t = String(c).trim(); return SAFE.test(t) || /,|;|\bthen\b/i.test(t) || / and /i.test(t) && !/^put (?:(?! and ).)+ and (?:(?! and ).)+ side by side$/i.test(t) ? null : KINDS.find(k => k[1].test(t))?.[0] || null; };
const TOPIC = [['monitors', /monitors?|screens?/], ['windows', /windows?/], ['music', /music|songs?|volume/], ['files', /files?|documents?/], ['programs', /programs?|apps?/], ['reminders', /reminders?|timers?/], ['lists', /lists?/]];
class Trust {
  constructor(store) { this.store = store; this.d = store.load('trust', { k: {} }); this.d.k ||= {}; }
  save() { this.store.save('trust', this.d); }
  get(k) { return this.d.k[k] ||= { row: 0, yes: 0, no: 0 }; }
  /** 1: ask first. 2: do it and say what was understood. 3: just do it */
  step(cmd) { const k = kind(cmd); if (!k) return 1; const r = this.d.k[k]?.row || 0; return r >= 10 ? 3 : r >= 5 ? 2 : 1; }
  yes(cmd) { const k = kind(cmd); if (!k) return; const x = this.get(k); x.row++; x.yes++; this.save(); }
  /** One mistake takes this kind one step back */
  no(cmd) { const k = kind(cmd); if (!k) return; const x = this.get(k); x.row = x.row >= 10 ? 5 : 0; x.no++; this.save(); }
  /** "You can stop asking", "check with me again", "how sure are you with my music?" -> what he says, or null */
  hear(t) {
    const q = String(t).toLowerCase().replace(/\u2019/g, "'").replace(/[.!?]+$/, '').replace(/^(?:(?:okay|ok|hey|alfred|please|so|and|well)[, ]+)+/, '').trim(); if (q.split(/\s+/).length > 14) return null;
    const about = TOPIC.find(x => x[1].test(q))?.[0], all = about ? [about] : KINDS.map(x => x[0]), of = about ? ` with ${NAME[about]}` : '';
    const T = '(?:my |the )?(?:monitors?|screens?|windows?|music|songs?|files?|documents?|programs?|apps?|reminders?|lists?)';
    if (new RegExp(`^(?:you can |you may |please )?stop asking(?: me)?(?: (?:(?:if|whether) you understood|what i mean|every time|all the time|(?:for|about|with) ${T}))?$|^(?:you )?(?:do not|don't) (?:have to|need to) (?:ask|check)(?: (?:me|with me))?(?: (?:(?:if|whether) you understood|every time|all the time|anymore|again|(?:for|about|with) ${T}))?$|^(?:do not|don't) ask (?:me )?(?:every time|all the time|(?:if|whether) you understood)(?: (?:for|about|with) ${T})?$`).test(q)) { for (const k of all) this.get(k).row = Math.max(10, this.get(k).row); this.save(); return `Very good, {sir}. I shall not ask whether I understood${of} any more. I still ask before I close, delete or send anything.`; }
    if (new RegExp(`^(?:please )?(?:check with me|ask me)(?: first)? again(?: (?:with|about|for) ${T})?$|^(?:start|begin) asking(?: me)?(?: first)?(?: again)?(?: (?:with|about|for) ${T})?$|^(?:check with me|ask me) (?:first|before)(?: (?:you do (?:it|anything|something)|(?:with|about|for) ${T}))?$`).test(q)) { for (const k of all) this.get(k).row = 0; this.save(); return `Very good, {sir}. I shall ask first again${about ? `, for ${NAME[about]}` : ''}.`; }
    if (new RegExp(`^how (?:sure|certain) are you (?:with|about) ${T}$|^how (?:sure|certain) are you(?: that you)? understand me$|^how well do you understand me$`).test(q)) { let y = 0, n = 0; for (const k of all) { const x = this.d.k[k]; y += x?.yes || 0; n += x?.no || 0; } const s = about ? this.step({ monitors: 'go to the left', windows: 'put x on screen 1', music: 'pause', files: 'find x', programs: 'open x', reminders: 'remind me', lists: 'tick off x' }[about]) : 0; return y + n ? `When I had to guess${of}, I was right ${y} out of ${y + n}, {sir}.${s ? ` ${['', 'So I still ask first.', 'So I do it, and tell you what I understood.', 'So I simply do it.'][s]}` : ''}` : `I cannot say yet, {sir}. I have not had to guess${of} so far.`; }
    return null;
  }
}
module.exports = { Trust, kind };
