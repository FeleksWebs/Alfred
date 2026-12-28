'use strict';
// Turns number words into digits, so "in twenty five minutes" and "in 25 minutes" are the same.
const ONES = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
const TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const one = Object.keys(ONES).join('|'), ten = Object.keys(TENS).join('|');
const small = s => {
  let n = 0;
  for (const w of s.split(/[\s-]+/)) n += ONES[w] ?? TENS[w] ?? 0;
  return n;
};
const UNDER100 = `(?:(?:${ten})(?:[\\s-]+(?:one|two|three|four|five|six|seven|eight|nine))?|${one})`;
const BIG = new RegExp(`\\b(?:(${UNDER100}|a) thousand)?(?:\\s*(?:and )?(${UNDER100}|a) hundred)?(?:\\s*(?:and )?(${UNDER100}))?\\b`, 'gi');
function digits(text) {
  return text.replace(BIG, (m, th, hu, un) => {
    if (!m.trim() || !(th || hu || un)) return m;
    const v = x => x ? (/^a$/i.test(x) ? 1 : small(x.toLowerCase())) : 0;
    const lead = m.match(th || hu ? /^\s*/ : /^\s*(?:and )?/i)[0]; // "five and two" stays two numbers
    return lead + String(v(th) * 1000 + v(hu) * 100 + v(un));
  });
}
// How speech recognition writes times: "at 1810", "at 18.10", "at 18 10", "6.10 pm", "6:10 p.m"
// Only when what follows shows that it is a time: "about 300 things" and "for 2027" are not.
const AFTER = String.raw`(?=$|[,.;!?](?!\d)|\s+(?:for|to|on|every|each|tomorrow|today|tonight|this|next|in the|and|so|but|with|about|please|instead|remind|i|it|mon|tue|wed|thu|fri|sat|sun)\w*\b)`;
const times = t => t.replace(/(\d)\s*([ap])\.\s?m\b\.?/gi, '$1$2m').replace(/\b(\d{1,2})[. ]([0-5]\d)\s*([ap]m)\b/gi, '$1:$2$3')
  .replace(new RegExp(`\\b(at|for|by|around) ([01]?\\d|2[0-3])([. ]?)([0-5]\\d)${AFTER}`, 'gi'), (m, w, h, gap, mi) => !gap && (h.length < 2 && /for/i.test(w) || /^(?:for|by)$/i.test(w) && /^(?:19|20)/.test(h + mi)) ? m : `${w} ${h}:${mi}`);
module.exports = { digits, times };
