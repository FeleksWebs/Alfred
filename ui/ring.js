'use strict';
const $ = i => document.getElementById(i), cv = $('c'), g = cv.getContext('2d'), still = matchMedia('(prefers-reduced-motion: reduce)');
let S = { show: false, fade: null, R: 96, dots: [], jobs: [], dim: false, label: '', quiet: false, green: false, shape: null, hear: false, look: {} }, M = strengths([]);
let W = 0, H = 0, ph = 0, last = 0, vis = 0, op = .95, gv = 0, mo = 0, hv = 0, pr = 0, rip = 1, form = 1, born = 1, bornFor = 2, hidAt = -1e9, flash = new Map(), shapeWas = 'mail', timer = 0, raf = 0, asleep = true, sayTok = 0, frames = 0, fadedSent = false;
const shadeCache = { k: '', g: null }, pressCache = { k: '', g: null };
const L = new Light();
// His voice: how loud he is, 30 times a second, from the moment the sound starts
let sv = 0, V = null, lv = 0, tv = 0; alfred.on('voice', v => { V = v; wake(); }); const loud = () => { if (!V) return 0; const i = (Date.now() - V.at) / 1000 * 30; if (i > V.env.length + 25) { V = null; return 0; } return i < 0 ? 0 : V.env[Math.floor(i)] || 0; };
/** He comes out of the middle. After a short break, such as a screenshot, it goes faster. */
// going: how far an ending is (-1: none). trial: he shows a version of it and comes back by himself
let going = -1, goFor = 1, goAs = null, trial = 0; let inAs = IN.whirl; const inNow = () => inAs, one = k => { const v = S.look[k], l = S.look.pool?.[k] || []; return v === 'mix' && l.length ? l[Math.floor(Math.random() * l.length)] : v; };
const leave = (how, again = 0) => { const o = OUT[how] || OUT.fade; if (!o || still.matches || S.shape || vis < .3) return false; going = Math.max(0, going); goAs = o; goFor = 1.7 * o.t; trial = again; born = 1; return true; };
const birth = s => { if (still.matches || S.shape) return false; going = -1; trial = 0; born = 0; inAs = IN[one('in')] || IN.whirl; bornFor = s * inNow().t; vis = 1; op = 1; form = 1; return true; };
const fit = () => { const d = devicePixelRatio || 1; W = Math.min(600, innerWidth); H = innerHeight; cv.style.left = Math.round((innerWidth - W) / 2) + 'px'; dayKey = ''; shadeCache.k = ''; pressCache.k = ''; cv.width = Math.round(W * d); cv.height = Math.round(H * d); cv.style.width = W + 'px'; cv.style.height = H + 'px'; g.setTransform(d, 0, 0, d, 0, 0); wake(); };
// Today: a curve that follows his ring, with the past, the next thing and the one after it. The to-do boxes stand apart, under the curve.
let dayKey = '', open = false, spotKey = '';
function drawDay() {
  const o = S.day, el = $('day'), key = JSON.stringify([o, S.R, innerWidth]), seen = !!o && S.show && !S.shape && form >= 1 && born > .75; if (open && !(o?.list || []).length) open = false; el.classList.toggle('on', seen && !open); $('todo').classList.toggle('on', seen && !open && !!o.todo.length); $('block').classList.toggle('on', seen && open); if (!o || key === dayKey) { tellSpots(); return; } dayKey = key; el.innerHTML = '<defs><linearGradient id="sh"><stop offset="0" stop-color="#0e0f13" stop-opacity="0"/><stop offset=".09" stop-color="#0e0f13" stop-opacity=".5"/><stop offset=".8" stop-color="#0e0f13" stop-opacity=".42"/><stop offset="1" stop-color="#0e0f13" stop-opacity="0"/></linearGradient></defs>';
  const NS = 'http://www.w3.org/2000/svg', k = S.R / 96, x0 = innerWidth / 2, y0 = midY(), r = S.R * 1.92, add = (n, a, t) => { const e = document.createElementNS(NS, n); for (const [q, v] of Object.entries(a)) e.setAttribute(q, v); if (t !== undefined) e.textContent = t; el.append(e); return e; }, P = d => [x0 + r * Math.cos(d * PI / 180), y0 + r * Math.sin(d * PI / 180)], room = x => innerWidth - 14 - x;
  const arc = (a, b, c) => { const [x1, y1] = P(a), [x2, y2] = P(b); add('path', { d: `M${x1} ${y1}A${r} ${r} 0 0 1 ${x2} ${y2}`, fill: 'none', 'stroke-linecap': 'round', ...c }); };
  // Long text goes on to a second line. Only when that is not enough it ends in three dots.
  const probe = add('text', { x: -999, y: -999 }), wide = t => { probe.textContent = t; return probe.getComputedTextLength(); }, cut = (t, w) => { if (wide(t) <= w) return t; while (t.length > 3 && wide(t + '\u2026') > w) t = t.slice(0, -1); return t.trimEnd() + '\u2026'; };
  const wrap = (t, w) => { if (wide(t) <= w) return [t]; let a = ''; const l = t.split(' '); while (l.length && wide((a + ' ' + l[0]).trim()) <= w) a = (a + ' ' + l.shift()).trim(); return a ? [a, cut(l.join(' '), w)] : [cut(t, w)]; };
  const line = (x, y, time, text, cls, tcls, extra) => { const back = add('rect', { rx: 14, fill: 'url(#sh)' }); let tw = 0; if (time) { const t = add('text', { x, y, class: `t ${tcls}` }, time); tw = t.getComputedTextLength() + 9; } const L = wrap(text, Math.min(room(x + tw), 230 * k)), H = 19, T = L.map((q, i) => add('text', { x: x + tw, y: y + i * H, class: cls }, q)); let w = Math.max(...T.map(q => q.getComputedTextLength())); if (extra) { const e = T.at(-1).getComputedTextLength() + 9; add('text', { x: x + tw + e, y: y + (L.length - 1) * H, class: 'o' }, extra); w = Math.max(w, e + 50); } for (const [q, v] of Object.entries({ x: x - 32, y: y - 14, width: tw + w + 72, height: 28 + (L.length - 1) * H })) back.setAttribute(q, v); return T; };
  const rows = [o.top && [-43, o.top, o.top.over ? 'o' : ''], [0, o.next || (o.clear || o.top ? { text: 'Nothing more today' } : null), o.next ? 'n' : 'o'], o.then && [33, o.then, '']].filter(x => x && x[1]);
  const dots = []; for (const [d, i, c] of rows) { const [x, y] = P(d), big = c === 'n'; dots.push(() => add('circle', { cx: x, cy: y, r: big ? 6 : 4.8, fill: i.over || !i.time ? '#aab1bd' : big ? '#fff' : i.cal ? '#6ea8fe' : '#fff', stroke: '#101216', 'stroke-width': 2.4 })); const b = line(x + 20, y, i.time, i.text, c, i.cal && !i.over && !big ? 'b' : '', d === 33 && o.more ? `+${o.more} more` : ''); if (i.over) for (const q of b) q.setAttribute('text-decoration', 'line-through'); }
  if (rows.length) { const a = rows[0][0] - 13, b = rows.at(-1)[0] + 13; arc(a, b, { stroke: '#101216', 'stroke-width': 4.6, opacity: .55 }); arc(a, b, { stroke: '#fff', 'stroke-width': 1.7, opacity: .9 }); }
  dots.forEach(f => f());
  if (o.todo.length) { arc(180 - 24, 180 + 24, { stroke: '#101216', 'stroke-width': 4.6, opacity: .5 }); arc(180 - 24, 180 + 24, { stroke: '#fff', 'stroke-width': 1.7, opacity: .6 }); }
  drawTodo(o, x0 - r - 14, y0);
  tellSpots();
}
// The to-do list on the other side of the ring: a title and the first jobs. It lights up under the mouse, and a click opens the whole list as a block.
const make = (n, cls, t) => { const e = document.createElement(n); if (cls) e.className = cls; if (t !== undefined) e.textContent = t; return e; };
const flip = on => { open = on; dayKey = ''; wake(); };
function drawTodo(o, x, y0) { // x: where the list ends on its right side
  const t = $('todo'), b = $('block'), wide = Math.max(90, x - 14); t.style.right = innerWidth - x + 'px'; t.style.top = y0 + 'px'; t.style.maxWidth = Math.min(wide, 235 * S.R / 96) + 'px';
  t.replaceChildren(make('b', '', 'To do'), ...o.todo.map(q => make('span', '', q)), ...(o.todoMore ? [make('i', '', `+${o.todoMore} more`)] : [])); t.onclick = () => flip(true);
  const list = o.list || [], left = list.filter(i => !i.done).length, top = make('header'), shut = make('button', 'x', '\u00d7'), at = b.querySelector('ul')?.scrollTop || 0; shut.title = 'Close'; shut.onclick = () => flip(false); top.append(make('b', '', 'To do'), make('i', '', left ? `${left} left` : 'All done'), shut);
  const ul = make('ul'); for (const i of list) { const li = make('li', i.done ? 'done' : ''), p = make('button', 'job'); p.append(make('u'), make('span', '', i.text)); p.setAttribute('aria-pressed', String(i.done)); p.onclick = () => alfred.send(i.done ? 'untick' : 'tick', i.id); li.append(p); ul.append(li); }
  b.replaceChildren(top, ul); const maxH = Math.min(S.R * 3.6, Math.max(120, innerHeight - 16)); b.style.right = innerWidth - x - 4 + 'px'; b.style.width = Math.max(160, Math.min(wide, 340)) + 'px'; b.style.maxHeight = maxH + 'px'; const h = Math.min(b.offsetHeight, maxH); b.style.top = Math.max(8, Math.min(innerHeight - h - 8, y0 - h / 2)) + 'px'; ul.scrollTop = at;
}
// Alfred must know where his buttons are, because the rest of this window lets clicks through
function tellSpots() { const l = ['todo', 'block'].map($).filter(e => e.classList.contains('on')).map(e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round); }), k = JSON.stringify(l); if (k !== spotKey) { spotKey = k; alfred.send('spots', l); } }
const midY = () => S.R * 1.75 + 64; // the room above him is for his thinking bubble
let bubble = ''; function think() { const t = S.show && !S.shape && vis > .5 && born > .9 ? S.think || '' : '', b = $('tb'); if (t === bubble) return; bubble = t; if (t) { b.firstElementChild.textContent = t; const x = innerWidth / 2 + S.R * .5, y = midY() - S.R * 1.28; b.style.left = Math.min(x, innerWidth - 150) + 'px'; b.style.top = y + 'px'; } b.classList.toggle('on', !!t); }
const near = (a, b, k, dt) => Math.abs(b - a) < .004 ? b : a + (b - a) * (still.matches ? 1 : 1 - Math.exp(-dt * k));
// Exactly one picture is planned at a time. Without this every message started one more drawing loop, and the light stuttered.
const plan = ms => { clearTimeout(timer); if (raf) return; if (ms <= 0) raf = requestAnimationFrame(frame); else timer = setTimeout(() => { raf ||= requestAnimationFrame(frame); }, ms); };
/** The last dot, which slowly grows into the centre */
function middle(x0, y0, R, al, p) {
  const q = Birth.centre(p), r = Math.max(R * .05 * Birth.spot(p), R * q); g.globalAlpha = al * (1 - q) ** 2; g.fillStyle = '#fff'; g.shadowColor = '#fff'; g.shadowBlur = q < .05 ? R * .16 : 0; g.beginPath(); g.arc(x0, y0, r, 0, TAU); g.fill(); g.shadowBlur = 0;
  if (q > 0) { g.globalAlpha = al * (1 - .6 * q); g.strokeStyle = '#fff'; g.lineWidth = 2.6 - 1.4 * q; g.beginPath(); g.arc(x0, y0, r, 0, TAU); g.stroke(); } g.globalAlpha = 1;
}
function frame(ms) {
  raf = 0;
  frames++; const dt = Math.min(.12, (ms - last) / 1000) || .033; last = ms; if (!still.matches) ph += dt;
  vis = near(vis, S.show ? 1 : 0, !S.show && S.fade === 'slow' ? 2.1 : 6, dt); op = near(op, S.quiet && !L.busy && !S.green ? .94 : 1, 2.2, dt); gv = near(gv, S.green ? 1 : 0, 3.2, dt); sv = near(sv, S.stay ? 1 : 0, 4, dt); mo = near(mo, S.shape ? 1 : 0, 4.6, dt); hv = near(hv, S.hear ? 1 : 0, 6, dt); pr = near(pr, dragId !== null ? 1 : 0, 22, dt); if (rip < 1) rip = still.matches ? 1 : Math.min(1, rip + dt * 3.1); { const l = loud(); lv += (l - lv) * (1 - Math.exp(-dt * (l > lv ? 26 : 11))); tv = near(tv, V ? 1 : 0, 7, dt); } if (born < 1) { born = Math.min(1, born + dt / bornFor); if (S.show) vis = 1; }
  if (going >= 0) { if (S.show && !trial) { going -= dt / goFor * 2.4; vis = 1; if (going < 0) going = -1; } else if (going < 1) { going = Math.min(1, going + dt / goFor); vis = 1; } else if (trial) { vis = 1; trial -= dt; if (trial <= 0) { trial = 0; going = -1; birth(2); } } else { vis = 0; going = -1; } }
  if (S.show) form = Math.min(1, form + dt / (still.matches ? .01 : 2.6)); ownLight(); L.step(dt, still.matches);
  // p: the moment in the version that runs now, coming or going
  let st = null, p9 = 1, mid = false, rest = null; if (born < 1) { st = inNow(); p9 = born; mid = true; } else if (going >= 0) { if (goAs.rev) { st = IN[goAs.rev]; p9 = 1 - going; mid = true; } else { st = goAs; p9 = going; rest = (goAs.left || left)(going); } } const gone = trial && going >= 1;
  if (S.shape) shapeWas = S.shape;
  const R = S.R * (1 - .075 * pr), x0 = W / 2, y0 = midY(), br = (S.dim ? .95 : 1) * op, A = vis, f = sm(form); g.clearRect(0, 0, W, H);
  if (flash.size) for (const [k, ft] of flash) if (ph - ft > 3) flash.delete(k);
  if (vis > 0 && !gone) {
    // a soft dark shade behind him, cached so we do not allocate new gradients every frame
    const shKey = `${x0}|${y0}|${Math.round(R * 10)}|${Math.round(sv * 20)}`;
    if (shKey !== shadeCache.k) {
      const q = g.createRadialGradient(x0, y0, R * .9, x0, y0, R * 1.72);
      q.addColorStop(0, `rgba(14,15,19,${.62 + .32 * sv})`); q.addColorStop(.6 + .12 * sv, `rgba(14,15,19,${.46 + .44 * sv})`); q.addColorStop(1, 'rgba(14,15,19,0)');
      shadeCache.k = shKey; shadeCache.g = q;
    }
    g.globalAlpha = A * f * (mid ? sm(p9 * 1.6) : rest ? rest.shade : 1); g.fillStyle = shadeCache.g; g.beginPath(); g.arc(x0, y0, R * 1.72, 0, TAU); g.fill();
    if (pr > .01 && !mid) {
      const pgKey = `${x0}|${y0}|${Math.round(R * 10)}|${Math.round(pr * 20)}`;
      if (pgKey !== pressCache.k) {
        const q = g.createRadialGradient(x0, y0, R * .45, x0, y0, R * 1.85);
        q.addColorStop(0, `rgba(110,168,254,${.16 * pr})`); q.addColorStop(.55, `rgba(110,168,254,${.28 * pr})`); q.addColorStop(1, 'rgba(110,168,254,0)');
        pressCache.k = pgKey; pressCache.g = q;
      }
      g.globalAlpha = A * f; g.fillStyle = pressCache.g; g.beginPath(); g.arc(x0, y0, R * 1.85, 0, TAU); g.fill();
    }
    if (!mid) { g.globalAlpha = (.4 + .52 * pr) * br * (1 - mo) * A * f * (rest ? rest.clock : 1); g.strokeStyle = pr > .15 ? '#6ea8fe' : '#fff'; g.lineWidth = 1.2 + 1.6 * pr; g.beginPath(); g.arc(x0, y0, R, 0, TAU); g.stroke(); }
    if (rip < 1 && !mid && !still.matches) { const rr = R * (1 + .75 * (1 - (1 - rip) ** 2)); g.globalAlpha = .72 * (1 - rip) ** 2 * A * f; g.strokeStyle = '#6ea8fe'; g.lineWidth = Math.max(.8, 2.4 * (1 - rip)); g.beginPath(); g.arc(x0, y0, rr, 0, TAU); g.stroke(); }
    L.glow(g, x0, y0, R, A * br * (mid ? sm(p9 * 1.3 - .3) : rest ? rest.clock : 1), 1 - .27 * mo);
    const b = new Batch(g), s = R * .0175, E = SHAPE[shapeWas], tint = gv > .01 && !L.busy ? COL.green : pr > .15 && !L.busy ? COL.blue : L.col, sh = 1 + hv * .8 + (still.matches ? 0 : lv * 2.4);
    for (const d of D) {
      let [x, y] = place(d, R, ph, sh), q9 = null; const v = M.s[d.i], e = E[d.i]; if (st) { q9 = st.dot(d, x, y, p9, R); if (!q9 || q9.al < .02) continue; x = q9.x; y = q9.y; }
      if (mo) { x += (e[0] * R - x) * mo; y += (e[1] * R - y) * mo; }
      if (f < 1) { const q = sm(form * 1.5 - d.h * .5), sx = (rnd(d.i + 900) - .5) * W * .96, sy = rnd(d.i + 1800) * H * .95 - y0; x = sx + (x - sx) * q; y = sy + (y - sy) * q; }
      const an = L.old ? Math.atan2(y, x) : 0, k = Math.max(L.old ? L.at(an) : L.level ? L.at(Math.atan2(y, x)) : 0, mo * .6 * (L.col === COL.white ? 0 : 1), gv * .85, pr * .6), fl = flash.has(d.i) ? Math.max(0, 1 - (ph - flash.get(d.i)) / 2.4) : 0;
      b.add(x0 + x, y0 + y, s * big(v) * (1 + .3 * lv + .45 * Math.max(k * (gv > .5 ? .4 : 1), 0) + 2.2 * fl) * (q9 ? q9.z : 1), (bright(v) + (1 - bright(v)) * Math.max(k, fl, q9 ? q9.hot : 0)) * br * (q9 ? q9.al : 1), gv > k - .01 && gv > .1 ? COL.green : L.old && tint === L.col ? L.colAt(an) : tint, Math.min(1, k * 1.6));
    }
    for (const [d, v] of M.stars) { const a = rnd(d) * TAU, r = R * (1.6 + rnd(d + 5000) * .11), fl = flash.has(d) ? Math.max(0, 1 - (ph - flash.get(d)) / 2.4) : 0; b.add(x0 + r * Math.cos(a), y0 + r * Math.sin(a), s * (.7 + .3 * v + 2 * fl), (.4 + .5 * v + fl) * br * f * (1 - mo) * (mid ? sm(p9 * 2 - 1) : rest ? rest.clock : 1), COL.white, 0); }
    b.draw(A); if (mid) middle(x0, y0, R, A * br, p9);
    // while he speaks the time fades into a line that moves with his voice
    if (tv > .01) { const w = R * .62; g.lineCap = 'round'; for (const [q, al, sp] of [[1, .95, 7], [.6, .4, -5.2], [-.75, .3, 6.1]]) { g.globalAlpha = A * tv * al * (1 - mo) * (rest ? rest.clock : 1); g.strokeStyle = '#fff'; g.lineWidth = q === 1 ? 2.4 : 1.4; g.beginPath(); for (let i = 0; i <= 44; i++) { const u = i / 22 - 1, e = (1 - u * u) ** 2, y = q * (.012 + lv * .36) * R * e * Math.sin(u * 7.5 + ph * sp) * (still.matches ? .4 : 1); i ? g.lineTo(x0 + u * w, y0 + y) : g.moveTo(x0 + u * w, y0 + y); } g.stroke(); } }
    const t = A * Math.max(0, 1 - mo * 1.6) * f * (1 - tv) * (mid ? Birth.clock(p9) : rest ? rest.clock : 1); if (t > .01) { g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 3; g.strokeStyle = '#15171d90'; g.fillStyle = '#fff'; g.globalAlpha = t * br * .92; const n = new Date(), T = (q, z, dy, w) => { g.font = `${w} ${z}px Figtree,"Segoe UI",sans-serif`; g.strokeText(q, x0, y0 + dy); g.fillText(q, x0, y0 + dy); }; T(`${String(n.getHours()).padStart(2, '0')}:${String(n.getMinutes()).padStart(2, '0')}`, R * .56, -R * .1, 500); T(S.label || n.toLocaleDateString('en-GB', { weekday: 'long' }), Math.max(13, R * .23), R * .38, 400); }
    g.globalAlpha = 1;
  }
  drawDay(); think(); paintJobs(dt); $('low').style.top = (S.show || vis > .02 ? midY() + S.R * 1.74 : 12) + 'px';
  if (vis === 0 && !S.show && S.fade === 'slow' && !fadedSent) { fadedSent = true; alfred.send('faded'); }
  if (vis === 0 && !S.show && !S.jobs.length) { asleep = true; g.clearRect(0, 0, W, H); alfred.send('asleep'); return; }
  const moving = born < 1 || going >= 0 || sv !== (S.stay ? 1 : 0) || V || tv > 0 || L.busy || vis !== (S.show ? 1 : 0) || mo !== (S.shape ? 1 : 0) || gv !== (S.green ? 1 : 0) || form < 1 || flash.size && ph - Math.max(...flash.values()) < 2.5 || S.hear || pr > .005 || rip < 1 || dragId !== null;
  const fps = born < 1 || going >= 0 || pr > .005 || rip < 1 || dragId !== null ? 60 : moving ? 30 : S.show ? (still.matches ? 1 : S.quiet ? 6 : 24) : 4; plan(Math.max(0, 1000 / fps - 6));
}
const wake = () => { if (asleep) { asleep = false; last = performance.now(); } plan(0); };
// progress blocks: a small ring that fills up with a real percentage
const blocks = new Map();
function setJobs(list) {
  for (const [id, b] of blocks) if (!list.some(j => j.id === id)) { b.el.classList.add('in'); blocks.delete(id); setTimeout(() => b.el.remove(), 420); }
  for (const j of list) { let b = blocks.get(j.id); if (!b) { const el = document.createElement('section'); el.className = 'jb in'; el.innerHTML = '<canvas></canvas><span><div><b></b><i></i></div><small></small></span>'; const c = el.querySelector('canvas'), d = devicePixelRatio || 1; c.width = c.height = 52 * d; const h = c.getContext('2d'); h.scale(d, d); b = { el, h, s: 0, t: 0 }; blocks.set(j.id, b); $('jobs').append(el); requestAnimationFrame(() => requestAnimationFrame(() => el.classList.remove('in'))); } b.j = j; b.el.querySelector('b').textContent = j.name; b.el.querySelector('i').textContent = j.pct === null ? '' : j.pct + '%'; b.el.querySelector('small').textContent = j.text; }
}
function paintJobs(dt) { for (const { h, j, ...x } of blocks.values()) { const b = blocks.get(j.id); b.s = near(b.s, j.pct === null ? 0 : j.pct / 100, 8, dt); b.t += dt; h.clearRect(0, 0, 52, 52); const c = j.state === 'done' ? COL.green : j.state === 'failed' ? COL.orange : j.pct === null ? COL.yellow : COL.white; for (let r = 0; r < 3; r++) for (let i = 0; i < 34; i++) { const a = (i + r % 2 / 2) / 34, k = j.pct === null ? Math.max(0, 1 - (((still.matches ? .8 : b.t * .5) - a) % 1 + 1) % 1 * 2.2) : Math.max(0, Math.min(1, (b.s - a) * 20 + (b.s >= 1 ? 1 : 0))), q = 17.5 + r * 3.6; h.globalAlpha = .2 + .8 * k; h.fillStyle = k > 0 ? `rgb(${c})` : '#fff'; h.beginPath(); h.arc(26 + q * Math.cos(a * TAU - PI / 2), 26 + q * Math.sin(a * TAU - PI / 2), 1.15 + k * .35, 0, TAU); h.fill(); } h.globalAlpha = 1; } }
async function say(t) { const me = ++sayTok, el = $('say'); if (!t) { el.dataset.off = ''; return; } delete el.dataset.off; if (still.matches) { el.textContent = t; return; } for (let n = 1; n <= t.length; n++) { if (me !== sayTok) return; el.textContent = t.slice(0, n); await new Promise(r => setTimeout(r, 32)); } }
alfred.on('state', n => { const old = S; S = { ...S, ...n }; if (old.show && !S.show) { hidAt = performance.now(); leave(one('out')); } if (!old.show && S.show && (vis < .4 || going > .75) && form >= 1) birth(performance.now() - hidAt < 9e4 ? 2 : 3); if (S.show || S.fade !== 'slow') fadedSent = false; if (n.dots) { const o = new Set(old.dots.map(d => d[0])); if (old.ready) for (const [d] of n.dots) if (!o.has(d)) flash.set(d, ph); M = strengths(n.dots); } S.ready = true; if (n.jobs) setJobs(n.jobs); if ('say' in n) say(n.say); wake(); });
alfred.on('light', ({ colour, mode }) => { own = null; if (mode) L.start(colour, mode); else L.stop(); wake(); });
// Two lights of his own, when no other light is on: blue while he talks, yellow while something is loading
let own = null; const ownLight = () => { const want = S.show && !S.shape && !S.green && !S.hear ? V ? 'blue' : S.work ? 'yellow' : null : null; if (own === null && L.mode) return; if (want === own) return; own = want; if (want) L.start(want, 2); else L.stop(); };
alfred.on('rise', () => { fadedSent = false; vis = 0; op = 1; form = 1; birth(1.4); wake(); });
alfred.on('gather', () => { form = 0; born = 1; vis = 1; wake(); });
/** Shows one version: coming, going (and back again), or just the ring with a new way of resting */
alfred.on('try', o => { S.look = o.look; if (o.kind === 'in') { if (!birth(2)) wake(); } else if (o.kind === 'out') { going = -1; leave(one('out'), .6); } wake(); });
alfred.on('snap', v => { going = -1; trial = 0; if (!v) { sayTok++; $('say').dataset.off = ''; $('say').textContent = ''; } vis = v; op = 1; form = 1; born = 1; wake(); });
let dragId = null;
const inRing = e => S.show && vis > .3 && !S.shape && Math.hypot(e.offsetX - W / 2, e.offsetY - midY()) <= S.R * 1.45;
cv.addEventListener('pointerdown', e => { if (e.button !== 0 || !inRing(e)) return; e.preventDefault(); dragId = e.pointerId; rip = still.matches ? 1 : 0; try { cv.setPointerCapture(e.pointerId); } catch {} document.body.classList.add('grab'); wake(); alfred.send('drag', 'start'); });
cv.addEventListener('pointermove', e => { if (dragId === e.pointerId) { alfred.send('drag', 'move'); return; } cv.style.cursor = inRing(e) ? 'grab' : ''; });
const endDrag = e => { if (dragId === null || (e && e.pointerId !== dragId)) return; dragId = null; document.body.classList.remove('grab'); cv.style.cursor = ''; wake(); alfred.send('drag', 'end'); };
cv.addEventListener('pointerup', endDrag); cv.addEventListener('pointercancel', endDrag); cv.addEventListener('lostpointercapture', endDrag);
alfred.on('over', () => { document.body.classList.remove('mouse'); if (dragId === null) cv.style.cursor = ''; }); addEventListener('mousemove', () => document.body.classList.add('mouse')); addEventListener('resize', fit); window.info = () => ({ frames, vis, asleep, mo, gv, level: L.level, head: L.head }); fit(); Promise.all([400, 500].map(w => document.fonts.load(w + ' 16px Figtree'))).then(() => alfred.send('ready'));
