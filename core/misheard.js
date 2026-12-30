'use strict';
// Words the hearing often mixes up: "summer eyes the pee dee eff" is "summarise the pdf". Only tried when nothing understood the sentence,
// and only for things that do no harm: showing, reading, practising, and events that he asks about before he saves them.
const W = [
  // files
  ['summary', '(?<=\\b(?:quick|short|brief) )summer eyes'], ['summarise', 'summer eyes?|summer rise|summary eyes|some a ?rise|some ari[sz]e|sum a ?rise|sum ari[sz]e|(?:some|sum) of (?:rice|rise|eyes)|summer ice'], ['summary', '(?<=\\b(?:quick|short|a|the|brief) )summer eyes|summer eyes(?= of)|summer re|some a re'], ['document', 'dock (?:you|u) m(?:[ae]nt|eant)|doc you m[ae]nt|dock (?:human|men)'], ['documents', 'dock (?:you|u) m[ae]nts'], ['contract', 'con track|contact(?= p?df| file)'], ['invoice', 'in voice|in boys'], ['spreadsheet', '(?:bread|spread|spred) ?(?:sheet|seat|shit)'], ['pdf', 'pee dee eff|p d f|pdf\'s|pd f|p\\.d\\.f\\.?'], ['desktop', 'desk top|(?<=on )this top'], ['downloads', 'down loads|town loads'], ['download', 'down load|town load'], ['folder', 'fold her|(?<=\\b(?:work|bills?|documents|download|my|the|this|that) )older'], ['report', 're port|rapport'], ['quote', 'goats?|coat(?= (?:file|pdf|document))'], ['file', 'piles?|fails?|vial|veil|fire(?= about| from)'], ['tax', 'tacks|tags'],
  // inside a file
  ['paragraph', 'pair a graph|para graph|pear a graph'], ['page', 'cage'], ['section', 'second(?= (?:about|on|of|says?|mention)| ?$)'], ['mention', 'mansion'], ['mentioned', 'mansioned'], ['deadline', 'dead lion|dad line|dead lime'], ['number', 'lumber'], ['clause', 'claws'], ['fees', 'freeze'], ['price', 'prize'],
  // Korean
  ['korean', 'career in|carrier in|core ian|curry in|koreans|chorean|korea an|corian|careen'], ['practice', 'track this|practis|prac tis'], ['lesson', 'listen|less on'], ['streak', 'steak|street|strict(?: count)?|strike'], ['level', 'label|lever'], ['harder', 'harbou?r|heart her|hard her'], ['easier', '(?:is|east|easy) here|easter'], ['vocabulary', 'vocal blurry|vocab berry|vocab bury'], ['words', 'worlds'], ['quiz', 'squeeze'],
  // habits
  ['habits', 'rabbits?|have its?|have it\'s|hobbits'], ['patterns', 'patents|lanterns'], ['pattern', 'patent|lantern'], ['routines', 'row teens|root tins|row tins|rue teens'], ['routine', 'row teen|root in'], ['noticing', 'no testing|note is ing|know testing'], ['noticed', 'no test(?:ed)?|note this(?:ed)?|note is'], ['watching', 'washing'], ['tracking', 'trucking|trekking|track in'], ['forget', '(?:four|for) get'], ['memory', 'memo re'],
  // the pop-up
  ['pop-up', '(?:pup|pop|pub|top|pap|pope) (?:up|app|op|ap)'], ['calendar', 'call(?: |-)?(?:under|ender|and her|and there)|colander|colinder|calender'], ['emails', '(?:e|he|she) (?:males|mails)'], ['email', '(?:e|he) (?:male|mail)'], ['side by side', '(?:sight|side|site) by (?:sight|side|site)|side besides?'], ['time line', '(?:time|tie|thyme|dime) (?:lime|line|mine|lane|dine)'], ['one at a time', '(?:one|won) at a (?:dime|time|tie)'], ['off', 'of(?= (?:that|the|my|for (?:today|now)|please)|$)'], ['back on', 'back own'], ['layout', 'late out|lay out'],
  // how he comes and goes
  ['disappear', 'this appear|the spear|dis a pier|this a pier|dis up here|disappoint'], ['appear', 'a pier|a pear|up here'], ['entrance', 'in trance|and trance'], ['exit', 'egg sit|eggs it|exits'], ['whirlpool', '(?:world|wool|whirl|word) ?(?:pool|pull)'], ['television', 'tell a vision|tele vision'], ['sparks', 'parks'], ['sand', 'send|sound'], ['wind', 'win'], ['fade', 'fate|paid|fed'], ['stars', 'stairs|starts'], ['rain', 'reign|ray in'], ['ripple', 'triple|rip all'], ['flower', 'floor|flour'], ['clock hand', 'clock (?:and|end)'], ['show up', 'sew up|so up'],
  // events
  ['appointment', '(?:a )?point m[ae]nt|appoint m[ie]nt'], ['meeting', '(?:meat|meet) (?:in|ing)'], ['schedule', 'shed (?:you|u) (?:all|will)|sketch all|sked you all'], ['haircut', 'hair cat|here cut|hair cot'], ['dentist', 'dent is(?:t)?|ten test'], ['plumber', 'plum bear|plum her'], ['dinner', 'thinner'], ['visit', 'vis it']
].map(([w, x]) => [w, new RegExp(`(?<![\\w'-])(?:${x})(?![\\w'-])`, 'gi')]);
/** The days, right away: nobody has a "thirst day" */
const days = t => {
  let s = t.replace(/\b(to|you|yourself|can|and) this appear\b/gi, '$1 disappear').replace(/\b(?:twos|choose|chews|two's|juice) ?day\b/gi, 'Tuesday').replace(/\b(?:thirst|first(?=day)) ?day\b/gi, 'Thursday').replace(/\b(?:fry|fly) ?day\b/gi, 'Friday').replace(/\b(?:wends|when's|wins) ?day\b/gi, 'Wednesday').replace(/\b(?:satire|sat her) day\b/gi, 'Saturday').replace(/\bmoan day\b/gi, 'Monday').replace(/\bto marrow\b/gi, 'tomorrow').replace(/\b(on|to|in|into) (my|the) (?:colander|call under|calender|call ender)\b/gi, '$1 $2 calendar');
  if (!/\b(?:file|files|folder|folders|pdf|zip|app|apps|program|model|update|video|song|music|game|photo|image|document|installer|drive)\b/i.test(s)) {
    s = s.replace(/\bdownload(?=\s+(?:today|tomorrow|yesterday|(?:on\s+)?(?:mon|tues|wednes|thurs|fri|satur|sun)day)\b)/gi, 'delete');
  }
  return s;
};
/** "show me show me the ..." and "the fade one, no wait, the sand one" */
function straight(t) {
  let s = t.replace(/^((?:[\w']+ ){1,3})\1+/i, '$1'); const m = s.match(/^(.*?\b(?:the|my|that|a|this|it|in|with|about|on)\b.*?),? (?:no|sorry|i mean|actually)(?:,? (?:no|wait|sorry|i mean))*,? ((?:the|my|that|a|this)\b.*)$/i);
  if (m) { const head = m[1].replace(/\b(?:the|my|that|a|this|it)\b[^]*$/i, ''), v = head.trim() ? head : ''; s = `${v}${m[2]}`; } return s.replace(/^(?:wait|before you go|hold on)[, ]+(?=\S+ \S)/i, '').replace(/^before you go,? /i, '').replace(/ (?:because|so|and|but)$/i, '');
}
const swap = t => { for (const [w, x] of W) t = t.replace(x, w); return t; };
/** Other ways the sentence may have been meant, the nearest first */
function tries(t) { const a = straight(t), b = swap(a).replace(/\bsummary off\b/i, 'summary of'), c = straight(swap(t)); return [...new Set([a, b, c])].filter(x => x && x.toLowerCase() !== t.toLowerCase()); }
module.exports = { days, straight, swap, tries };
