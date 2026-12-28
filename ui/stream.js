'use strict';
// Dot stream: the ring breaks into dots that fly across and build it again. One of these runs on each monitor, on the same clock.
const g = document.getElementById('c').getContext('2d'), cv = g.canvas, seg = (p, a, b) => Math.max(0, Math.min(1, (p - a) / (b - a)));
alfred.on('fly', o => {
  const d = devicePixelRatio || 1, W = innerWidth, H = innerHeight, M = strengths(o.dots); cv.width = W * d; cv.height = H * d; cv.style.width = W + 'px'; cv.style.height = H + 'px'; g.setTransform(d, 0, 0, d, 0, 0);
  const m = Math.sign(o.to.x - o.from.x) || 1;
  const fr = () => {
    const p = Math.min(1, (Date.now() - o.start) / 1900); g.clearRect(0, 0, W, H);
    if (p >= 0) { const b = new Batch(g); for (const q of D) { const c = m > 0 ? -Math.cos(q.a) : Math.cos(q.a), s = .48 * (1 + c) / 2 + q.h * .06, e = sm(seg(p, s, s + .46)), [u, v] = place(q, o.R, p * 1.9), k = M.s[q.i]; const x = o.from.x + (o.to.x - o.from.x) * e + u - o.at.x, y = o.from.y + (o.to.y - o.from.y) * e + v + Math.sin(PI * e) * o.high * .3 * (q.h * 2 - 1) - o.at.y; if (x > -9 && x < W + 9) b.add(x, y, o.R * .0175 * big(k) * (1 + .5 * Math.sin(PI * e)), Math.min(1, bright(k) + .35 * Math.sin(PI * e)), COL.white, 0); } b.draw(1); }
    if (p < 1) requestAnimationFrame(fr); else alfred.send('landed');
  }; fr();
});
alfred.send('ready');
