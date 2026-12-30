'use strict';
// The online AI team: the AI programs that are already installed and signed in on this PC. No keys. They get the question and nothing else,
// in an empty folder, and only when the user asks for it.
const fs = require('fs'), os = require('os'), path = require('path'), { spawn } = require('child_process');
const NAME = { gemini: 'Gemini', chatgpt: 'ChatGPT', copilot: 'Copilot', claude: 'Claude' }, ORDER = ['gemini', 'chatgpt', 'copilot', 'claude'];
const newest = (d, ok) => { try { return fs.readdirSync(d, { withFileTypes: true }).filter(e => e.isDirectory() && ok(e.name)).map(e => path.join(d, e.name)).sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs); } catch { return []; } };
function where(k) {
  const L = process.env.LOCALAPPDATA || '', U = process.env.USERPROFILE || os.homedir(), c = { gemini: ['agy.exe'], chatgpt: ['codex.exe'], copilot: ['copilot.exe'], claude: ['claude.exe'] }[k], l = (process.env.PATH || '').split(path.delimiter).flatMap(d => c.map(x => path.join(d, x)));
  if (k === 'gemini') l.push(path.join(L, 'agy', 'bin', 'agy.exe')); if (k === 'copilot') l.push(path.join(L, 'GitHubCopilotCLI', 'copilot.exe')); if (k === 'claude') l.push(path.join(U, '.local', 'bin', 'claude.exe'), ...newest(path.join(U, '.vscode', 'extensions'), n => n.startsWith('anthropic.claude-code-')).map(d => path.join(d, 'resources', 'native-binary', 'claude.exe')));
  if (k === 'chatgpt') { const b = path.join(L, 'OpenAI', 'Codex', 'bin'); l.push(path.join(b, 'codex.exe'), ...newest(b, () => true).map(d => path.join(d, 'codex.exe'))); } return l.find(f => f && fs.existsSync(f)) || null;
}
const TASK = q => `Someone asks the question below through the assistant on their own computer. Answer it directly. It was often spoken aloud, so a word can be wrong or a sentence half finished: work out what they most likely mean, and answer that. Words about asking you, an AI or a team are not part of the question.\nIt is now ${new Date().toLocaleString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZoneName: 'short' })}. For news, results and prices, look on the web first.\nUse plain, simple English and short sentences. At most 150 words, the most important first. No headings, tables or emojis. Use the web when the answer may have changed lately, and say so when you are not sure. Do not ask anything back.\n\nQuestion:\n${q}\n`;
const ARGS = { gemini: () => ['-p', 'Read task.txt in this folder and do what it says. Reply with the answer only. Do not change files or run commands.', '--sandbox', '--print-timeout', '4m'], chatgpt: (_q, d) => ['exec', '--sandbox', 'read-only', '--skip-git-repo-check', '-o', path.join(d, 'answer.txt'), '-'], copilot: q => ['-p', TASK(q), '--silent', '--no-custom-instructions', '--disable-builtin-mcps', '--no-ask-user', '--no-auto-update', '--disallow-temp-dir', '--deny-tool=shell', '--deny-tool=read', '--deny-tool=write'], claude: () => ['-p', '--output-format', 'text', '--allowedTools', 'WebSearch,WebFetch', '--disallowedTools', 'Bash,PowerShell,Read,Edit,Write,NotebookEdit'] };
const LIMIT = /(?:hit|reached|exceeded) your [^.\r\n]{0,30}(?:limit|quota)|usage limit|out of (?:credits|quota|tokens)|quota exceeded|RESOURCE_EXHAUSTED/i;
class Team {
  constructor({ find = where, run = spawn, order = ORDER, wait = 24e4, customPaths = {}, enabled = {}, preferred = 'auto' } = {}) {
    Object.assign(this, { find, run, order, wait, customPaths: {}, enabled: {}, preferred: 'auto' });
    this.child = null;
    this.configure({ customPaths, enabled, preferred });
  }
  configure({ customPaths, enabled, preferred } = {}) {
    if (customPaths !== undefined) this.customPaths = { ...(customPaths || {}) };
    if (enabled !== undefined) this.enabled = { ...(enabled || {}) };
    if (preferred !== undefined) this.preferred = NAME[preferred] ? preferred : 'auto';
  }
  pathOf(k) {
    const c = this.customPaths?.[k];
    if (c && fs.existsSync(c)) return c;
    return this.find(k);
  }
  detected() { return this.order.filter(k => NAME[k] && this.pathOf(k)); }
  who(first) {
    const pref = this.preferred && this.preferred !== 'auto' ? this.preferred : null;
    return [...new Set([first, pref, ...this.order])].filter(k => k && NAME[k] && this.enabled[k] !== false && this.pathOf(k));
  }
  /** on(name) is called when an AI starts. Returns { who, text } or { tried } */
  async ask(q, { first = null, on = () => {} } = {}) { const tried = []; this.stopped = false; for (const k of this.who(first)) { if (this.stopped) break; on(NAME[k]); const r = await this.one(k, q); if (r.text) return { who: NAME[k], text: r.text, tried }; tried.push(`${NAME[k]}: ${r.why}`); } return { tried, stopped: this.stopped }; }
  one(k, q) {
    return new Promise(ok => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'alfred-team-')); fs.writeFileSync(path.join(dir, 'task.txt'), TASK(q)); let a = '', b = '', done = false; const end = r => { if (done) return; done = true; clearTimeout(t); this.child = null; try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* Windows may still hold it */ } ok(r); }; let p; const t = setTimeout(() => { p?.kill(); end({ why: 'took too long' }); }, this.wait);
      try { p = this.child = this.run(this.pathOf(k), ARGS[k](q, dir), { cwd: dir, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] }); } catch (e) { return end({ why: e.message }); }
      p.stdout.on('data', d => { a += d; }); p.stderr.on('data', d => { b += d; }); p.on('error', e => end({ why: e.message })); p.on('close', c => { const f = path.join(dir, 'answer.txt'); let s = (k === 'chatgpt' && fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : a).trim(); if (c !== 0 || !s || s.length < 300 && LIMIT.test(s + b)) return end({ why: LIMIT.test(s + b) ? 'no quota left' : 'did not answer' }); end({ text: s.replace(/\*\*(.+?)\*\*/g, '$1').replace(/^#+\s*/gm, '').slice(0, 4000) }); });
      p.stdin.on('error', () => {}); p.stdin.end(k === 'chatgpt' || k === 'claude' ? TASK(q) : '');
    });
  }
  stop() { this.stopped = true; this.child?.kill(); }
}
// How people ask for it: "ask the AI team ...", "ask Gemini ...", "could you ask this with the AI team"
const T = "(?:the |my |your |our )?(?:(?:other\\s+)?(?:(?:ai|a\\.i\\.|online)\\s+)+teams?|(?:(?:online|other)\\s+)*ai'?s)|gemini|chat ?gpt|codex|co-?pilot|claude", KEY = s => /gemini/i.test(s) ? 'gemini' : /gpt|codex/i.test(s) ? 'chatgpt' : /pilot/i.test(s) ? 'copilot' : /claude/i.test(s) ? 'claude' : null, THIS = /^(?:(?:about|for|with|on|to) )?(?:(?:this|that|it|the same|these|those|them|me|help|instead|something|too|as well|now|then|please|again|the|my|last|previous|one|question|thing|stuff|first|quickly|real quick|what they think|what they say)(?:\s+|$))*$/i;
// Before and after the asking itself: "maybe if you ...", "let me ...", "can you ..."
const LEAD = "(?:(?:okay|ok|hey|so|well|actually|maybe|perhaps|please|alfred|and|then|but|also|now|just|yeah|yes|no|um|uh)[,.]?\\s+)*(?:(?:(?:what |how about |maybe |and )?if (?:you|we|i)|how about(?: you)?|what about|(?:can|could|would|will|should|may) (?:you|we|i)|let me|let's|let us|i(?: want|'d like| would like| need)(?: you)? to|(?:you|we|i) (?:can|could|should|will)|why (?:don't you|not)|go(?: ahead)? and|try to|i'll|i will|i mean)\\s+)*(?:(?:just|also|please|maybe|to|try|go|quickly|kindly)\\s+)*", VERB = "(?:asking|ask|consult|check with|check|talk to|speak to|speak with|use|using|try|call|contact|go to|send|give|pass|share|tell|put)";
const LOOSE = new RegExp(`(?:^|[\\s,.?!])(${LEAD})${VERB}\\s+(?:(?:this|that|it)(?: question)?\\s+)?(?:(?:with|to|from|by|using|for)\\s+)?(${T})\\b`, 'i');
// "How do I ask the AI team?" and "do not ask the AI team" are something else
const NOT = /(?:\b(?:don't|do not|didn't|did not|never|not|no need to|without|stop|how (?:do|can|could|should|would) (?:i|you|we)|how to|did you|do you|have you|are you|when (?:i|you)|what happens (?:if|when) (?:i|you)|why did you)\s*)$/i;
const DO = '(?:answer|look (?:at|into|up)|check|help(?: me)?(?: with)?|do|find(?: out)?|handle|sort|take|say|says|think|thinks|know|knows|tell me)';
const SUBJ = new RegExp(`^${LEAD}(?:what )?(?:have|see|let|find out|hear|get|(?:can|could|would|will|should|may|does|do)|i(?: would|'d) (?:like|love))?\\s*(?:what |if |whether )?(${T})(?:\\s+(?:can|could|to|should|will))*\\s+${DO}\\b(.*)$`, 'i'), NAMED = new RegExp(`^(?:hey |okay |ok )?(${T})\\s*[,:]\\s*(.+)$`, 'i'), WITH = new RegExp(`^(.+?)[,]? (?:with|by|using|via|through) (?:help (?:of|from) )?(${T})(?:'s help)?(?: please| instead)?$`, 'i');
function loose(t) {
  const plain = t.replace(/[.!?]+$/, ''), n = NAMED.exec(plain) || SUBJ.exec(plain); if (n) { const x = n[2].replace(/^[\s,:]+/, ''); return { who: KEY(n[1]), q: THIS.test(x) ? null : x }; }
  const w = /^(?:i|we|he|she|they) (?!want|need|would|wish|can|could|wonder)/i.test(plain) || /^(?:remind|add|remember|note|write|set)\b/i.test(plain) || new RegExp(VERB + '\\s+(?:(?:this|that|it)(?: question)?\\s+)?with', 'i').test(plain) ? null : WITH.exec(plain); if (w && !NOT.test(w[1])) { const x = w[1].replace(new RegExp('^' + LEAD, 'i'), ''); return { who: KEY(w[2]), q: /^(?:do|answer|try|look at|check|find out) (?:this|that|it)$/i.test(x) || THIS.test(x) ? null : x }; }
  const m = LOOSE.exec(t); if (!m || /^\s*(?:remind|add|remember|note|write|set)\b/i.test(t.slice(0, m.index + 1))) return null; const at = m.index + (/^[\s,.?!]/.test(m[0]) ? 1 : 0), head = t.slice(0, at), verb = t.slice(at + m[1].length); if (NOT.test((head + m[1]).replace(/\bwhy not\s*$/i, '').trim()) || new RegExp(`^${VERB}`, 'i').exec(verb)[0].toLowerCase() === 'tell') return null;
  const tidy = x => x.replace(/^[\s,.?!:;]+|[\s,:;]+$/g, '').replace(/[\s,]+(?:and|so|then|but|or|because)$/i, '').replace(/[.!]+$/, '').trim(), before = tidy(head), after = tidy(t.slice(m.index + m[0].length)).replace(/^(?:a |the )?question[:,]?\s+/i, ''), rest = THIS.test(after.replace(/[.?!]+$/, '')) ? '' : after;
  const fill = /^(?:(?:cool|nice|great|perfect|lovely|brilliant|awesome|alright|all right|hmm|hm|ah|oh|yep|yup|nope|nah|never mind|no worries|no problem|fair enough|got it|i see|i know|exactly|right then|go on|do it|very good|in that case|if so|that's (?:fine|ok|okay|cool)|okay|ok|hey|so|well|actually|maybe|perhaps|please|alfred|yeah|yes|no|um|uh|sorry|thanks|thank you|sir|right|good|fine|sure)[\s,.!?]*)*$/i, points = /\b(?:this|that|it|same|last|previous)\b/i.test(m[0].slice(m[1].length) + ' ' + after) && !rest, small = points && !/\?$/.test(before) && before.split(/\s+/).length < 4, q = [fill.test(before) || small ? '' : before, rest].filter(Boolean).join(/[.?!]$/.test(before) ? ' ' : '. ');
  return { who: KEY(m[2]), q: q || null };
}
function wants(t) { return exact(t) || loose(t.trim()); }
function exact(t) {
  t = t.replace(/[.!?]+$/, '').trim(); let m = t.match(new RegExp(`^(?:ask|consult|check with|try|use|ask with) (${T})\\b(?:[:,]?\\s+(.+))?$`, 'i')), q = null, who = null; if (m) [who, q] = [m[1], m[2] || ''];
  else if ((m = t.match(new RegExp(`^(?:ask|check|send|give|pass|share|discuss|look up|find out|research) (.+?) (?:with|to|on to|by|from|using) (${T})$`, 'i')))) [who, q] = [m[2], m[1]]; if (!m) return null;
  q = q.replace(/^(?:a |the )?question[:,]?\s*/i, '').trim(); return { who: KEY(who), q: THIS.test(q) ? null : q };
}
const PERSONAL = /\b(?:my|mine|our|ours|myself|about me|(?:e-?mail|call|text|wrote|sent) me|(?:did|have|had|was|am) i|i(?:'m|'ve|\s+(?:am|was|have|had)))\b/i;
const KEEP_MS = 3e5;
const isPersonal = q => PERSONAL.test(String(q || ''));
function keepAsk(q, { did = 0, priv = false, now = Date.now() } = {}) { q = String(q || '').trim(); return q && !did && !priv ? { q, at: now } : null; }
function reuseAsk(last, now = Date.now()) { return last && last.q && now - last.at >= 0 && now - last.at <= KEEP_MS ? last.q : null; }
const CANCEL = /^(?:(?:oh|uh|um|well|actually|no)[,\s]+)?(?:never ?mind|no|nope|nah|nothing(?: (?:really|for now|at all|much))?|cancel(?: (?:it|that|this))?|forget (?:it|that|this)|leave it|don'?t bother|do not bother|skip(?: (?:it|that))?|stop)(?:[,\s]+(?:thanks|thank you|please|alfred|sir)){0,2}$/i;
function cancels(t) { const s = String(t || '').replace(/[.!?]+$/, '').trim(); return !s || CANCEL.test(s); }
// Questions that nobody can answer without the internet: he says so at once and offers the team, without the small AI trying first
const NOW = "(?:today|tonight|yesterday|last night|tomorrow|this (?:morning|afternoon|evening|week|weekend|month|year)|last (?:week|weekend|month)|right now|at the moment|currently|now|lately|recently|latest|newest|current|live|(?:in|over) the last (?:\\w+ )?(?:hours?|days?|weeks?))";
const TOPIC = new RegExp(["\\b(?:the |today's |latest |any |some |world |local |uk |football |sports? )*(?:news|headlines)\\b(?!paper|letter)", "\\b(?:weather|forecast)\\b", "\\b(?:will|is|does) it (?:going to |gonna )?(?:rain|raining|snow|snowing|be (?:hot|cold|warm|sunny|windy|dry|wet))\\b", "\\b(?:exchange rate|share price|stock price|petrol prices?|opening (?:times|hours)|train times|bus times|traffic (?:news|on|now|like)|live score)\\b", `\\b(?:who|did|has|what)\\b.*\\b(?:won|win|wins|scored?|score|results?|happened|happening|died|elected|released)\\b.*\\b${NOW}\\b`, `\\b(?:football|soccer|cricket|rugby|tennis|race|match|game|formula|f1|premier league)\\b.*\\b(?:score|scores|result|results)\\b`, "\\bwhat(?:'s| is| has|'s been)?(?: been)? (?:happened|happening|going on) in the (?:world|uk|news)\\b", "\\bhow much (?:is|are|does|do)\\b.*\\b(?:cost|costs|worth|today|now)\\b", "^(?:look up|search online for|search the (?:web|internet) for|find online|check online)\\b"].join('|'), 'i');
const OWNED = /\b(?:my|mine|e-?mails?|inbox|calendar|reminders?|to-?do|list|documents?|files?|folders?|invoice|notes?|pc|computer)\b/i, ASKED = /^(?:who|what|what's|whats|when|where|which|how|did|has|is|are|will|does|do|any|tell me|give me|show me|look up|look for|look|find|find out|check|search|read|get|let me know|i (?:want|need|would like|'d like)|i'd like)\b/i;
/** The question itself when it needs the internet, otherwise null */
function fresh(t) { const x = String(t || '').replace(/[\u2019]/g, "'").replace(/^(?:(?:hey|hi|hello|okay|ok|so|well|um|uh|and|please|alfred)[\s,.!]+)*/i, '').replace(/^(?:(?:can|could|would|will) you |i (?:want|need) you to |please )+(?:please |also |just |quickly )*/i, '').trim(); return ASKED.test(x) && !OWNED.test(x) && !/\b(?:write|story|poem|joke|word|mean|means|remind|open|play)\b/i.test(x) && TOPIC.test(x) && !/\b(?:1\d{3}|20[01]\d|202[0-5])\b/.test(x) ? x.replace(/[,\s]*(?:please|alfred|for me|thanks|thank you)(?=[?.!]*$)/gi, '') : null; }
/** The answer to "Shall I ask the AI team?" */
function yesTeam(x, q, yesNo) { const w = wants(x); if (w) return { say: '', act: 'team', who: w.who, q: w.q || q }; if (cancels(x)) return { say: 'As you wish, {sir}.' }; const y = yesNo(x); if (y === true || /^(?:please|ask (?:them|it|him)|(?:yes|yeah|yep|ok|okay|sure)[,.]? (?:please|ask|do)\b.*|do(?: that| it)?$|go for it|you can|that would be (?:good|great|nice|lovely))/i.test(x.trim())) return { say: '', act: 'team', who: null, q }; return y === false ? { say: 'As you wish, {sir}.' } : null; }
const NOPLACE = q => /\b(?:weather|forecast|rain|snow|raining|snowing)\b/i.test(q) && !/\b(?:in|at|for|near|around) (?!the (?:morning|afternoon|evening|night|weekend|week|next|coming)\b|today|tonight|tomorrow|this|next|me\b|an? |\d|monday|tuesday|wednesday|thursday|friday|saturday|sunday)[a-z]/i.test(q);
module.exports = { NOPLACE, fresh, yesTeam, Team, wants, keepAsk, reuseAsk, isPersonal, cancels, NAME };
