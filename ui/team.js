'use strict';
// Threaded conversations with the online AI team. Plain text DOM nodes only.
const $ = i => document.getElementById(i);
const el = (n, c, t) => { const e = document.createElement(n); if (c) e.className = c; if (t !== undefined) e.textContent = t; return e; };
const LONG = () => innerHeight < 420 ? 150 : 420;
const SEV_LABELS = { all: 'All', low: 'Low', normal: 'Normal', severe: 'Severe' };
let V = { name: '', items: [], meta: {}, canBuild: false }, at = null, all = false, showMeta = false, seen = '', pinned = false, detail = true, confirmDelId = null;
let sevFilter = 'all', sortBy = 'newest';

const metaOf = i => (V.meta && V.meta[i.id]) || { sev: 'normal', mentions: 1 };
const setPin = on => {
  pinned = !!on;
  const b = $('pin');
  if (!b) return;
  b.classList.toggle('on', pinned);
  b.setAttribute('aria-pressed', String(pinned));
  b.title = pinned ? 'Unpin' : 'Pin on top';
  b.setAttribute('aria-label', pinned ? 'Unpin' : 'Pin on top');
};
function visibleItems() {
  const arr = (V.items || []).filter(i => sevFilter === 'all' || metaOf(i).sev === sevFilter);
  if (sortBy === 'most') return [...arr].sort((a, b) => (metaOf(b).mentions - metaOf(a).mentions) || (b.id - a.id));
  if (sortBy === 'least') return [...arr].sort((a, b) => (metaOf(a).mentions - metaOf(b).mentions) || (b.id - a.id));
  return arr;
}
const now = () => {
  const vis = visibleItems();
  return vis.find(i => i.id === at) || vis[0] || null;
};
const cleanTitle = i => i.kind === 'report' ? i.title.replace(/^Bug report:\s*/i, '') || i.title : i.title;

function splitSent(text) {
  const s = String(text || '').trim();
  const m = /\n\n(?:About the app|The chat):/.exec(s);
  if (!m) return { main: s.replace(/^What went wrong:\s*\n/, ''), meta: '' };
  return { main: s.slice(0, m.index).replace(/^What went wrong:\s*\n/, '').trim(), meta: s.slice(m.index + 2).trim() };
}

function drawFilterBar() {
  const counts = { all: (V.items || []).length, low: 0, normal: 0, severe: 0 };
  for (const i of V.items || []) counts[metaOf(i).sev] = (counts[metaOf(i).sev] || 0) + 1;
  const bar = $('sevs');
  bar.replaceChildren();
  for (const k of ['all', 'low', 'normal', 'severe']) {
    const b = el('button', `sf ${k}${sevFilter === k ? ' on' : ''}`, `${SEV_LABELS[k]} (${counts[k] || 0})`);
    b.type = 'button';
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-selected', String(sevFilter === k));
    b.onclick = () => { sevFilter = k; draw(); };
    bar.append(b);
  }
}

function list() {
  const l = $('l'), top = l.scrollTop, had = l.contains(document.activeElement);
  l.replaceChildren();
  let day = '';
  const vis = visibleItems();
  const cur = now();

  if (!vis.length && (V.items || []).length) {
    l.append(el('p', '', 'No chats match this filter.'));
    return;
  }

  for (const i of vis) {
    if (sortBy === 'newest' && i.day !== day) l.append(el('h2', '', day = i.day));
    const on = i === cur, mt = metaOf(i);
    const wrap = el('div', 'iw' + (on ? ' on' : ''));
    const b = el('button', `i ${i.state}${on ? ' on' : ''}`);
    b.type = 'button';
    if (on) b.setAttribute('aria-current', 'true');

    const row = el('div', 'itop');
    row.append(
      el('i'),
      el('span', 'tag ' + (i.kind === 'report' ? 'bug' : 'ask'), i.kind === 'report' ? 'Bug' : 'Ask'),
      el('span', 'sev ' + mt.sev, SEV_LABELS[mt.sev] || 'Normal')
    );
    const status = i.state === 'ok' && i.who ? i.who : i.state === 'wait' ? 'waiting' : i.state === 'stopped' ? 'stopped' : i.state === 'none' ? 'no answer' : '';
    const metaParts = [i.time, status, mt.mentions > 1 ? `${mt.mentions}x` : ''].filter(Boolean);
    row.append(el('span', 'imeta', metaParts.join(' \u00b7 ')));
    b.append(row, el('span', 'ititle', cleanTitle(i)));
    b.onclick = () => {
      at = i.id; all = false; showMeta = false; detail = true;
      if (confirmDelId !== i.id) confirmDelId = null;
      draw();
      alfred.send('team', { op: 'use' });
    };
    wrap.append(b);

    if (i.state !== 'wait') {
      const del = el('button', 'idel', '\u00d7');
      del.type = 'button';
      del.title = 'Delete this chat';
      del.setAttribute('aria-label', 'Delete chat: ' + cleanTitle(i));
      del.onclick = e => {
        e.stopPropagation();
        confirmDelId = confirmDelId === i.id ? null : i.id;
        list();
      };
      wrap.append(del);
    }

    if (confirmDelId === i.id && i.state !== 'wait') {
      const cf = el('div', 'iconf');
      cf.append(el('span', '', 'Delete this chat?'));
      const btns = el('div');
      const no = el('button', '', 'Cancel');
      no.type = 'button';
      no.onclick = e => { e.stopPropagation(); confirmDelId = null; list(); };
      const yes = el('button', 'yes', 'Yes');
      yes.type = 'button';
      yes.onclick = e => {
        e.stopPropagation();
        confirmDelId = null;
        alfred.send('team', { op: 'delete', id: i.id });
      };
      btns.append(no, yes);
      cf.append(btns);
      wrap.append(cf);
    }

    l.append(wrap);
    if (on && had) b.focus();
  }
  l.scrollTop = top;
}

