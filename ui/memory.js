'use strict';
const $ = i => document.getElementById(i), cv = $('c'), g = cv.getContext('2d');
const el = (tag, cls, txt) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (txt !== undefined) n.textContent = txt;
  return n;
};

let L = [], sel = 0, P = [], activeCat = 'All', query = '', sortBy = 'newest';
const CATS = ['All', 'Preferences', 'Rules', 'Habits'];

function catOf(m) {
  if (m && typeof m.cat === 'string' && CATS.includes(m.cat)) return m.cat;
  if (/^butler'?s rule:/i.test(m?.text || '')) return 'Rules';
  return 'Preferences';
}

function visibleList() {
  const q = query.trim().toLowerCase();
  const rows = L.filter(m => {
    const c = catOf(m);
    if (activeCat !== 'All' && c !== activeCat) return false;
    if (q && !(String(m.text || '') + ' ' + c + ' ' + String(m.when || '')).toLowerCase().includes(q)) return false;
    return true;
  });
  if (sortBy === 'most') return [...rows].sort((a, b) => ((b.uses || 0) - (a.uses || 0)));
  if (sortBy === 'least') return [...rows].sort((a, b) => ((a.uses || 0) - (b.uses || 0)));
  return rows;
}

const draw = () => {
  const r = cv.getBoundingClientRect(), d = devicePixelRatio || 1;
  if (!r.width || !r.height) return;
  cv.width = r.width * d; cv.height = r.height * d;
  g.setTransform(d, 0, 0, d, 0, 0);
  const R = Math.min(r.width, r.height) * .33, x0 = r.width / 2, y0 = r.height / 2;
  const M = strengths(L.map(m => [m.dot, m.strength])), b = new Batch(g);
  P = [];
  for (const q of D) {
    const [x, y] = place(q, R, 0), v = M.s[q.i], m = v && L.find(o => o.dot === q.i), on = m && m.id === sel;
    b.add(x0 + x, y0 + y, R * .018 * (v ? 1.5 + v * .5 : 1) * (on ? 2 : 1), v ? .75 + .25 * v : .16, COL.blue, on ? 1 : 0);
    if (m) P.push([x0 + x, y0 + y, m.id]);
  }
  for (const [dot, v] of M.stars) {
    const a = rnd(dot) * TAU, z = R * (1.58 + rnd(dot + 5000) * .11), m = L.find(o => o.dot === dot);
    if (!m) continue;
    const x = x0 + z * Math.cos(a), y = y0 + z * Math.sin(a);
    b.add(x, y, R * .018 * (m.id === sel ? 2.4 : 1.3), .9, COL.blue, m.id === sel ? 1 : 0);
    P.push([x, y, m.id]);
  }
  b.draw();
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#fff'; g.font = `500 ${Math.max(24, R * .48)}px Figtree`;
  g.fillText(L.length, x0, y0 - R * .06);
  g.font = `400 ${Math.max(13, R * .16)}px Figtree`; g.fillStyle = '#aab4c2';
  g.fillText(L.length === 1 ? 'memory' : 'memories', x0, y0 + R * .34);
};

function drawCountsAndCats() {
  const counts = { All: L.length, Preferences: 0, Rules: 0, Habits: 0 };
  for (const m of L) counts[catOf(m)] = (counts[catOf(m)] || 0) + 1;

  const stats = $('stats');
  stats.replaceChildren();
  for (const c of ['Rules', 'Preferences', 'Habits']) {
    const b = el('button', 'sp' + (activeCat === c ? ' on' : ''), `${counts[c]} ${c}`);
    b.type = 'button';
    b.onclick = () => { activeCat = activeCat === c ? 'All' : c; renderAll(); };
    stats.appendChild(b);
  }

  const bar = $('catp');
  bar.replaceChildren();
  for (const c of CATS) {
    const b = el('button', 'cat' + (activeCat === c ? ' on' : ''), `${c} (${counts[c] || 0})`);
    b.type = 'button';
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-selected', String(activeCat === c));
    b.onclick = () => { activeCat = c; renderAll(); };
    bar.appendChild(b);
  }
}

function drawList() {
  const list = visibleList();
  const ul = $('l');
  if (!L.length) {
    ul.replaceChildren(el('li', 'empty', 'Nothing yet. Write \u201cRemember that\u2026\u201d in the chat.'));
    return;
  }
  if (!list.length) {
    ul.replaceChildren(el('li', 'empty', 'No memories match this filter.'));
    return;
  }
  ul.replaceChildren(...list.map(m => {
    const c = catOf(m);
    const li = el('li', m.id === sel ? 'on' : '');
    li.dataset.id = m.id;

    const tx = el('div', 'tx');
    const meta = el('div', 'meta');
    meta.appendChild(el('span', 'cbadge ' + c, c));
    if (m.when) meta.appendChild(el('span', '', m.when));
    tx.append(meta, el('div', 'body', m.text));

    const acts = el('div', 'acts');
    const aiBtn = el('button', 'ai', 'For the AI');
    aiBtn.type = 'button';
    aiBtn.title = 'Move it to the list for the AIs that build Alfred';
    aiBtn.setAttribute('aria-label', 'Move to the AI list: ' + m.text);
    aiBtn.onclick = e => { e.stopPropagation(); alfred.send('toai', m.id); };

    const fgBtn = el('button', 'fg', 'Forget');
    fgBtn.type = 'button';
    fgBtn.setAttribute('aria-label', 'Forget: ' + m.text);
    fgBtn.onclick = e => { e.stopPropagation(); alfred.send('forget', m.id); };

    acts.append(aiBtn, fgBtn);
    li.append(tx, acts);
    li.onmouseenter = () => pick(m.id, false);
    li.onclick = () => pick(m.id, false);
    return li;
  }));
}

const pick = (id, scroll = true) => {
  sel = id;
  draw();
  for (const li of $('l').children) {
    const on = +li.dataset.id === id;
    li.classList.toggle('on', on);
    if (on && scroll) li.scrollIntoView({ block: 'nearest' });
  }
};

function renderAll() {
  $('t').textContent = L.length ? `Memories, ${L.length}` : 'Memories';
  drawCountsAndCats();
  drawList();
  draw();
}

cv.onclick = e => {
  const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
  const n = P.map(p => [Math.hypot(p[0] - x, p[1] - y), p[2]]).sort((a, b) => a[0] - b[0])[0];
  if (n && n[0] < 24) {
    const hit = L.find(m => m.id === n[1]);
    if (hit && activeCat !== 'All' && catOf(hit) !== activeCat) {
      activeCat = 'All';
      renderAll();
    }
    pick(n[1], true);
  }
};

$('q').oninput = e => { query = e.target.value; drawList(); };
$('msort').onchange = e => { sortBy = e.target.value; drawList(); };
$('x').onclick = () => alfred.send('close');
addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    if ($('q').value) { $('q').value = ''; query = ''; drawList(); }
    else alfred.send('close');
  }
});

alfred.on('memories', l => {
  L = Array.isArray(l) ? l : [];
  renderAll();
});

addEventListener('resize', draw);
Promise.all([400, 500].map(w => document.fonts.load(w + ' 16px Figtree'))).then(() => alfred.send('ready'));

// Habits he noticed and is not allowed to remember yet
alfred.on('maybe', l => {
  const b = $('maybe');
  b.hidden = !l.length;
  b.replaceChildren(
    el('h2', '', l.length === 1 ? 'Shall I remember this?' : 'Shall I remember these?'),
    ...l.map(m => {
      const p = document.createElement('div'), s = el('span', '', m.text), y = el('button', 'yes', 'Yes'), n = el('button', '', 'No');
      y.type = 'button'; n.type = 'button';
      y.setAttribute('aria-label', 'Yes, remember: ' + m.text);
      n.setAttribute('aria-label', 'No, forget: ' + m.text);
      y.onclick = () => alfred.send('maybe', { id: m.id, yes: true });
      n.onclick = () => alfred.send('maybe', { id: m.id, yes: false });
      p.append(s, y, n);
      return p;
    })
  );
  draw();
});
