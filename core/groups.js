'use strict';
// "Organize my emails": the emails of the last days, put into groups in a list. Plain rules, no AI.
// It only makes a list. Nothing in Thunderbird is moved, marked or deleted.
const { sort } = require('./evening');
const NAMES = ['Suspicious', 'Bills and money', 'Appointments', 'Work', 'Family and friends', 'Shopping and deliveries', 'Travel', 'Projects and coding', 'Newsletters and offers', 'Everything else'];
const CODING = /(?:^|\.)(?:github|gitlab|bitbucket|npmjs|vercel|netlify|cloudflare|stackoverflow|docker|laravel|atlassian|sentry|digitalocean|heroku|jetbrains)\.(?:com|org|io|net)$/;
const WEBMAIL = /^(?:gmail|googlemail|yahoo|hotmail|outlook|live|aol|icloud|me|protonmail|proton|gmx|msn)\.(?:com|co\.uk|me|net|de|pl)$|^(?:wp|o2|onet|interia)\.pl$/;
const ROBOT = /^(?:no[-_.]?reply|do[-_.]?not[-_.]?reply|news(?:letter)?|info|support|notifications?|alerts?|service|mailer|updates?|marketing|hello|team|contact|offers?|promo|help|admin|account|security)\b/;
const SALE = /\b(?:\d{1,2} ?% off|sale|deals?|discounts?|voucher|coupon|offers?|save (?:up to )?[\u00a3$\u20ac]?\d+|promo|free delivery|black friday|win a|new in|shop now|flights? from|hotels? from|gift ideas)\b/;
// The first group that fits wins, so a flight comes before an appointment and an invoice before a parcel
const RULES = [
  ['Travel', /\b(?:boarding pass|itinerary|e-?tickets?|train tickets?|flights?|airport|check-?in (?:is )?(?:now )?open|hotel|your trip|car hire)\b/],
  ['Bills and money', /\b(?:invoices?|bills?(?!'s)|statements?|payments?|direct debit|overdue|receipts?|balance due|council tax|tax|hmrc|payslip|refund|standing order|(?:policy|renewal) premium|insurance|mortgage|amount due|faktura|rachunek|p\u0142atno\u015b(?:\u0107|ci))(?![\p{L}\p{N}])/u],
  ['Shopping and deliveries', /\b(?:your order|order (?:confirmed|confirmation|received|number|no|#)|orders? #?\d+|dispatched|shipped|out for delivery|(?:been|was) delivered|delivery|parcels?|package|tracking|ready (?:to collect|for collection)|przesy\u0142ka|paczka|zam\u00f3wienie)(?![\p{L}])/u],
  ['Appointments', /\b(?:appointments?|bookings?|reservations?|reserved|dentist|doctor|surgery|check-?up|your visit|vaccination|eye test|invitation|wizyta)\b/],
  ['Projects and coding', /\b(?:pull request|merge request|build (?:failed|passed|succeeded)|deploy(?:ed|ment)?|repository|commit|npm)\b/],
  ['Work', /\b(?:meetings?|interview|rota|shifts?|timesheet|contract|deadline|agenda|minutes of|payroll|annual leave|colleagues?|vacancy|job application|your application)\b/]
];
/** The group of one email. bulk = it was sent to many people */
function groupOf(m, bulk = !!m.bulk) {
  const s = ` ${String(m.subject || '').toLowerCase().replace(/[\u2019]/g, "'")} `, a = String(m.mail || '').toLowerCase(), dom = a.split('@').pop() || '', who = a.split('@')[0];
  const g = (RULES.find(([, r]) => r.test(s)) || [])[0];
  if (CODING.test(dom)) {
    if (bulk && SALE.test(s)) return 'Newsletters and offers';
    if (g === 'Bills and money' && !/\[[^\]\s]+\/[^\]\s]+\]|^(?:re|fwd):/.test(s.trim())) return g;
    return 'Projects and coding';
  }
  if (bulk) return g && !['Work', 'Projects and coding'].includes(g) && !SALE.test(s) ? g : 'Newsletters and offers';
  return g || (WEBMAIL.test(dom) && !ROBOT.test(who) ? 'Family and friends' : 'Everything else');
}
/** All emails in their groups, in a fixed order, newest first in each. Groups with nothing in them are left out. */
function groups(mails, { now = new Date() } = {}) {
  const s = sort(mails, { now, since: 0 }), adverts = new Set(s.adverts), out = new Map(NAMES.map(n => [n, []]));
  out.get('Suspicious').push(...s.suspicious); for (const m of [...s.adverts, ...s.rest]) out.get(groupOf(m, adverts.has(m) || !!m.bulk)).push(m);
  return [...out].filter(([, l]) => l.length).map(([name, l]) => ({ name, list: l.sort((a, b) => (b.at || 0) - (a.at || 0)) }));
}
const senders = l => { const n = [...new Set(l.map(m => m.from || m.mail || 'Unknown'))]; return n.slice(0, 3).join(', ') + (n.length > 3 ? ` and ${n.length - 3} more` : ''); };
/** The list of groups, as he says it */
function tell(gs, days) {
  const n = gs.reduce((a, g) => a + g.list.length, 0), when = days === 1 ? 'today' : days ? `the last ${days} days` : 'late';
  return `${n === 1 ? 'One email' : `${n} emails`} of ${when}, in ${gs.length === 1 ? 'one group' : `${gs.length} groups`}, {sir}. I only made a list, nothing was moved.\n${gs.map(g => `${g.name}, ${g.list.length}: ${senders(g.list)}`).join('\n')}`;
}
// Short names for a group: "show me the bills", "what is in work"
const KEYS = [['Suspicious', 'suspicious|scams?|phishing|dangerous'], ['Bills and money', 'bills?(?: and money)?|money|invoices?|payments?'], ['Appointments', 'appointments?|bookings?'], ['Work', 'work'], ['Family and friends', 'family(?: and friends)?|friends(?: and family)?|personal'], ['Shopping and deliveries', 'shopping(?: and deliveries)?|deliver(?:y|ies)|orders?|parcels?'], ['Travel', 'travel|trips?'], ['Projects and coding', 'projects?(?: and coding)?|coding'], ['Newsletters and offers', 'newsletters?(?: and offers)?|offers?|adverts?|ads'], ['Everything else', 'everything else|other (?:group|e-?mails?)']];
const M = '(?:e-?mails?|inbox|mail(?:box)?)', MY = '(?:(?:all (?:of )?)?(?:my|the|these|those|today\'?s|yesterday\'?s|this week\'?s) )?(?:(?:new|latest|recent|unread) )?', SORT = '(?:organi[sz]e|sort(?: out| through)?|group|categori[sz]e|arrange|tidy(?: up)?)', WHEN = '(?: (?:(?:of|from|for) )?(?:today|yesterday|this week|the (?:last|past) (?:week|\\d{1,2} days)))?', INTO = '(?: (?:in|into|by|to) (?:different )?(?:groups?|categor(?:y|ies)|folders?|types?|kinds?|topics?|a list))?';
const ALL = new RegExp(`^(?:help me )?(?:${SORT} ${MY}${M}${WHEN}${INTO}${WHEN}|(?:put|show(?: me)?|list|give me|split|divide) ${MY}${M}${WHEN} (?:in|into|by|as) (?:different )?(?:groups?|categor(?:y|ies)|types?|kinds?|topics?)${WHEN}|(?:show(?: me)?|what are) (?:my|the) ${M} (?:groups?|categories))$`);
const ONE = KEYS.map(([name, k]) => [name, new RegExp(`^(?:(?:(?:show|open|read|list|check)(?: me)?|what(?:'s| is| are)(?: there)? (?:in|under)|(?:what|how) about) )?(?:the |my )?(?:${k})(?: (?:group|ones?|${M}))?$`)]);
/** { op: 'groups', days } or { op: 'group', name }, or null. recent = he showed the groups a moment ago */
function ask(q, recent = false) {
  q = String(q || '').toLowerCase().replace(/[\u2019]/g, "'").replace(/[.!?,]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^(?:(?:okay|ok|so|now|and|please|alfred|hey|can you|could you|i want you to|i need you to|i'd like you to) )+/, '').replace(/(?: (?:please|now|for me|again|thanks|thank you))+$/, '');
  if (ALL.test(q)) { const d = q.match(/\b(\d{1,2}) days\b/); return { op: 'groups', days: /\btoday/.test(q) ? 1 : /\byesterday/.test(q) ? 2 : d ? Math.max(1, Math.min(30, +d[1])) : /\bweek/.test(q) ? 7 : null }; }
  if (!recent) return null; if (/^(?:show(?: me)?|open|list|what are|go back to|back to) (?:the |all )?(?:the )?(?:groups|categories)(?: again)?$/.test(q)) return { op: 'groups', days: null, back: true };
  const g = ONE.find(([, r]) => r.test(q)); return g && !(g[0] === 'Appointments' && /\b(?:my|show|open|list|check|read)\b/.test(q) && !new RegExp(`\\b(?:group|ones?|${M})\\b`).test(q)) ? { op: 'group', name: g[0] } : null; // calendar requests stay on the calendar
}
module.exports = { NAMES, groupOf, groups, tell, ask };
