'use strict';
// Evening email list: plain rules to sort today's emails, speak a short summary,
// decide when it is due, and understand spoken requests. No AI, read-only.
const { parseWhen, clock, iso, midnight } = require('./dates');
const { digits, times } = require('./words');

const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const num = (n, cap = false) => { const w = n >= 0 && n <= 12 ? WORDS[n] : String(n); return cap ? w[0].toUpperCase() + w.slice(1) : w; };
const REF = new Date(2026, 0, 1, 12, 0); // fixed noon reference so ask() is always deterministic

// Minimal RFC 822 / MIME helpers so core/mail.js does not need to change.
const cut = s => { const m = /\r?\n\r?\n/.exec(s); return m ? [s.slice(0, m.index), s.slice(m.index + m[0].length)] : [s, '']; };
const dec = (b, cs) => { try { return new TextDecoder(cs || 'utf-8').decode(b); } catch { return new TextDecoder('utf-8').decode(b); } };
const bin = s => Buffer.from(s, 'latin1');
const qp = s => bin(s.replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/gi, (_m, h) => String.fromCharCode(parseInt(h, 16))));
const unent = s => s.replace(/&nbsp;|&#160;/gi, ' ').replace(/&amp;/gi, '&').replace(/&lt;/gi, '<').replace(/&gt;/gi, '>').replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'").replace(/&#(\d+);/g, (_m, n) => String.fromCodePoint(Math.min(+n, 0x10ffff))).replace(/&#x([0-9a-f]+);/gi, (_m, n) => String.fromCodePoint(Math.min(parseInt(n, 16), 0x10ffff)));
const stripHtml = h => unent(h.replace(/<(script|style|head)[\s\S]*?<\/\1>/gi, ' ').replace(/<br\s*\/?>|<\/(?:p|div|tr|li|h\d)>/gi, '\n').replace(/<[^>]+>/g, ' '));

function heads(H) {
  const h = {};
  for (const l of H.replace(/\r?\n[ \t]+/g, ' ').split(/\r?\n/)) {
    const i = l.indexOf(':');
    if (i > 0) { const k = l.slice(0, i).toLowerCase(); h[k] ??= l.slice(i + 1).trim(); }
  }
  return h;
}

function parts(raw, deep = 0) {
  if (!raw) return { plain: '', html: '' };
  const [H, B] = cut(raw), h = heads(H), ct = h['content-type'] || 'text/plain', bd = /boundary="?([^";\r\n]+)"?/i.exec(ct);
  if (/^multipart\//i.test(ct) && bd && deep < 6) {
    let plain = '', html = '';
    for (const x of B.split('--' + bd[1]).slice(1)) {
      if (x.startsWith('--')) continue;
      const p = parts(x.replace(/^\r?\n/, ''), deep + 1);
      if (!plain && p.plain) plain = p.plain;
      if (!html && p.html) html = p.html;
    }
    return { plain, html };
  }
  if (/attachment/i.test(h['content-disposition'] || '') || !/^text\//i.test(ct)) return { plain: '', html: '' };
  const e = (h['content-transfer-encoding'] || '').toLowerCase(), cs = /charset="?([\w-]+)"?/i.exec(ct)?.[1];
  const buf = e.includes('base64') ? Buffer.from(B.replace(/\s+/g, ''), 'base64') : e.includes('quoted') ? qp(B) : bin(B);
  const t = dec(buf, cs);
  return /^text\/html/i.test(ct) ? { plain: '', html: t } : { plain: t, html: '' };
}

const MULTI_TLD = /(?:^|\.)(?:co|org|gov|ac|net|com|edu|me|ltd|plc)\.[a-z]{2}$/;
const COMMON_TLD = /\.(?:com|net|org|gov|edu|io|co|uk|eu|de|fr|pl|nl|ie|us|ca|au|nz|info|biz|me|app|dev|online|shop|xyz|top|site|club|bank|pay)$/i;
const FILE_EXT = /\.(?:pdf|docx?|xlsx?|pptx?|png|jpe?g|gif|webp|svg|zip|rar|7z|txt|csv|html?|php|asp|aspx|jsp|exe|msi|mp[34]|wav)$/i;

