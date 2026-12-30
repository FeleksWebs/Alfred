'use strict';
// "Erm, wait, what reminders do I, uh, have set?" -> the sentence without the sounds people make while they think
const SOUND = /(^|[\s,.!?])(?:u+[hm]+|e+r+m*|hmm+)(?=$|[\s,.!?])[,.]?/gi;
const LEAD = /^(?:(?:oh|wait|hey|ah|right|sorry|actually|by the way|never mind guessing|sorry to bother you|if you don't mind|just out of curiosity),\s*)+(?=\S+\s+\S+)/i, TAIL = /,\s*(?:just out of curiosity|if you don't mind|if you can|would you)([.!?]*)$/i;
function clean(raw) {
  const t = String(raw).replace(/^(?:hey |ok |okay )?(?:fred|al fred|elfred|alford|afred),\s+(?=\S)/i, ''); if (t.length > 400 || /["\u201c\n]/.test(t)) return t; // quoted or pasted text stays as it is
  let x = t.replace(SOUND, '$1').replace(/^[\s,.]+/, '').replace(/\s*,\s*,/g, ',').replace(/\s+/g, ' ').replace(/ ,/g, ',').trim(), was; do { was = x; x = x.replace(LEAD, '').replace(TAIL, '$1'); } while (x !== was);
  if (x.replace(/[^\p{L}\p{N}]/gu, '').length < 3) return t; return x === t ? t : x[0].toUpperCase() + x.slice(1);
}
module.exports = { clean };
