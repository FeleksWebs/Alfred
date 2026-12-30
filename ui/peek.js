'use strict';
const $ = i => document.getElementById(i), el = (n, c, t) => { const e = document.createElement(n); if (c) e.className = c; if (t !== undefined) e.textContent = t; return e; };
let V = null, look = 'cards', per = 4, page = 0, reading = null, animate = true, mailSel = 0, mailDetail = false, pinned = false, pendingDel = null;
const setPin = on => { pinned = !!on; const b = $('pin'); if (!b) return; b.classList.toggle('on', pinned); b.setAttribute('aria-pressed', String(pinned)); b.title = pinned ? 'Unpin' : 'Pin on top'; b.setAttribute('aria-label', pinned ? 'Unpin' : 'Pin on top'); };
const clearConfirm = () => { pendingDel = null; const cf = $('cf'); if (cf) cf.classList.remove('on'); };
const askRemove = i => {
  pendingDel = i;
  const cf = $('cf'), t = $('cft');
  if (!cf || !t) return;
  t.textContent = `Remove \u201c${i.title}\u201d from your calendar?`;
  cf.classList.add('on');
  alfred.send('peek', { op: 'use' });
};
const delBtn = i => {
  const b = el('button', 'ev-del', '\u00d7');
  b.type = 'button';
  b.title = 'Remove event';
  b.setAttribute('aria-label', `Remove ${i.title}`);
  b.onclick = e => { e.stopPropagation(); askRemove(i); };
  return b;
};
const mailCache = new Map(), mailAsked = new Set();
const isDayView = () => V?.kind === 'cal' && V.days && Array.isArray(V.dayCols) && V.dayCols.length > 0 && (look === 'cards' || look === 'combo');
const isMailSplit = () => V?.kind === 'mail' && (look === 'cards' || look === 'combo') && V.items.length > 0;
const pages = () => isMailSplit() ? 1 : Math.max(1, Math.ceil((isDayView() ? V.dayCols.length : V.items.length) / per)), here = () => V.items.slice(page * per, page * per + per), hereDays = () => V.dayCols.slice(page * per, page * per + per), mail = () => V.kind === 'mail';
function requestMail(id) {
  if (mailCache.has(id) || mailAsked.has(id)) return;
  mailAsked.add(id);
  alfred.send('peek', { op: 'read', id });
}
function mailSplit() {
  const cur = V.items.find(i => i.id === mailSel) || V.items[0];
  mailSel = cur.id;
  requestMail(cur.id);
  const g = el('div', 'msplit' + (mailDetail ? ' detail' : '')), list = el('nav', 'mlist');
  list.setAttribute('aria-label', 'Emails');
  let day = '';
  for (const i of V.items) {
    if (i.day !== day) { day = i.day; list.append(el('div', 'mday', day)); }
    const on = i.id === cur.id, row = el('button', 'mrow' + (on ? ' on' : ''));
    row.type = 'button'; row.dataset.id = String(i.id);
    if (on) row.setAttribute('aria-current', 'true');
    const top = el('div', 'mtop');
    top.append(el('span', 'mwho', i.big), el('span', 'mtime t', i.time || ''));
    row.append(top, el('span', 'mpre', i.title));
    row.onclick = () => { mailSel = i.id; mailDetail = true; animate = false; draw(); animate = true; alfred.send('peek', { op: 'use' }); };
    list.append(row);
  }
  const view = el('section', 'mview'), backBtn = el('button', 'mback', '\u2190 Emails'), head = el('div', 'mvh');
  backBtn.type = 'button';
  backBtn.onclick = () => { mailDetail = false; animate = false; draw(); animate = true; };
  head.append(el('span', 'mfrom', cur.big), el('span', 'mage t', cur.note));
  const sub = el('div', 'msub', cur.title);
  const has = mailCache.has(cur.id), body = el('p', 'mbody' + (has ? '' : ' wait'), has ? mailCache.get(cur.id) : 'One moment, reading summary\u2026');
  body.setAttribute('aria-live', 'polite');
  view.append(backBtn, head, sub, body);
  g.append(list, view);
  return g;
}
const clip = (c, t) => el('span', c + ' clip', t), hit = (i, c) => { const e = el(mail() ? 'button' : 'div', c + (i.over ? ' over' : '') + (i.next ? ' next' : '')); if (mail()) { e.type = 'button'; e.setAttribute('aria-label', `Read the email from ${i.big}`); e.onclick = () => read(i); } return e; };
function dayStrip(cols, onHover) {
  const s = el('div', 'day-strip');
  cols.forEach((d, k) => {
    if (k > 0 && d.gapBefore) { const g = el('div', 'day-gap'); g.append(el('span', '', d.gapBefore.label)); s.append(g); }
    const col = el('div', 'day-col' + (d.over ? ' over' : '') + (d.next ? ' next' : ''));
    const head = el('div', 'day-head');
    head.append(el('span', 'day-name', d.day), el('span', 'day-date t', d.shortDate));
    const body = el('div', 'day-body');
    d.items.forEach(i => {
      const ev = el('div', 'day-ev' + (i.over ? ' over' : '') + (i.next ? ' next' : ''));
      ev.append(el('span', 'g t', i.big), ...(i.small ? [el('span', 's t', i.small)] : []), clip('h', i.title), ...(i.note ? [el('span', 'o t', i.note)] : []), ...(i.canRemove ? [delBtn(i)] : []));
      body.append(ev);
    });
    if (onHover) { col.onmouseenter = () => onHover(k, true); col.onmouseleave = () => onHover(k, false); }
    col.append(head, body); s.append(col);
  });
  return s;
}
// Korean practice: the sentence large, and the answers side by side
const koVoice = () => { try { return speechSynthesis.getVoices().find(v => /^ko/i.test(v.lang) && v.localService); } catch { return null; } }, sayKo = (t, slow) => { const v = koVoice(); if (!v || !t) return; speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.voice = v; u.lang = 'ko-KR'; u.rate = slow ? .6 : .85; speechSynthesis.speak(u); };
function quiz(c) {
  const g = el('div', 'quiz'), h = el('div', 'qh'), b = el('span', 'qb', V.big); if (V.big.length > 14) b.classList.add('long'); h.append(b); if (V.small) h.append(el('span', 'qs', V.small)); if (V.ko && koVoice()) { const s = el('button', 'qv', 'Listen'); s.type = 'button'; s.onclick = () => sayKo(V.ko, true); h.append(s); }
  const f = el('p', 'qf' + (/^(?:Nearly|Not quite|No matter)/.test(V.back) ? ' no' : ''), V.back || V.ask), o = el('div', 'qo'); f.setAttribute('aria-live', 'polite');
  if (V.opts) V.opts.forEach((x, n) => { const e = el('button', 'qa'); e.type = 'button'; e.append(el('b', '', String(n + 1)), el('span', '', x.text)); if (x.small) e.append(el('small', '', x.small)); e.onclick = () => alfred.send('peek', { op: 'answer', t: String(n + 1) }); o.append(e); });
  else { const i = el('input'); i.placeholder = 'What does it mean?'; i.setAttribute('aria-label', 'What does it mean?'); i.maxLength = 200; i.onkeydown = e => { if (e.key === 'Enter' && i.value.trim()) alfred.send('peek', { op: 'answer', t: i.value.trim() }); }; const s = el('button', 'qk', 'Skip'); s.type = 'button'; s.onclick = () => alfred.send('peek', { op: 'answer', t: 'skip' }); o.append(i, s); o.classList.add('typed'); if (document.hasFocus()) requestAnimationFrame(() => i.focus()); }
  g.append(f, h, o); c.append(g);
}
const DRAW = {
  cards: () => { if (isMailSplit()) return mailSplit(); if (isDayView()) return dayStrip(hereDays()); const g = el('div', 'cards'); g.append(...here().map(i => { const e = hit(i, 'card'); e.append(...(V.days ? [el('span', 'd', i.day)] : []), mail() ? clip('g', i.big) : el('span', 'g t', i.big), ...(i.small ? [el('span', 's t', i.small)] : []), clip('h', i.title), el('span', 'o t', i.note), ...(!mail() && i.canRemove ? [delBtn(i)] : [])); return e; })); return g; },
  combo: () => {
    if (isMailSplit()) return mailSplit();
    const g = el('div', 'combo'), rail = el('div', 'combo-rail'), track = el('div', 'combo-track'), ends = el('div', 'combo-ends t');
    if (isDayView()) {
      const cols = hereDays(), n = cols.length;
      let pct = cols.map((_, k) => n === 1 ? 50 : 12 + k / (n - 1) * 76);
      if (n > 1) {
        const a = cols[0].key, b = cols.at(-1).key;
        if (b > a) {
          pct = cols.map(d => 10 + (d.key - a) / (b - a) * 80);
          for (let k = 1; k < n; k++) pct[k] = Math.max(pct[k], pct[k - 1] + 14);
          for (let k = n - 1, e = 90; k >= 0; k--) { pct[k] = Math.min(pct[k], e); e = pct[k] - 14; }
        }
      }
      const dots = cols.map((d, k) => { const dot = el('div', 'combo-dot' + (d.over ? ' over' : '') + (d.next ? ' next' : '')); dot.style.left = pct[k] + '%'; track.append(dot); return dot; });
      const leftLabel = `${cols[0].day}${cols[0].shortDate ? ` (${cols[0].shortDate})` : ''}`;
      const rightLabel = n > 1 ? `${cols.at(-1).day}${cols.at(-1).shortDate ? ` (${cols.at(-1).shortDate})` : ''}` : '';
      ends.append(el('span', '', leftLabel), el('span', '', rightLabel));
      rail.append(track, ends);
      g.append(rail, dayStrip(cols, (k, on) => dots[k]?.classList.toggle('lit', on)));
      return g;
    }
    const l = here(), n = l.length;
    let pct = l.map((_, k) => n === 1 ? 50 : 12 + k / (n - 1) * 76), nowP = null;
    if (!V.days && !mail() && n > 1 && l.every(i => i.at)) {
      const a = l[0].at, b = l.at(-1).at;
      if (b > a) {
        pct = l.map(i => 10 + (i.at - a) / (b - a) * 80);
        for (let k = 1; k < n; k++) pct[k] = Math.max(pct[k], pct[k - 1] + 14);
        for (let k = n - 1, e = 90; k >= 0; k--) { pct[k] = Math.min(pct[k], e); e = pct[k] - 14; }
        const t = V.now;
        if (t) {
          if (t <= a) nowP = Math.max(4, pct[0] - 6);
          else if (t >= b) nowP = Math.min(96, pct.at(-1) + 6);
          else { const k = l.findIndex(i => i.at > t); nowP = k > 0 ? pct[k - 1] + (pct[k] - pct[k - 1]) * (t - l[k - 1].at) / (l[k].at - l[k - 1].at) : pct[0]; }
        }
      }
    }
    if (nowP !== null) { const f = el('div', 'combo-fill'), m = el('div', 'combo-now'); f.style.width = nowP + '%'; m.style.left = nowP + '%'; track.append(f, m); }
    const dots = l.map((i, k) => { const d = el('div', 'combo-dot' + (i.over ? ' over' : '') + (i.next ? ' next' : '')); d.style.left = pct[k] + '%'; track.append(d); return d; });
    const leftLabel = mail() ? 'Newest' : (l[0]?.big || ''), rightLabel = mail() ? 'Earlier' : (l.at(-1)?.big || '');
    ends.append(el('span', '', leftLabel), ...(nowP !== null ? [el('span', 'nowl', 'now')] : []), el('span', '', n > 1 ? rightLabel : ''));
    rail.append(track, ends);
    const cards = el('div', 'cards');
    l.forEach((i, k) => {
      const e = hit(i, 'card');
      e.append(...(V.days ? [el('span', 'd', i.day)] : []), mail() ? clip('g', i.big) : el('span', 'g t', i.big), ...(i.small ? [el('span', 's t', i.small)] : []), clip('h', i.title), el('span', 'o t', i.note), ...(!mail() && i.canRemove ? [delBtn(i)] : []));
      e.onmouseenter = () => dots[k]?.classList.add('lit'); e.onmouseleave = () => dots[k]?.classList.remove('lit');
      cards.append(e);
    });
    g.append(rail, cards); return g;
  },
  line: box => {
    const g = el('div', 'line'), l = here(), W = box.clientWidth - 52, H = box.clientHeight / 2, n = l.length, bar = el('div', 'bar'); g.append(bar); let x = l.map((_, k) => (k + .5) / n * W), now = null;
    // on one day the distances are the real ones, as far as the words leave room
    if (!V.days && !mail() && n > 1 && l.every(i => i.at)) { const a = l[0].at, b = l.at(-1).at, m = W * .09, gap = W / n * .62; if (b > a) { x = l.map(i => m + (i.at - a) / (b - a) * (W - 2 * m)); for (let i = 1; i < n; i++) x[i] = Math.max(x[i], x[i - 1] + gap); for (let i = n - 1, e = W - m; i >= 0; i--) { x[i] = Math.min(x[i], e); e = x[i] - gap; } const t = V.now; const k = l.findIndex(i => i.at > t); if (t && k > 0) now = x[k - 1] + (x[k] - x[k - 1]) * (t - l[k - 1].at) / (l[k].at - l[k - 1].at); } }
    if (now !== null && x.every(v => Math.abs(v - now) > 16)) { const e = el('div', 'nowm'); e.style.left = now + 'px'; g.append(e); }
    l.forEach((i, k) => { const up = k % 2 === 0, near = l.map((_, j) => j).filter(j => j !== k && j % 2 === k % 2).map(j => Math.abs(x[j] - x[k])), w = Math.min(270, W, Math.min(...near, 290) - 12), right = x[k] - 24 + w > W, left = Math.max(0, right ? x[k] + 24 - w : x[k] - 24), d = el('div', 'dot' + (i.next ? ' next' : '')), s = el('div', 'stem'), e = hit(i, 'pin' + (up ? ' up' : '') + (right ? ' rt' : '')); d.style.left = s.style.left = x[k] + 'px'; s.style.cssText += up ? `;bottom:calc(50% + 7px);height:12px` : `;top:calc(50% + 8px);height:12px`; e.style.cssText = `left:${left}px;width:${w}px;${up ? 'bottom:calc(50% + 20px)' : 'top:calc(50% + 21px)'};max-height:${H - 22}px`;
      const top = mail() ? clip('g', i.big) : el('span', 'g t', i.big); if (!mail()) top.append(el('small', '', V.days ? i.day : i.small)); e.append(top, clip('h', i.title)); if (mail()) e.append(el('small', '', i.note)); g.append(s, d, e); }); return g;
  },
  one: () => { const i = V.items[page], g = el('div', 'one'), e = hit(i, 'mid'), ar = (by, d, say) => { const b = el('button', 'ib'); b.type = 'button'; b.setAttribute('aria-label', say); b.innerHTML = `<svg width="22" height="22" viewBox="0 0 22 22"><path d="${d}"/></svg>`; b.disabled = page + by < 0 || page + by >= pages(); b.style.visibility = pages() > 1 ? '' : 'hidden'; b.onclick = () => step(by); return b; }; e.append(...(mail() ? [] : [el('span', 'd', i.day)]), mail() ? clip('g', i.big) : el('span', 'g t', i.big), clip('h', i.title), el('span', 'o t', [i.small, i.note].filter(Boolean).join(', '))); g.append(ar(-1, 'M14 4l-7 7 7 7', 'Previous'), e, ar(1, 'M8 4l7 7-7 7', 'Next')); return g; }
};
function draw() {
  if (!V) return; document.body.className = V.kind === 'mail' ? 'mail' : ''; $('t').textContent = V.title; $('sub').textContent = V.sub; const pinBtn = $('pin'); if (pinBtn) pinBtn.style.display = V.kind === 'quiz' ? 'none' : ''; const rng = $('rng'); if (rng) { rng.classList.toggle('on', V.kind === 'cal'); rng.querySelectorAll('.rbtn').forEach(b => { const on = b.dataset.r === V.range; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }); } const c = $('c'), nav = $('nav'); c.replaceChildren(); if (V.kind === 'quiz') { nav.className = ''; return quiz(c); }
  if (reading) { $('t').textContent = reading.big; $('sub').textContent = reading.note; nav.className = ''; const r = el('div'), p = el('p', '', reading.text || 'One moment, reading it for you\u2026'), b = el('button', '', 'Back'); r.id = 'r'; p.setAttribute('aria-live', 'polite'); p.tabIndex = 0; b.type = 'button'; b.onclick = back; r.append(p, b); c.append(r); return; }
  if (V.kind === 'cal' && !V.items.length) { nav.className = ''; c.append(el('div', 'empty-cal', 'Nothing scheduled for this range.')); return; }
  const many = pages() > 1; nav.className = many ? 'on' : ''; nav.replaceChildren(); if (many) { if (look !== 'one') nav.append(arrow(-1)); if (pages() <= 8) for (let i = 0; i < pages(); i++) nav.append(el('i', i === page ? 'on' : '')); else nav.append(el('span', '', `${page + 1} of ${pages()}`)); if (look !== 'one') nav.append(arrow(1)); }
  const g = DRAW[look](c); if (animate) { g.classList.add('in'); [...g.children].forEach((e, i) => { e.style.animationDelay = Math.min(i, 10) * 28 + 'ms'; }); } c.append(g);
}
const arrow = by => { const b = el('button', 'ib'); b.type = 'button'; b.setAttribute('aria-label', by > 0 ? 'More' : 'Back'); b.innerHTML = `<svg width="18" height="18" viewBox="0 0 22 22"><path d="${by > 0 ? 'M8 4l7 7-7 7' : 'M14 4l-7 7 7 7'}"/></svg>`; b.disabled = page + by < 0 || page + by >= pages(); b.onclick = () => step(by); return b; };
const step = by => {
  if (isMailSplit()) {
    const idx = Math.max(0, V.items.findIndex(i => i.id === mailSel)), next = idx + by;
    if (next < 0 || next >= V.items.length) return;
    mailSel = V.items[next].id; animate = false; draw(); animate = true;
    $('c').querySelector('.mrow.on')?.scrollIntoView({ block: 'nearest' });
    alfred.send('peek', { op: 'use' }); return;
  }
  const p = page + by; if (p < 0 || p >= pages()) return; page = p; reading = null; draw(); alfred.send('peek', { op: 'use' });
}, back = () => { reading = null; draw(); };
function read(i) { reading = { ...i, text: '' }; draw(); alfred.send('peek', { op: 'read', id: i.id }); }
const shut = () => { $('p').className = ''; setTimeout(() => alfred.send('peek', { op: 'gone' }), 210); };
alfred.on('peek', v => {
  if (v.op === 'show') { V = v.view; look = DRAW[v.look] ? v.look : 'cards'; per = v.per; page = 0; reading = null; clearConfirm(); mailCache.clear(); mailAsked.clear(); mailSel = V.items?.[0]?.id ?? 0; mailDetail = false; if (typeof v.pin === 'boolean') setPin(v.pin); if (look === 'one' && V.kind === 'cal') page = Math.max(0, V.items.findIndex(i => i.next)); draw(); requestAnimationFrame(() => requestAnimationFrame(() => { $('p').className = 'on'; })); }
  if (v.op === 'say') sayKo(v.text);
  if (v.op === 'step') step(v.by);
  if (v.op === 'text') {
    mailCache.set(v.id, v.text);
    if (isMailSplit()) {
      if (mailSel === v.id) { const b = $('c').querySelector('.mbody'); if (b) { b.textContent = v.text; b.classList.remove('wait'); } }
    } else if (reading?.id === v.id) { reading.text = v.text; draw(); }
  }
  if (v.op === 'shut') shut();
});
$('pin').onclick = () => { setPin(!pinned); alfred.send('peek', { op: 'pin', on: pinned }); };
$('rng').querySelectorAll('.rbtn').forEach(b => { b.onclick = () => { clearConfirm(); alfred.send('peek', { op: 'range', range: b.dataset.r }); }; });
$('cfy').onclick = () => { const d = pendingDel; clearConfirm(); if (d) alfred.send('peek', { op: 'remove', id: d.id }); };
$('cfn').onclick = clearConfirm;
$('x').onclick = shut; addEventListener('keydown', e => { if (e.key === 'Escape') { if (pendingDel) clearConfirm(); else if (reading) back(); else if (isMailSplit() && mailDetail && innerWidth <= 600) { mailDetail = false; animate = false; draw(); animate = true; } else if (!pinned) shut(); } if (V?.kind === 'quiz') { if (V.opts && /^[1-3]$/.test(e.key)) alfred.send('peek', { op: 'answer', t: e.key }); return; } if (e.key === 'ArrowRight' || (isMailSplit() && e.key === 'ArrowDown')) { e.preventDefault(); step(1); } if (e.key === 'ArrowLeft' || (isMailSplit() && e.key === 'ArrowUp')) { e.preventDefault(); step(-1); } }); document.addEventListener('mouseenter', () => alfred.send('peek', { op: 'in' })); document.addEventListener('mouseleave', () => alfred.send('peek', { op: 'out' }));
addEventListener('resize', () => { const a = animate; animate = false; draw(); animate = a; }); Promise.all([400, 500].map(w => document.fonts.load(w + ' 16px Figtree'))).catch(() => {}).then(() => alfred.send('ready'));