function baseDomain(host) {
  const h = String(host || '').toLowerCase().replace(/^www\./, '').replace(/\.$/, '');
  const p = h.split('.').filter(Boolean);
  if (p.length < 2) return h;
  return p.slice(MULTI_TLD.test(h) && p.length >= 3 ? -3 : -2).join('.');
}

// Known banks, parcel couriers, tax offices and payment services: [name, fromRx, subjRx, allowedDomains, mimicKey]
const BRANDS = [
  ['Barclays', /\bbarclays?\b|\bbarclaycard\b/i, /\bbarclays?\b|\bbarclaycard\b/i, ['barclays.co.uk', 'barclays.com', 'barclaycard.co.uk', 'barclaycard.com'], 'barclay'],
  ['HSBC', /\bhsbc\b/i, /\bhsbc\b/i, ['hsbc.co.uk', 'hsbc.com'], 'hsbc'],
  ['Lloyds', /\blloyds(?:\s+bank)?\b/i, /\blloyds\s+bank\b|^lloyds\s*:/i, ['lloydsbank.co.uk', 'lloydsbank.com', 'lloydsbankinggroup.com'], 'lloyds'],
  ['NatWest', /\bnatwest\b/i, /\bnatwest\b/i, ['natwest.com', 'natwest.co.uk'], 'natwest'],
  ['Santander', /\bsantander\b/i, /\bsantander\b/i, ['santander.co.uk', 'santander.com'], 'santander'],
  ['Halifax', /\bhalifax\b(?!\s+(?:council|town|hotel|fc|theatre))/i, /\bhalifax\s+bank\b|^halifax\s*:/i, ['halifax.co.uk', 'halifax-online.co.uk'], 'halifax'],
  ['Nationwide', /\bnationwide\b/i, /\bnationwide\s+(?:bank|building|account)\b|^nationwide\s*:/i, ['nationwide.co.uk'], 'nationwide'],
  ['Monzo', /\bmonzo\b/i, /\bmonzo\b/i, ['monzo.com'], 'monzo'],
  ['Starling', /\bstarling(?:\s+bank)?\b/i, /\bstarling\s+bank\b|^starling\s*:/i, ['starlingbank.com'], 'starling'],
  ['Revolut', /\brevolut\b/i, /\brevolut\b/i, ['revolut.com'], 'revolut'],
  ['Chase', /^chase(?:\s+(?:bank|uk|card|support|alerts?|security))?$|\bchase\s+bank\b/i, /\bchase\s+bank\b|^chase\s*:/i, ['chase.com', 'chase.co.uk'], 'chase'],
  ['Royal Mail', /\broyal\s*mail\b/i, /\broyal\s*mail\b/i, ['royalmail.com', 'royalmailgroup.com'], 'royalmail'],
  ['DPD', /\bdpd\b/i, /\bdpd\b/i, ['dpd.co.uk', 'dpd.com', 'dpdlocal.co.uk', 'dpd.com.pl', 'dpd.de'], 'dpd'],
  ['DHL', /\bdhl\b/i, /\bdhl\b/i, ['dhl.com', 'dhl.co.uk', 'dhl.de', 'dhl.pl'], 'dhl'],
  ['Evri', /\bevri\b/i, /\bevri\b/i, ['evri.com'], 'evri'],
  ['Hermes', /\b(?:my)?hermes\b/i, /\b(?:my)?hermes\b/i, ['myhermes.co.uk', 'evri.com', 'hermesworld.com'], 'hermes'],
  ['UPS', /^ups(?:\s+(?:delivery|parcel|express|shipping|tracking|support|info|notify))?$|\bups\s+(?:delivery|parcel|express|shipping|tracking)\b/i, /\bups\s+(?:delivery|parcel|package|tracking)\b|^ups\s*:/i, ['ups.com'], 'ups'],
  ['FedEx', /\bfedex\b/i, /\bfedex\b/i, ['fedex.com'], 'fedex'],
  ['Yodel', /\byodel\b/i, /\byodel\b/i, ['yodel.co.uk'], 'yodel'],
  ['InPost', /\binpost\b/i, /\binpost\b/i, ['inpost.co.uk', 'inpost.pl'], 'inpost'],
  ['USPS', /\busps\b/i, /\busps\b/i, ['usps.com', 'usps.gov'], 'usps'],
  ['Post Office', /\bpost\s*office\b/i, /\bpost\s*office\b/i, ['postoffice.co.uk'], 'postoffice'],
  ['HMRC', /\bhmrc\b|\bhm\s+revenue\b/i, /\bhmrc\b|\bhm\s+revenue\b/i, ['gov.uk'], 'hmrc'],
  ['GOV.UK', /\bgov\.uk\b/i, /\bgov\.uk\b/i, ['gov.uk'], ''],
  ['DVLA', /\bdvla\b/i, /\bdvla\b/i, ['gov.uk'], 'dvla'],
  ['IRS', /\birs\b/i, /\birs\s+(?:tax|refund|notice|alert)\b|^irs\s*:/i, ['irs.gov'], 'irs'],
  ['PayPal', /\bpaypal\b/i, /\bpaypal\b/i, ['paypal.com', 'paypal.co.uk', 'paypal.me'], 'paypal'],
  ['Stripe', /\bstripe\b/i, /\bstripe\s+(?:account|payment|billing|payout)\b|^stripe\s*:/i, ['stripe.com'], 'stripe'],
  ['Wise', /^wise(?:\s+(?:transfer|payments?|support|team|account))?$|\btransferwise\b/i, /\bwise\s+(?:account|transfer|payment|card)\b|^wise\s*:/i, ['wise.com', 'transferwise.com'], 'wise'],
  ['Klarna', /\bklarna\b/i, /\bklarna\b/i, ['klarna.com', 'klarna.co.uk'], 'klarna'],
  ['American Express', /\bamerican\s+express\b|\bamex\b/i, /\bamerican\s+express\b|\bamex\b/i, ['americanexpress.com', 'aexp.com', 'amex.com'], 'amex']
];

