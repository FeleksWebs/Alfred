'use strict';
const $ = i => document.getElementById(i), log = $('log'), still = matchMedia('(prefers-reduced-motion: reduce)'), TAU = Math.PI * 2;
let queue = Promise.resolve(), pillT = 0, memId = 0, typing = 0, cards = [], beat = 0;
const down = () => { log.scrollTop = 1e6; }, el = (c, t) => { const d = document.createElement('div'); d.className = c; if (t) d.textContent = t; return d; };
// Formats Alfred's messages visually (bullet points, numbered items, bold lead-ins) using plain DOM nodes only.
const hasList = s => /(?:^|\n)\s*(?:[-\u2022*]\s+\S|\d{1,2}\.\s+\S)/.test(String(s || ''));
function fillLine(node, text) {
  const m = text.match(/^([^\n:]{2,64}:)(\s+[\s\S]+)$/);
  if (m && !/^https?:/i.test(m[1])) {
    const b = document.createElement('strong'); b.className = 'bk'; b.textContent = m[1];
    node.append(b, document.createTextNode(m[2]));
  } else node.append(document.createTextNode(text));
}
function formatMsg(box, text) {
  const s = String(text || '');
  if (!hasList(s)) { box.classList.remove('rich'); box.textContent = s; return; }
  box.classList.add('rich');
  box.replaceChildren();
  let curList = null, curKind = '', para = [];
  const flushPara = () => {
    if (!para.length) return;
    const p = document.createElement('p'); p.className = 'mp'; p.textContent = para.join('\n');
    box.append(p); para = [];
  };
  const endList = () => { curList = null; curKind = ''; };
  for (const raw of s.split('\n')) {
    const line = raw.trimEnd(), trim = line.trim();
    if (!trim) { flushPara(); endList(); continue; }
    const bm = trim.match(/^(?:[-\u2022*])\s+(.+)$/);
    const nm = !bm && trim.match(/^(\d{1,2})\.\s+(.+)$/);
    if (bm) {
      flushPara();
      if (curKind !== 'ul') { curList = document.createElement('ul'); curList.className = 'bl'; box.append(curList); curKind = 'ul'; }
      const li = document.createElement('li'); fillLine(li, bm[1]); curList.append(li);
    } else if (nm) {
      flushPara();
      if (curKind !== 'ol') { curList = document.createElement('ol'); curList.className = 'nl'; box.append(curList); curKind = 'ol'; }
      const li = document.createElement('li'), badge = document.createElement('span');
      badge.className = 'nn'; badge.textContent = nm[1];
      li.append(badge); fillLine(li, nm[2]); curList.append(li);
    } else {
      endList(); para.push(line);
    }
  }
  flushPara();
}
const put = e => { log.append(e); while (log.children.length > 60) log.firstChild.remove(); down(); return e; };
const send = v => { log.querySelectorAll('.q').forEach(e => e.remove()); open(true); put(el('m me', v)); alfred.send('said', v); };
// buttons for the usual answers; typing always works too
const choices = l => { const d = el(l.length === 2 && l[0] === 'Yes' && l[1] === 'No' ? 'q yn' : 'q'); for (const t of l) { const b = document.createElement('button'); b.textContent = t; if (t === 'Skip') b.className = 'sk'; b.onclick = () => send(t); d.append(b); } put(d); };
const wait = ms => { const m = Math.round(ms / 6e4), s = Math.ceil(ms / 1e3); return s < 60 ? `in ${s} second${s === 1 ? '' : 's'}` : m < 60 ? `in ${m} minute${m === 1 ? '' : 's'}` : null; };
function card(c) {
  if (c.type === 'update') {
    const wrap = el('uc');
    const hd = el('uch'), ttl = document.createElement('b'); ttl.textContent = 'Update Ready';
    hd.append(ttl);
    if (c.version) { const vp = document.createElement('span'); vp.className = 'ucv'; vp.textContent = c.version; hd.append(vp); }
    const eta = document.createElement('span'); eta.className = 'uce'; eta.textContent = (c.eta || '~4 sec') + ' restart';
    hd.append(eta);
    const body = el('ucb');
    const items = Array.isArray(c.items) ? c.items : [];
    const details = [];
    for (const it of items) {
      const row = el('uci');
      const tg = document.createElement('span'); tg.className = 'uct ' + (it.tag || 'NEW'); tg.textContent = it.tag || 'NEW';
      const tx = el('ucx'), main = el('ucm', it.title || '');
      tx.append(main);
      if (it.detail) {
        const det = el('ucd', it.detail); det.hidden = true;
        details.push(det); tx.append(det);
      }
      row.append(tg, tx);
      body.append(row);
    }
    if (details.length) {
      let openDet = false;
      const tog = document.createElement('button'); tog.type = 'button'; tog.className = 'uctog'; tog.textContent = 'Show details';
      tog.onclick = () => {
        openDet = !openDet;
        for (const d of details) d.hidden = !openDet;
        tog.textContent = openDet ? 'Hide details' : 'Show details';
        down();
      };
      body.append(tog);
    }
    const ft = el('ucf');
    const goBtn = document.createElement('button'); goBtn.type = 'button'; goBtn.className = 'pri'; goBtn.textContent = 'Restart now';
    const noBtn = document.createElement('button'); noBtn.type = 'button'; noBtn.textContent = 'Later';
    goBtn.onclick = () => { ft.remove(); send('Yes'); };
    noBtn.onclick = () => { ft.remove(); send('No'); };
    ft.append(goBtn, noBtn);
    wrap.append(hd, body, ft);
    put(wrap);
    return;
  }
  if (c.type === 'list') { if (!c.items.length) return; if (desk && c.items.every(i => desk.list.some(x => x.id === i.id))) { fold(false); return; } const d = el('cd ls'); for (const i of c.items) { const l = document.createElement('label'), k = document.createElement('input'), s = document.createElement('span'); k.type = 'checkbox'; k.dataset.id = i.id; s.textContent = i.text; k.onchange = () => { if (k.checked) { k.disabled = true; alfred.send('tick', i.id); } }; l.append(k, s); d.append(l); } put(d); return; }
  const d = el('cd'); d.innerHTML = '<canvas></canvas><div><b></b><small></small></div><button>Undo</button>'; d.querySelector('b').textContent = c.text; d.querySelector('button').onclick = () => { cards = cards.filter(x => x.d !== d); d.remove(); alfred.send('unremind', c.id); }; put(d); cards.push({ ...c, d }); clocks();
}
const ring = (cv, p, col, think) => { const z = cv.clientWidth, r = devicePixelRatio || 1; if (!z) return; if (cv.width !== Math.round(z * r)) cv.width = cv.height = Math.round(z * r); const g = cv.getContext('2d'); g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, z, z); for (let j = 0; j < 3; j++) for (let i = 0; i < 26; i++) { const f = (i + j % 2 / 2) / 26, a = f * TAU - Math.PI / 2, k = think === null ? (f < p ? 1 : 0) : Math.max(0, 1 - ((think - f) % 1 + 1) % 1 * 2), q = z * (.3 + j * .075); g.globalAlpha = .28 + .72 * k; g.fillStyle = k ? col : '#fff'; g.beginPath(); g.arc(z / 2 + q * Math.cos(a), z / 2 + q * Math.sin(a), z * (.019 + .008 * k), 0, TAU); g.fill(); } };
// the ring in a reminder empties until its time comes, then it turns green
function clocks() { clearTimeout(beat); const n = Date.now(); let live = false; for (const c of cards) { const left = c.at - n, t = new Date(c.at), at = `${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`; if (left > 0) live = true; const w = wait(Math.max(0, left)), day = t.toDateString() === new Date().toDateString() ? 'today' : t.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }); c.d.querySelector('small').textContent = left <= 0 ? `It was at ${at}` : w ? `${w}, at ${at}` : `${day} at ${at}`; if (left <= 0) c.d.querySelector('button').hidden = true; ring(c.d.querySelector('canvas'), left <= 0 ? 1 : left / Math.max(1, c.at - c.from), left <= 0 ? '#4fd18b' : '#fff', null); } if (live && !document.hidden) beat = setTimeout(clocks, 1000); }
document.addEventListener('visibilitychange', clocks);
// The desk under the talk: the next reminder and the jobs. The top line and its colour say what he is doing.
let desk = null, folded = false, doing = { mode: 'calm', text: '' }; try { folded = localStorage.getItem('todo') === 'folded'; } catch { /* starts open */ }
const fold = v => { folded = v; try { localStorage.setItem('todo', v ? 'folded' : 'open'); } catch { /* only for now */ } $('tl').hidden = v; $('th').setAttribute('aria-expanded', !v); };
$('th').onclick = () => fold(!folded); fold(folded);
const box = i => { const l = document.createElement('label'), k = document.createElement('input'), s = document.createElement('span'); k.type = 'checkbox'; k.checked = i.done; s.textContent = i.text; k.onchange = () => alfred.send(k.checked ? 'tick' : 'untick', i.id); l.append(k, s); return l; };
alfred.on('unfold', () => fold(false)); alfred.on('desk', o => { doing = o; const same = desk && JSON.stringify(desk.list) === JSON.stringify(o.list); desk = o; if (!same) $('tl').replaceChildren(...o.list.map(box)); $('tc').textContent = `${o.list.filter(i => i.done).length} / ${o.list.length}`; $('td').hidden = !o.list.length; $('nx').hidden = !o.next; $('nx').lastElementChild.textContent = o.next || ''; $('desk').hidden = !o.list.length && !o.next; $('job').hidden = !o.job; if (o.job) { $('job').firstElementChild.textContent = o.job.pct === null ? o.job.name : `${o.job.name}, ${o.job.pct}%`; $('job').classList.toggle('pc', o.job.pct !== null); $('job').style.setProperty('--p', (o.job.pct || 0) + '%'); } status(); });
const show = r => queue = queue.then(async () => {
  log.querySelectorAll('.q').forEach(e => e.remove()); log.querySelectorAll('.al').forEach(e => e.classList.add('old')); const p = put(el('m al')); open(true); typing = 1; status();
  if (still.matches) formatMsg(p, r.t); else { const step = r.t.length > 220 ? 3 : r.t.length > 120 ? 2 : 1; for (let n = step; n < r.t.length; n += step) { formatMsg(p, r.t.slice(0, n)); down(); await new Promise(f => setTimeout(f, r.t.length > 120 ? 9 : 16)); } formatMsg(p, r.t); }
  typing = 0; status(); if (r.card) card(r.card); if (r.choices?.length) choices(r.choices); down();
});
alfred.on('mine', t => queue = queue.then(() => { log.querySelectorAll('.q').forEach(e => e.remove()); open(true); put(el('m me', t)); }));
// the local AI's words arrive bit by bit
let live = null; alfred.on('part', o => queue = queue.then(() => { if (!live) { if (o.end && !o.t) { typing = 0; status(); return; } log.querySelectorAll('.q').forEach(e => e.remove()); log.querySelectorAll('.al').forEach(e => e.classList.add('old')); open(true); live = put(el('m al')); typing = 1; status(); } const near = log.scrollHeight - log.scrollTop - log.clientHeight < 60; formatMsg(live, o.t || '\u2026'); status(); if (near) down(); if (o.end) { live = null; typing = 0; status(); if (o.card) card(o.card); if (o.choices?.length) choices(o.choices); if (near) down(); } }));
document.querySelector('form').onsubmit = e => { e.preventDefault(); const v = $('m').value.trim(); if (!v) return; $('m').value = ''; $('go').classList.remove('on'); send(v); };
const pn = $('pn'), sz = $('sz'), rz = $('rz'), PAD = 26, DEF_W = 400, DEF_H = 440, MIN_W = 320, MIN_H = 260;
let openW = DEF_W, openH = DEF_H, maxW = 720, maxH = 820, curH = 0, collapsedH = 104;
let expAnim = null, resizing = false, pillars = [], waveT = 0, fxRaf = 0, fxLast = 0;
const easeOut = t => 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3), clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const showSize = (w, h) => { sz.textContent = `${Math.round(w)} × ${Math.round(h)}`; };
const sendSize = (w, h, oh, save = false) => alfred.send('chatsize', { w: Math.round(w), h: Math.round(h), openH: Math.round(oh), save });
function spawnPillars(opening) {
  if (still.matches) return;
  for (let i = 0; i < 28; i++) pillars.push({ left: i % 2 === 0, slot: Math.floor(i / 2) / 14, life: 0, max: .48, up: opening });
  runFx();
}
function runFx() {
  if (fxRaf) return;
  fxLast = performance.now();
  fxRaf = requestAnimationFrame(stepFx);
}
function stepFx(now) {
  fxRaf = 0;
  const dt = Math.min(.05, (now - fxLast) / 1000) || .016; fxLast = now;
  if (expAnim) {
    const a = expAnim, p = Math.max(0, Math.min(1, (now - a.t0) / a.dur)), e = easeOut(p);
    curH = a.fromH + (a.toH - a.fromH) * e;
    pn.style.height = Math.round(curH) + 'px';
    if (a.opening) down();
    if (p >= 1) {
      expAnim = null;
      if (a.opening) { pn.style.height = openH + 'px'; down(); clocks(); }
      else { pn.classList.remove('open'); pn.style.height = ''; alfred.send('height', Math.ceil($('all').getBoundingClientRect().height)); }
    }
  }
  if (now01 >= 1) {
    const W = innerWidth, H = innerHeight, d = devicePixelRatio || 1;
    if (fc.width !== Math.round(W * d) || fc.height !== Math.round(H * d)) { fc.width = Math.round(W * d); fc.height = Math.round(H * d); fc.style.width = W + 'px'; fc.style.height = H + 'px'; }
    fg.setTransform(d, 0, 0, d, 0, 0); fg.clearRect(0, 0, W, H);
    const r = pn.getBoundingClientRect();
    // Option D twin dotted pillars rising/descending along both edges
    for (let i = pillars.length - 1; i >= 0; i--) {
      const pt = pillars[i]; pt.life += dt;
      if (pt.life >= pt.max) { pillars.splice(i, 1); continue; }
      const u = pt.life / pt.max, al = Math.sin(u * Math.PI) * .95;
      const x = pt.left ? r.left - 1 : r.right + 1;
      const f = pt.up ? 1 - (pt.slot * .85 + u * .35) : (pt.slot * .85 + u * .35);
      const y = r.top + f * r.height;
      if (y >= r.top - 4 && y <= r.bottom + 4) {
        fg.globalAlpha = al; fg.fillStyle = pt.left ? '#6ea8fe' : '#eef1f5';
        fg.beginPath(); fg.arc(x, y, 1.5, 0, TAU); fg.fill();
      }
    }
    // Option D edge-rail light-wave dots flowing outward from the dragged corner
    if (resizing && !still.matches) {
      waveT += dt * 4.6;
      const c = spot.corner || 'tl', topE = c === 'tl' || c === 'tr', leftE = c === 'tl' || c === 'bl';
      const yH = topE ? r.top - 1 : r.bottom + 1, xV = leftE ? r.left - 1 : r.right + 1;
      for (let k = 10; k < r.width - 14; k += 12) {
        const w = .25 + .75 * Math.max(0, Math.sin(waveT - k * .035));
        fg.globalAlpha = w * .92; fg.fillStyle = w > .7 ? '#eef1f5' : '#6ea8fe';
        fg.beginPath(); fg.arc(leftE ? r.left + k : r.right - k, yH, 1.0 + w * .9, 0, TAU); fg.fill();
      }
      for (let k = 10; k < r.height - 14; k += 12) {
        const w = .25 + .75 * Math.max(0, Math.sin(waveT - k * .035));
        fg.globalAlpha = w * .92; fg.fillStyle = w > .7 ? '#eef1f5' : '#6ea8fe';
        fg.beginPath(); fg.arc(xV, topE ? r.top + k : r.bottom - k, 1.0 + w * .9, 0, TAU); fg.fill();
      }
    }
    fg.globalAlpha = 1;
  }
  if (expAnim || resizing || pillars.length) fxRaf = requestAnimationFrame(stepFx);
}
const open = (on, animate = true) => {
  if (pn.classList.contains('big')) { pn.classList.add('open'); down(); clocks(); return; }
  const was = pn.classList.contains('open');
  $('up').setAttribute('aria-expanded', on); $('up').setAttribute('aria-label', on ? 'Hide the conversation' : 'Show the conversation');
  if (on === was && !expAnim) { if (on) { down(); clocks(); } return; }
  if (!animate || still.matches) {
    expAnim = null; pn.classList.toggle('open', on);
    if (on) { pn.style.height = openH + 'px'; sendSize(openW, openH + PAD, openH, false); down(); clocks(); }
    else { pn.style.height = ''; alfred.send('height', Math.ceil($('all').getBoundingClientRect().height)); }
    return;
  }
  const nowH = Math.round(pn.getBoundingClientRect().height) || collapsedH;
  if (on) {
    if (!was) collapsedH = nowH;
    pn.style.height = nowH + 'px'; pn.classList.add('open');
    sendSize(openW, openH + PAD, openH, false);
    expAnim = { fromH: nowH, toH: openH, dur: 460, t0: performance.now(), opening: true };
    spawnPillars(true); runFx();
  } else {
    expAnim = { fromH: nowH, toH: collapsedH, dur: 360, t0: performance.now(), opening: false };
    spawnPillars(false); runFx();
  }
};
function applyPreset(w, h) {
  openW = clamp(w, MIN_W, maxW); openH = clamp(h, MIN_H, maxH);
  const was = pn.classList.contains('open'), nowH = Math.round(pn.getBoundingClientRect().height) || collapsedH;
  pn.classList.add('open'); $('up').setAttribute('aria-expanded', true); $('up').setAttribute('aria-label', 'Hide the conversation');
  sendSize(openW, openH + PAD, openH, true);
  if (still.matches) { pn.style.height = openH + 'px'; down(); clocks(); return; }
  pn.style.height = (was ? nowH : collapsedH) + 'px';
  expAnim = { fromH: was ? nowH : collapsedH, toH: openH, dur: 420, t0: performance.now(), opening: true };
  spawnPillars(true); runFx();
}
$('ps').querySelectorAll('button').forEach(b => { b.onclick = () => applyPreset(+b.dataset.w, +b.dataset.h); });
rz.ondblclick = () => applyPreset(DEF_W, DEF_H);
rz.onpointerdown = e => {
  e.preventDefault(); rz.setPointerCapture(e.pointerId);
  expAnim = null;
  if (!pn.classList.contains('open')) { pn.classList.add('open'); $('up').setAttribute('aria-expanded', true); }
  const sx = e.screenX, sy = e.screenY, sw = openW, sh = Math.max(MIN_H, Math.round(pn.getBoundingClientRect().height) || openH);
  const c = spot.corner || 'tl';
  resizing = true; pn.classList.add('rz'); sz.classList.add('on'); showSize(sw, sh); runFx();
  let pend = null;
  const flush = () => { if (!pend) return; const p = pend; pend = null; openW = p.w; openH = p.h; pn.style.height = p.h + 'px'; showSize(p.w, p.h); sendSize(p.w, p.h + PAD, p.h, false); down(); };
  const onMove = ev => {
    const dx = ev.screenX - sx, dy = ev.screenY - sy;
    const dw = c === 'tl' || c === 'bl' ? -dx : dx, dh = c === 'tl' || c === 'tr' ? -dy : dy;
    pend = { w: clamp(sw + dw, MIN_W, maxW), h: clamp(sh + dh, MIN_H, maxH) };
    requestAnimationFrame(flush);
  };
  const onUp = () => {
    flush(); resizing = false; pn.classList.remove('rz'); sz.classList.remove('on');
    sendSize(openW, openH + PAD, openH, true);
    rz.removeEventListener('pointermove', onMove); rz.removeEventListener('pointerup', onUp); rz.removeEventListener('pointercancel', onUp);
  };
  rz.addEventListener('pointermove', onMove); rz.addEventListener('pointerup', onUp); rz.addEventListener('pointercancel', onUp);
};
let sir = ''; const mic = () => { document.querySelector('#er em').textContent = doing.mic ? 'Press again to stop' : 'Let go to send'; const on = doing.mode === 'listen', wait = doing.text === 'One moment'; $('mc').className = on ? 'on' : ''; $('mc').disabled = wait; $('mc').setAttribute('aria-pressed', on); $('mc').lastElementChild.textContent = on ? 'Listening, press to stop' : wait ? 'Writing it down' : 'Talk'; };
const status = () => { mic(); const m = doing.mode === 'listen' ? 'listen' : typing || doing.mode === 'busy' ? 'busy' : 'calm'; $('pn').dataset.m = m; const t = m === 'listen' ? 'Listening' : noteNow ? noteNow : typing ? (live && live.textContent === '\u2026' ? 'Thinking' : 'Writing') : doing.text || `At your service${sir ? ', ' + sir : ''}.`; if ($('stt').textContent !== t) $('stt').textContent = t; $('er').children[1].textContent = m === 'listen' ? 'Listening' : 'Hold right Ctrl to talk'; };
// All the things of the right click on his icon, in one place
let bigOn = false, info = { hid: false, folders: [] }, sub = ''; const mn = $('mn'), SHOWS = [['thinking', 'Thinking'], ['question', 'A question'], ['mail', 'News: an email'], ['clock', 'News: calendar'], ['finished', 'A finished job'], ['jobs', 'Three jobs at once'], ['fly', 'Fly to the other monitor'], ['first', 'First start again']];
const go = k => alfred.send('menu', k), btn = (t, f) => { const b = document.createElement('button'); b.textContent = t; b.onclick = f; return b; };
function subs(k) { sub = sub === k ? '' : k; $('sub').hidden = !sub; mn.querySelectorAll('[data-s]').forEach(b => b.setAttribute('aria-expanded', b.dataset.s === sub)); if (!sub) return; if (sub === 'show') $('sub').replaceChildren(...SHOWS.map(([i, t]) => btn(t, () => go('show:' + i)))); else { const p = document.createElement('p'); p.textContent = info.folders.length ? 'He never searches in these. Click one to let him search there again.' : 'There is no private folder yet.'; $('sub').replaceChildren(p, ...info.folders.map((f, i) => btn(f, () => go('search:' + i))), btn('Keep a folder private\u2026', () => go('keep'))); } }
const PLACES = { top: 'always on top', flow: 'comes and goes', hidden: 'hidden' }; let noteT = 0, noteNow = ''; const place = p => { go('place:' + p); noteNow = p === 'top' ? 'Always on top' : p === 'flow' ? 'Comes and goes' : 'Circle hidden'; clearTimeout(noteT); noteT = setTimeout(() => { noteNow = ''; status(); }, 2200); status(); };
$('pl').onclick = () => place({ flow: 'top', top: 'hidden', hidden: 'flow' }[info.place] || 'top'); mn.querySelectorAll('[data-pl]').forEach(b => { b.onclick = () => place(b.dataset.pl); });
const menuOn = on => { if (sub) subs(sub); pn.classList.toggle('mo', on); mn.hidden = !on; $('mb').setAttribute('aria-expanded', on); if (on) open(true); };
$('mb').onclick = () => menuOn(mn.hidden); $('fs').onclick = () => go(bigOn ? 'small' : 'big'); $('bi').onclick = () => go('bugs');
mn.querySelectorAll('[data-k]').forEach(b => { b.onclick = () => { if (b.dataset.k === 'quit' && !b.classList.contains('sure')) { b.classList.add('sure'); b.textContent = 'Really quit?'; setTimeout(() => { b.classList.remove('sure'); b.textContent = 'Quit Alfred'; }, 4000); return; } go(b.dataset.k); }; }); mn.querySelectorAll('[data-s]').forEach(b => { b.onclick = () => subs(b.dataset.s); });
alfred.on('menu', o => { info = o; const n = PLACES[o.place]; $('pl').dataset.p = o.place; $('pl').title = `The circle: ${n}. Click to change.`; $('pl').setAttribute('aria-label', `The circle: ${n}`); mn.querySelectorAll('[data-pl]').forEach(b => b.setAttribute('aria-pressed', b.dataset.pl === o.place)); if (sub === 'keep') { sub = ''; subs('keep'); } const bi = $('bi'); if (bi) { bi.hidden = !o.dev; const bd = bi.querySelector('i'); if (bd) { const c = Number(o.bugsNew) || 0; bd.hidden = c <= 0; bd.textContent = c > 9 ? '9+' : String(c); } } });
alfred.on('big', on => { if (on === bigOn) return; bigOn = on; expAnim = null; pn.classList.toggle('big', on); $('fs').setAttribute('aria-label', on ? 'Small chat' : 'Big chat'); $('fs').title = on ? 'Small chat' : 'Big chat'; if (on) { pn.classList.add('open'); pn.style.height = ''; } else if (pn.classList.contains('open')) { pn.style.height = openH + 'px'; sendSize(openW, openH + PAD, openH, false); } menuOn(false); down(); clocks(); });
$('up').onclick = () => open(!$('pn').classList.contains('open')); $('cl').onclick = () => alfred.send('close');
$('m').oninput = () => $('go').classList.toggle('on', !!$('m').value.trim());
addEventListener('keydown', e => { if (e.key === 'Escape') { if (step) report(step - 1); else alfred.send('close'); } });
document.querySelector('#pill button').onclick = () => { $('pill').hidden = true; alfred.send('unremember', memId); };
alfred.on('reply', show); alfred.on('old', o => { o.log.forEach(([t, me]) => { const d = put(el(me ? 'm me' : 'm al old')); if (me) d.textContent = t; else formatMsg(d, t); }); [...log.querySelectorAll('.al')].at(-1)?.classList.remove('old'); sir = o.sir; status(); if (o.choices) { choices(o.choices); open(true); } }); // The dots of the round button fly out and build the chat. When it closes they fly back.
const fc = $('fly'), fg = fc.getContext('2d'), N = 312, ease = x => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); }, rnd = i => { const v = Math.sin(i * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };
let spot = { right: true, bottom: true, corner: 'tl', x: 34, y: 38 };
alfred.on('spot', s => { spot = s; document.body.classList.toggle('top', !s.bottom); document.body.dataset.c = s.corner || 'tl'; if (s.maxW) maxW = s.maxW; if (s.maxH) maxH = s.maxH; });
alfred.on('chatsize', s => { if (s.w) openW = s.w; if (s.h) openH = s.h; if (s.maxW) maxW = s.maxW; if (s.maxH) maxH = s.maxH; if (pn.classList.contains('open') && !expAnim && !resizing) pn.style.height = openH + 'px'; });
let flight = 0, now01 = 0; // 0 = button, 1 = chat
const edge = (r, f) => { const c = 12, w = r.width - 2 * c, h = r.height - 2 * c, a = Math.PI * c / 2, P = 2 * (w + h) + 4 * a; let d = f * P; for (const [L, x, y, dx, dy, cx, cy, s] of [[w, c, 0, 1, 0], [a, 0, 0, 0, 0, r.width - c, c, -.25], [h, r.width, c, 0, 1], [a, 0, 0, 0, 0, r.width - c, r.height - c, 0], [w, r.width - c, r.height, -1, 0], [a, 0, 0, 0, 0, c, r.height - c, .25], [h, 0, r.height - c, 0, -1], [a, 0, 0, 0, 0, c, c, .5]]) { if (d <= L) return cx === undefined ? [r.left + x + dx * d, r.top + y + dy * d] : [r.left + cx + c * Math.cos((s + d / L / 4) * TAU), r.top + cy + c * Math.sin((s + d / L / 4) * TAU)]; d -= L; } return [r.left + c, r.top]; };
function paintFly(p, out) {
  const W = innerWidth, H = innerHeight, d = devicePixelRatio || 1; if (fc.width !== Math.round(W * d) || fc.height !== Math.round(H * d)) { fc.width = Math.round(W * d); fc.height = Math.round(H * d); fc.style.width = W + 'px'; fc.style.height = H + 'px'; } fg.setTransform(d, 0, 0, d, 0, 0); fg.clearRect(0, 0, W, H);
  const x0 = spot.right ? W - spot.x : spot.x, y0 = spot.bottom ? H - spot.y : spot.y, r = $('pn').getBoundingClientRect(), disc = 1 - ease(p / .22); if (disc > 0) { fg.globalAlpha = disc; fg.fillStyle = '#1c1e23'; fg.strokeStyle = '#4a4f5a'; fg.beginPath(); fg.arc(x0, y0, 23.5, 0, TAU); fg.fill(); fg.stroke(); }
  for (let i = 0; i < N; i++) { const j = i % 3, a = (Math.floor(i / 3) % 24 + j % 2 / 2) / 24 * TAU, ax = x0 + (9.6 + j * 2.6) * Math.cos(a), ay = y0 + (9.6 + j * 2.6) * Math.sin(a), [bx, by] = edge(r, (i + .5) / N), wait = rnd(i) * .28, q = ease((p - wait) / .62), sw = Math.sin(q * Math.PI) * (26 + 50 * rnd(i + 500)) * (i % 2 ? 1 : -1), an = Math.atan2(by - ay, bx - ax) + Math.PI / 2, x = ax + (bx - ax) * q + Math.cos(an) * sw, y = ay + (by - ay) * q + Math.sin(an) * sw; fg.globalAlpha = p > .8 ? 1 - ease((p - .8) / .2) : .95; fg.fillStyle = '#fff'; fg.beginPath(); fg.arc(x, y, .85 + .75 * Math.sin(q * Math.PI) + .35 * q, 0, TAU); fg.fill(); }
  fg.globalAlpha = 1; const op = ease((p - .5) / .4); $('pn').style.opacity = op; $('pn').style.pointerEvents = p > .6 ? '' : 'none'; rz.style.opacity = op; rz.style.pointerEvents = p > .6 ? '' : 'none'; if (p >= 1) fg.clearRect(0, 0, W, H);
}
function fly(to, done) { const me = ++flight, from = now01, T = (to ? 760 : 520) * Math.abs(to - from), t0 = performance.now(); if (still.matches || !T) { now01 = to; paintFly(to); done?.(); return; } const f = t => { if (me !== flight) return; const k = Math.max(0, Math.min(1, (t - t0) / T)); now01 = from + (to - from) * k; paintFly(now01); if (k < 1) requestAnimationFrame(f); else done?.(); }; requestAnimationFrame(f); }
// Reporting a problem: first the words, then the whole report as it will go out, with private bits already taken out
let step = 0, words = '';
const report = (n, o = {}) => { step = n; const on = n > 0, two = n === 2; $('pn').classList.toggle('rp', on); $('rp').hidden = !on; $('rp').classList.toggle('b', two); $('bg').setAttribute('aria-expanded', on); alfred.send('reporting', on); if (!on) { $('m').focus(); return; } open(true);
  $('rh').textContent = two ? 'Is there anything private in this?' : 'What went wrong?'; $('rc').hidden = two; $('ra').textContent = two ? 'Back' : 'Cancel'; $('rb').textContent = two ? 'Nothing private, send it' : 'Next'; $('rt').value = two ? o.text : words; $('rw').hidden = !two; $('rw').className = o.topics?.length ? 'wn' : '';
  if (two) $('rw').textContent = `${o.hidden ? `I took out ${o.hidden}. ` : ''}${o.topics?.length ? `It mentions ${o.topics.join(' and ')}. ` : ''}Exactly this goes to your online AI. You can change it. I cannot spot every name, so please look.`; ready(); $('rt').focus(); $('rt').scrollTop = 0; if (two) $('rt').setSelectionRange(0, 0); };
const ready = () => { $('rb').disabled = !$('rt').value.trim() && !(step === 1 && $('rk').checked); };
$('rt').oninput = () => { if (step === 1) words = $('rt').value; ready(); }; $('rk').onchange = ready;
$('mc').onclick = () => alfred.send('mic', true);
$('bg').onclick = () => report(step ? 0 : 1); $('ra').onclick = () => report(step === 2 ? 1 : 0);
$('rb').onclick = () => { if (step === 1) return alfred.send('draft', { what: words, chat: $('rk').checked }); const v = $('rt').value; words = ''; $('rk').checked = false; report(0); alfred.send('report', v); };
alfred.on('draft', o => { if (step === 1) report(2, o); }); alfred.on('report', o => { if (o.text) words = o.text; report(1); });
alfred.on('dictate', t => { const b = $('rt'); b.value = (b.value.trim() ? b.value.trimEnd() + ' ' : '') + t; b.oninput(); b.scrollTop = 1e6; });
alfred.on('leave', () => { expAnim = null; resizing = false; pillars = []; pn.classList.remove('rz'); sz.classList.remove('on'); fly(0, () => alfred.send('left')); });
alfred.on('focus', o => { sir = o.sir; status(); if (o.fresh && !log.querySelector('.q')) open(false, false); $('m').focus(); down(); requestAnimationFrame(() => requestAnimationFrame(() => fly(1))); });
alfred.on('alive', a => { cards = cards.filter(c => { if (c.at > Date.now() && !a.reminders.includes(c.id)) { c.d.remove(); return false; } return true; }); log.querySelectorAll('.ls input[data-id]').forEach(i => { const open = a.todo.includes(+i.dataset.id); i.checked = !open; i.disabled = !open; }); });
alfred.on('remembered', ({ id, text, title }) => { memId = id; document.querySelector('#pill b').textContent = title || 'Alfred will remember that'; $('pill').hidden = false; document.querySelector('#pill small').textContent = text; clearTimeout(pillT); pillT = setTimeout(() => { $('pill').hidden = true; }, 9000); });
new ResizeObserver(() => { if (expAnim || resizing || pn.classList.contains('open')) return; alfred.send('height', Math.ceil($('all').getBoundingClientRect().height)); down(); }).observe($('all'));
status(); alfred.send('ready');