function updateReplyBar(i) {
  const bar = $('reply'), msg = $('msg'), btn = $('send'), whoEl = $('rwho');
  if (!i) { bar.hidden = true; return; }
  bar.hidden = false;
  const target = i.who || V.name;
  const waiting = i.state === 'wait';
  whoEl.replaceChildren();
  const left = document.createElement('span');
  left.append(document.createTextNode('Follow up with '), el('b', '', target), document.createTextNode(' on this issue'));

  const right = document.createElement('span');
  right.style.display = 'inline-flex';
  right.style.alignItems = 'center';
  right.style.gap = '8px';

  if (V.canBuild) {
    const bld = el('button', '', 'Build & Test');
    bld.id = 'bld';
    bld.type = 'button';
    bld.disabled = waiting;
    bld.title = 'Safely build & test this thread on a copy first (Developer Mode)';
    bld.onclick = () => {
      if (!bld.classList.contains('sure')) {
        bld.classList.add('sure');
        bld.textContent = 'Confirm Build?';
        setTimeout(() => { if (bld.isConnected) { bld.classList.remove('sure'); bld.textContent = 'Build & Test'; } }, 4000);
        return;
      }
      bld.disabled = true;
      alfred.send('team', { op: 'build', id: i.id });
    };
    right.append(bld);
  }
  right.append(el('span', '', waiting ? 'Waiting\u2026' : 'Enter to send'));
  whoEl.append(left, right);
  msg.placeholder = waiting ? `${target} is thinking\u2026` : `Reply to ${target} about this issue\u2026`;
  msg.disabled = waiting;
  btn.disabled = waiting || !msg.value.trim();
}