const WEBMAIL = new Set(['gmail.com', 'googlemail.com', 'yahoo.com', 'yahoo.co.uk', 'hotmail.com', 'hotmail.co.uk', 'outlook.com', 'live.com', 'live.co.uk', 'aol.com', 'icloud.com', 'protonmail.com', 'proton.me', 'mail.com', 'gmx.com']);
const NOTICE_RX = /\b(?:account|security|verify|suspend(?:ed)?|locked|unusual|payment|refund|rebate|overdue|parcel|delivery|redelivery|customs|fee|unpaid|tax|action required|urgent|alert|billing|declined|failed)\b/i;
const NO_REPLY = /(?:^|[\s<._-])(?:no[-_.]?reply|do[-_.]?not[-_.]?reply)(?:[@._+-]|$)/i;
const SALE_WORD = /\b(?:\d{1,2}\s*%\s*off|flash sale|clearance|discount|promo(?:tion| code)?|voucher|coupon|special offer|limited[- ]time|bargains?|black friday|cyber monday|deals?|sale|save\s+(?:up to\s+)?(?:\d{1,2}\s*%|[\u00a3$\u20ac]\d+)|shop now|buy now)\b/i;
const STRONG_SALE = /\b(?:\d{1,2}\s*%\s*off|promo(?:tion)? code|flash sale|limited[- ]time offer|shop now|use code\s+[a-z0-9]{3,})\b/i;
const PW_ASK = /\b(?:confirm|verify|re-?enter|validate|provide|send(?: us)?|reply with|give(?: us)?|share|enter your current)\s+(?:your\s+)?(?:(?:account|login|email|bank(?:ing)?|online|current|existing)\s+)?(?:password|passcode|pin)\b/gi;
const PW_NEG = /\b(?:never|do not|don't|won't|will not|would never|cannot|can't|not)\b[^.!?\n]{0,45}$/i;

function linkMismatch(html) {
  if (!html) return null;
  const rx = /<a\b[^>]*\bhref\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))[^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = rx.exec(html))) {
    const rawHref = unent((m[1] || m[2] || m[3] || '').trim());
    if (!/^https?:\/\//i.test(rawHref)) continue;
    let hrefHost;
    try { hrefHost = new URL(rawHref).hostname.toLowerCase().replace(/^www\./, ''); } catch { continue; }
    if (!hrefHost) continue;
    const text = unent(m[4].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
    if (!text || text.length > 160 || text.includes('@')) continue;
    let shownHost = null;
    const urlM = text.match(/https?:\/\/([a-z0-9-]+(?:\.[a-z0-9-]+)+)/i);
    if (urlM) {
      shownHost = urlM[1].toLowerCase().replace(/^www\./, '');
    } else if (text.split(/\s+/).length <= 5) {
      const domM = text.match(/(?:^|\s)(www\.)?([a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,10})(?=\/|\s|$)/i);
      if (domM && !FILE_EXT.test(domM[2]) && (domM[1] || COMMON_TLD.test(domM[2]))) {
        shownHost = domM[2].toLowerCase().replace(/^www\./, '');
      }
    }
    if (shownHost && baseDomain(shownHost) !== baseDomain(hrefHost)) {
      return `a link says ${shownHost} but goes to ${hrefHost}`;
    }
  }
  return null;
}

function checkSuspicious(m, H, html, text) {
  const addr = String(m.mail || (/<([^>]+)>/.exec(H.from || '') || [])[1] || '').trim().toLowerCase();
  const dom = addr.includes('@') ? addr.split('@').pop().replace(/[>\s]/g, '') : '';
  const fromRaw = String(m.from || '').trim();
  const fromName = fromRaw.includes('@') ? '' : fromRaw;
  const subj = String(m.subject || '').trim();

  if (dom) {
    const flatDom = dom.replace(/-/g, '');
    for (const [label, fromRx, subjRx, domains, mimicKey] of BRANDS) {
      if (domains.some(d => dom === d || dom.endsWith('.' + d))) continue;
      if (fromName && fromRx.test(fromName)) return `claims to be ${label}, but sent from ${dom}`;
      if (subj && subjRx.test(subj)) {
        const prefix = new RegExp(`^(?:\\[\\s*)?${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:\\s*\\])?\\s*[:\\-\u2013\u2014]`, 'i').test(subj);
        if ((mimicKey && flatDom.includes(mimicKey)) || (NOTICE_RX.test(subj) && (WEBMAIL.has(baseDomain(dom)) || prefix))) {
          return `claims to be ${label}, but sent from ${dom}`;
        }
      }
    }
    if (fromName && WEBMAIL.has(baseDomain(dom)) && /\b(?:bank security|fraud department|tax office|tax refund|parcel delivery|customs fee)\b/i.test(fromName)) {
      return `claims to be ${fromName}, but sent from ${dom}`;
    }
  }

  const badLink = linkMismatch(html);
  if (badLink) return badLink;

  const hay = `${subj}\n${text}`;
  PW_ASK.lastIndex = 0;
  let pm;
  while ((pm = PW_ASK.exec(hay))) {
    const before = hay.slice(Math.max(0, pm.index - 55), pm.index);
    if (!PW_NEG.test(before)) return 'asks you to confirm your password';
  }
  return null;
}

function isAdvert(m, H, text) {
  if (H['list-unsubscribe'] || /\bbulk\b/i.test(H.precedence || '')) return true;
  if (!m.raw && m.bulk) return true;
  const addr = String(m.mail || H.from || '');
  if (NO_REPLY.test(addr) && (SALE_WORD.test(m.subject || '') || STRONG_SALE.test(text.slice(0, 1200)))) return true;
  return false;
}

/** Sorts emails that came in since the start of today into suspicious, adverts and rest. */
function sort(mails, { now = new Date(), since } = {}) {
  const n = now instanceof Date ? now : new Date(now);
  const start = since != null ? +new Date(since) : +midnight(n);
  const today = (Array.isArray(mails) ? mails : []).filter(m => m && (m.at || 0) >= start);
  const adverts = [], suspicious = [], rest = [];
  for (const m of today) {
    const raw = typeof m.raw === 'string' ? m.raw : '';
    const H = raw ? heads(cut(raw)[0]) : {};
    const p = parts(raw);
    const text = (p.plain + (p.html ? '\n' + stripHtml(p.html) : '')).slice(0, 12000);
    const reason = checkSuspicious(m, H, p.html, text);
    if (reason) suspicious.push({ ...m, reason });
    else if (isAdvert(m, H, text)) adverts.push(m);
    else rest.push(m);
  }
  return { today, adverts, suspicious, rest };
}

/** Builds what Alfred says for the evening email list, or null when nothing came in. */
function tell(sorted, important = [], { now, newestAt } = {}) {
  const n = now instanceof Date ? now : now != null ? new Date(now) : null;
  const today = sorted?.today || [];
  if (!today.length) {
    const ref = n ? +n : Date.now();
    const last = newestAt != null ? +new Date(newestAt) : 0;
    if (last > 0 && ref - last > 12 * 36e5) {
      return { text: 'No new emails that I can see, {sir}. Thunderbird must be open to fetch them.', quiet: true };
    }
    return null;
  }

  const h = n ? n.getHours() : 20;
  const hi = h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
  const imp = (important || []).filter(Boolean);
  const adv = sorted?.adverts || [];
  const sus = sorted?.suspicious || [];
  const rest = sorted?.rest || [];
  const who = m => m.from || m.mail || 'Unknown';
  const subj = m => m.subject || 'No subject';

  let out = `${hi}, {sir}. ${num(today.length, true)} ${today.length === 1 ? 'email' : 'emails'} came in today.`;
  let afterList = false;
  const add = (s, isList = false) => { out += (afterList ? '\n' : ' ') + s; afterList = isList; };

  if (imp.length) {
    const head = imp.length === 1 ? 'One looks important:' : `${num(imp.length, true)} look important:`;
    add(`${head}\n${imp.map((m, i) => `${i + 1}. ${who(m)}: ${subj(m)}`).join('\n')}`, true);
  } else if (rest.length) {
    add('None look important.');
  }

  if (adv.length) {
    add(adv.length === 1 ? 'One looks like an advert.' : `${num(adv.length, true)} look like adverts.`);
  }

  if (sus.length === 1) {
    const s = sus[0];
    add(`One looks suspicious: ${who(s)}, ${subj(s)} (${s.reason || 'something does not fit'}). Please do not click anything in it.`);
  } else if (sus.length > 1) {
    const rows = sus.map((s, i) => `${i + 1}. ${who(s)}, ${subj(s)} (${s.reason || 'something does not fit'})`).join('\n');
    add(`${num(sus.length, true)} look suspicious:\n${rows}\nPlease do not click anything in them.`, true);
  }

  return { text: out, quiet: false };
}

/** True once a day from `at` (e.g. '20:00') until 23:30, never twice, never after midnight for yesterday. */
function due(state, now = new Date(), at = '20:00') {
  if (state?.on === false) return false;
  const n = now instanceof Date ? now : new Date(now);
  if (Number.isNaN(+n)) return false;
  if (state?.last === iso(n)) return false;
  const m = String(at || '20:00').trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return false;
  const h = +m[1], mi = +m[2];
  if (h > 23 || mi > 59) return false;
  const cur = n.getHours() * 60 + n.getMinutes();
  const start = h * 60 + mi;
  return cur >= start && cur <= 23 * 60 + 30;
}

function getAt(s) {
  const clean = times(digits(s)).replace(/\b(?:to|for)\s+(?=(?:half|quarter|\d{1,2})\b)/gi, 'at ');
  const w = parseWhen(clean, REF);
  if (!w) return { at: null, bad: false };
  if (w.bad) return { at: null, bad: true };
  if (!w.hasTime || w.exact) return { at: null, bad: false };
  return { at: clock(w.at), bad: false };
}

/** Understands spoken requests about the evening email list, or returns null. */
function ask(text) {
  if (typeof text !== 'string') return null;
  let t = text.trim().replace(/[\u2019]/g, "'").replace(/[.!?]+$/, ''), was;
  do {
    was = t;
    t = t.replace(/^(?:(?:hey|hi|oh|ok|okay|so|well|now|u[mh]+|er+|alfred|and|please)[,.\s]+|(?:can|could|would|will|shall) (?:you|we)(?: please)?\s+|let(?:'s| us)\s+|i(?:'d| would| want| need)(?: like)?(?: you)?(?: to)?\s+)/i, '');
  } while (t !== was);
  do {
    was = t;
    if (t.split(/\s+/).length > 2) t = t.replace(/,?\s+(?:please|for me|thank you|thanks|okay|ok|alfred)$/i, '');
  } while (t !== was);
  const q = t.toLowerCase().trim();
  if (!q || q.split(/\s+/).length > 18) return null;

  // Reject meta-questions, reminders, mail actions, specific senders and numbered items.
  if (/\b(?:if i (?:say|ask|tell)|when i (?:say|ask|tell)|from now on|what (?:is|are) (?:the |an? )?evening)\b/.test(q)) return null;
  if (/\b(?:remind(?:er)?s?|alarm|timer|calendar|to-?do|shopping|music|lights?|news|weather)\b/.test(q)) return null;
  if (/\b(?:send|reply|respond|forward|delete|remove|archive|unsubscribe|mark|draft|write|open)\b/.test(q)) return null;
  if (/\bfrom (?!today\b|this\b)/.test(q)) return null;
  if (/\b(?:first|1st|second|2nd|third|3rd|fourth|4th|fifth|5th|number \d)\b/.test(q)) return null;

  if (/^(?:(?:tell|show) me )?(?:what(?:'s| has| have)? (?:came|come) in|(?:did|has|have) anything come in) today$/.test(q)) {
    return { op: 'now', at: null };
  }

  if (!/\b(?:e-?mails?|mail(?:box)?|inbox)\b/.test(q)) return null;

  const ev = /\b(?:evening|nightly|daily)\b/.test(q);
  const list = /\b(?:e-?mail|mail) (?:list|summary|round-?up|roundup|digest|briefing|report|check|update)\b|\blist of (?:today'?s |the evening )?(?:e-?mails?|mail)\b/.test(q);
  const today = /\btoday(?:'s|s)?\b/.test(q);
  const { at, bad } = getAt(q);
  if (bad) return null;

  if ((ev || list) && (/\b(?:stop|turn off|switch off|disable|cancel|pause|mute|no more|don't do|do not do|don't read|do not read|don't give|do not give)\b/.test(q) || /\b(?:turn|switch)\b.*\boff\b/.test(q))) {
    return { op: 'off', at: null };
  }
  if ((ev || list) && (/\b(?:turn on|switch on|enable|start|resume|activate)\b/.test(q) || /\b(?:turn|switch|put)\b.*\b(?:back )?on\b/.test(q))) {
    return { op: 'on', at };
  }
  if ((ev || list) && at) {
    return { op: 'at', at };
  }
  if (today && !/\b(?:yesterday|last week|this week|month)\b/.test(q) && /\b(?:give|show|read|tell|get|list|check|summary|summari[sz]e|digest|what|what's|any|did|have|got|came|come)\b/.test(q)) {
    return { op: 'now', at: null };
  }
  if ((ev || (list && /\bnow\b/.test(q))) && !at && /\b(?:give|show|read|tell|do|run|get|check|now)\b/.test(q)) {
    return { op: 'now', at: null };
  }
  return null;
}

module.exports = { sort, tell, due, ask };
