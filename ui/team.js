'use strict';
// What went to the online AI team and what came back, shown as structured Q&A cards. Plain text only.
const $ = i => document.getElementById(i), el = (n, c, t) => { const e = document.createElement(n); if (c) e.className = c; if (t !== undefined) e.textContent = t; return e; };
const LONG = () => innerHeight < 420 ? 150 : 420; let V = { name: '', items: [] }, at = null, all = false, showMeta = false, seen = '', pinned = false, detail = true;
const setPin = on => { pinned = !!on; const b = $('pin'); if (!b) return; b.classList.toggle('on', pinned); b.setAttribute('aria-pressed', String(pinned)); b.title = pinned ? 'Unpin' : 'Pin on top'; b.setAttribute('aria-label', pinned ? 'Unpin' : 'Pin on top'); };
const now = () => V.items.find(i => i.id === at) || V.items[0] || null;
const cleanTitle = i => i.kind === 'report' ? i.title.replace(/^Bug report:\s*/i, '') || i.title : i.title;
function splitSent(text) {
  const s = String(text || '').trim();
  const m = /\n\n(?:About the app|The chat):/.exec(s);
  if (!m) return { main: s.replace(/^What went wrong:\s*\n/, ''), meta: '' };
  return { main: s.slice(0, m.index).replace(/^What went wrong:\s*\n/, '').trim(), meta: s.slice(m.index + 2).trim() };
}
function list() {
  const l = $('l'), top = l.scrollTop, had = l.contains(document.activeElement); l.replaceChildren(); let day = ''; const cur = now();
  for (const i of V.items) {
    if (i.day !== day) l.append(el('h2', '', day = i.day));
    const on = i === cur, b = el('button', `i ${i.state}${on ? ' on' : ''}`); b.type = 'button';
    if (on) b.setAttribute('aria-current', 'true');
    const row = el('div', 'itop');
    row.append(el('i'), el('span', 'tag ' + (i.kind === 'report' ? 'bug' : 'ask'), i.kind === 'report' ? 'Bug' : 'Ask'));
    const status = i.state === 'ok' && i.who ? i.who : i.state === 'wait' ? 'waiting' : i.state === 'stopped' ? 'stopped' : i.state === 'none' ? 'no answer' : '';
    row.append(el('span', 'imeta', status ? `${i.time} \u00b7 ${status}` : i.time));
    b.append(row, el('span', 'ititle', cleanTitle(i)));
    b.onclick = () => { at = i.id; all = false; showMeta = false; detail = true; draw(); alfred.send('team', { op: 'use' }); };
    l.append(b); if (on && had) b.focus();
  } l.scrollTop = top;
}
function talk() {
  const c = $('c'), i = now(), lim = LONG(), key = i ? `${i.id}|${i.state}|${i.who}|${all}|${showMeta}|${lim}|${V.items.length}` : '';
  $('b').classList.toggle('detail', detail && !!i);
  if (key === seen && c.firstChild) return;
  const other = key.split('|')[0] !== seen.split('|')[0]; seen = key; c.replaceChildren();
  if (!i) return void c.append(Object.assign(el('p', '', 'Nothing has been sent yet. What you ask the team, and what they answer, will stand here.'), { id: 'e' }));

  const backBtn = el('button', 'tback', `\u2190 All (${V.items.length})`);
  backBtn.type = 'button';
  backBtn.onclick = () => { detail = false; $('b').classList.remove('detail'); };
  c.append(backBtn);

  const { main, meta } = splitSent(i.sent);
  const cut = main.length > lim && !all;
  const sentCard = el('article', 'qa sent'), sh = el('div', 'qah');
  sh.append(el('span', 'tag ' + (i.kind === 'report' ? 'bug' : 'ask'), i.kind === 'report' ? 'Bug' : 'Ask'), el('b', '', 'You sent'), el('span', 'qawhen', `${i.day} \u00b7 ${i.time}`));
  sentCard.append(sh, el('p', 'qat', cut ? main.slice(0, lim).trimEnd() + '\u2026' : main));
  if (main.length > lim || meta) {
    const ft = el('div', 'qaft');
    if (main.length > lim) {
      const mb = el('button', 'more', cut ? 'Show all of it' : 'Show less'); mb.type = 'button';
      mb.onclick = () => { all = !all; talk(); };
      ft.append(mb);
    }
    if (meta) {
      const ab = el('button', 'more', showMeta ? 'Hide app info' : 'App info & details'); ab.type = 'button';
      ab.onclick = () => { showMeta = !showMeta; talk(); };
      ft.append(ab);
    }
    sentCard.append(ft);
    if (meta && showMeta) sentCard.append(el('p', 'qamet', meta));
  }
  c.append(sentCard);

  const ansCard = el('article', 'qa ' + (i.state === 'ok' ? 'ans' : i.state === 'wait' ? 'wait' : 'bad')), ah = el('div', 'qah');
  const who = i.who || V.name;
  if (i.state === 'wait') {
    ah.append(el('b', '', `${who} is thinking`));
    const p = el('p', 'qat', 'Waiting for answer'); p.classList.add('dots');
    ansCard.append(ah, p);
  } else if (i.state === 'ok') {
    const when = [i.answered, i.took && `after ${i.took}`].filter(Boolean).join(' \u00b7 ');
    ah.append(el('b', '', `${who} answered`), el('span', 'qawhen', when));
    ansCard.append(ah, el('p', 'qat', i.got));
  } else {
    ah.append(el('b', '', V.name), el('span', 'qawhen', i.answered || ''));
    ansCard.append(ah, el('p', 'qat', i.state === 'stopped' ? 'This was stopped before an answer came.' : 'No answer came.' + (i.got ? '\n' + i.got : '')));
  }
  c.append(ansCard);
  if (other) c.scrollTop = 0;
}
function draw() { document.title = $('t').textContent = V.name; $('sub').textContent = V.items.length ? `${V.items.length} sent` : ''; list(); talk(); }
alfred.on('team', v => { V = v; if (typeof v.pin === 'boolean') setPin(v.pin); if (v.open) { at = v.open; all = false; showMeta = false; detail = true; } if (!V.items.some(i => i.id === at)) at = null; draw(); });
$('pin').onclick = () => { setPin(!pinned); alfred.send('team', { op: 'pin', on: pinned }); };
$('x').onclick = () => alfred.send('close'); addEventListener('keydown', e => { if (e.key === 'Escape') { if (detail && innerWidth <= 600) { detail = false; $('b').classList.remove('detail'); } else if (!pinned) alfred.send('close'); } if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && $('l').contains(document.activeElement)) { const l = [...$('l').querySelectorAll('.i')], n = l[l.indexOf(document.activeElement) + (e.key === 'ArrowDown' ? 1 : -1)]; if (n) { e.preventDefault(); n.focus(); n.click(); } } });
addEventListener('resize', () => talk());
const use = () => alfred.send('team', { op: 'use' }); document.addEventListener('pointerdown', use); document.addEventListener('wheel', use, { passive: true }); document.addEventListener('keydown', use); document.addEventListener('mouseenter', () => alfred.send('team', { op: 'in' })); document.addEventListener('mouseleave', () => alfred.send('team', { op: 'out' }));
alfred.send('ready');