function talk() {
  const c = $('c'), i = now(), lim = LONG();
  const mt = i ? metaOf(i) : { sev: 'normal', mentions: 1 };
  const tLen = Array.isArray(i?.thread) ? i.thread.length : 0;
  const lastTxt = tLen ? i.thread[tLen - 1].text.length : 0;
  const key = i ? `${i.id}|${i.state}|${i.who}|${mt.sev}|${mt.mentions}|${tLen}|${lastTxt}|${all}|${showMeta}|${lim}|${V.items.length}|${V.canBuild}` : '';
  $('b').classList.toggle('detail', detail && !!i);
  updateReplyBar(i);
  if (key === seen && c.firstChild) return;
  const prevId = seen.split('|')[0];
  const other = key.split('|')[0] !== prevId;
  seen = key;
  c.replaceChildren();
  if (!i) return void c.append(Object.assign(el('p', '', (V.items || []).length ? 'No chats match the selected severity filter.' : 'Nothing has been sent yet. What you ask the team, and what they answer, will stand here.'), { id: 'e' }));

  const topRow = el('div', 'tbar');
  const backBtn = el('button', 'tback', `\u2190 All (${V.items.length})`);
  backBtn.type = 'button';
  backBtn.onclick = () => { detail = false; $('b').classList.remove('detail'); };
  topRow.append(backBtn);

  const spick = el('div', 'spick');
  spick.append(el('span', '', 'Severity:'));
  for (const s of ['low', 'normal', 'severe']) {
    const sb = el('button', (mt.sev === s ? 'on ' : '') + s, SEV_LABELS[s]);
    sb.type = 'button';
    sb.onclick = () => alfred.send('team', { op: 'severity', id: i.id, sev: s });
    spick.append(sb);
  }
  topRow.append(spick, el('span', 'imeta', `Mentioned ${mt.mentions === 1 ? 'once' : mt.mentions + ' times'}`));
  c.append(topRow);

  // 1) Original prompt card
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

  // 2) Original AI answer
  const thread = Array.isArray(i.thread) ? i.thread : [];
  const who0 = i.who || V.name;
  if (i.got || !thread.length) {
    const origWaiting = !thread.length && i.state === 'wait';
    const origState = thread.length ? (i.got ? 'ok' : 'none') : i.state;
    const ansCard = el('article', 'qa ' + (origState === 'ok' ? 'ans' : origWaiting ? 'wait' : 'bad')), ah = el('div', 'qah');
    if (origWaiting) {
      ah.append(el('b', '', `${who0} is thinking`));
      const p = el('p', 'qat', 'Waiting for answer'); p.classList.add('dots');
      ansCard.append(ah, p);
    } else if (origState === 'ok') {
      const when = [i.answered, i.took && `after ${i.took}`].filter(Boolean).join(' \u00b7 ');
      ah.append(el('b', '', `${who0} answered`), el('span', 'qawhen', thread.length ? '' : when));
      ansCard.append(ah, el('p', 'qat', i.got));
    } else {
      ah.append(el('b', '', V.name), el('span', 'qawhen', i.answered || ''));
      ansCard.append(ah, el('p', 'qat', origState === 'stopped' ? 'This was stopped before an answer came.' : 'No answer came.' + (i.got ? '\n' + i.got : '')));
    }
    c.append(ansCard);
  }

  // 3) Threaded follow-up messages
  for (const m of thread) {
    if (m.role === 'user') {
      const uc = el('article', 'qa sent'), uh = el('div', 'qah');
      uh.append(el('b', '', 'You'), el('span', 'qawhen', `${m.day} \u00b7 ${m.time}`));
      uc.append(uh, el('p', 'qat', m.text));
      c.append(uc);
    } else {
      const ac = el('article', 'qa ' + (m.state === 'ok' ? 'ans' : 'bad')), ah = el('div', 'qah');
      const w = m.who || who0;
      const when = [m.time, m.took && `after ${m.took}`].filter(Boolean).join(' \u00b7 ');
      ah.append(el('b', '', m.state === 'ok' ? `${w} answered` : w), el('span', 'qawhen', when));
      ac.append(ah, el('p', 'qat', m.state === 'ok' ? m.text : (m.state === 'stopped' ? 'Stopped before an answer came.' : (m.text || 'No answer came.'))));
      c.append(ac);
    }
  }

  // 4) Active thinking indicator at bottom of thread
  if (thread.length && i.state === 'wait') {
    const wc = el('article', 'qa wait'), wh = el('div', 'qah');
    wh.append(el('b', '', `${who0} is working`));
    const p = el('p', 'qat', 'Waiting for answer'); p.classList.add('dots');
    wc.append(wh, p);
    c.append(wc);
  }

  if (other && !thread.length) c.scrollTop = 0;
  else c.scrollTop = c.scrollHeight;
}

function submitReply() {
  const i = now(), msg = $('msg'), text = msg.value.trim();
  if (!i || !text || i.state === 'wait') return;
  msg.value = '';
  msg.style.height = '';
  $('send').disabled = true;
  alfred.send('team', { op: 'reply', id: i.id, text });
}

$('rform').onsubmit = e => { e.preventDefault(); submitReply(); };
$('sort').onchange = e => { sortBy = e.target.value; draw(); };
$('msg').oninput = () => {
  const m = $('msg');
  m.style.height = 'auto';
  m.style.height = Math.min(130, m.scrollHeight) + 'px';
  const i = now();
  $('send').disabled = !i || i.state === 'wait' || !m.value.trim();
};
$('msg').onkeydown = e => {
  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submitReply(); }
};

function draw() {
  document.title = $('t').textContent = V.name;
  $('sub').textContent = V.items.length ? `${V.items.length} sent` : '';
  drawFilterBar();
  list();
  talk();
}

alfred.on('team', v => {
  V = v;
  if (typeof v.pin === 'boolean') setPin(v.pin);
  if (v.open) { at = v.open; all = false; showMeta = false; detail = true; }
  if (!V.items.some(i => i.id === at)) at = null;
  if (confirmDelId && !V.items.some(i => i.id === confirmDelId)) confirmDelId = null;
  draw();
});

$('pin').onclick = () => { setPin(!pinned); alfred.send('team', { op: 'pin', on: pinned }); };
$('x').onclick = () => alfred.send('close');
addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    if (confirmDelId) { confirmDelId = null; list(); }
    else if (detail && innerWidth <= 600) { detail = false; $('b').classList.remove('detail'); }
    else if (!pinned) alfred.send('close');
  }
  if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && $('l').contains(document.activeElement)) {
    const l = [...$('l').querySelectorAll('.i')], n = l[l.indexOf(document.activeElement) + (e.key === 'ArrowDown' ? 1 : -1)];
    if (n) { e.preventDefault(); n.focus(); n.click(); }
  }
});
addEventListener('resize', () => talk());
const use = () => alfred.send('team', { op: 'use' });
document.addEventListener('pointerdown', use);
document.addEventListener('wheel', use, { passive: true });
document.addEventListener('keydown', use);
document.addEventListener('mouseenter', () => alfred.send('team', { op: 'in' }));
document.addEventListener('mouseleave', () => alfred.send('team', { op: 'out' }));
alfred.send('ready');
