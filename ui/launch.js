'use strict';
const cv = document.getElementById('c'), g = cv.getContext('2d'), b = document.querySelector('button'), still = matchMedia('(prefers-reduced-motion: reduce)');
const PAL = {
  white: { rgb: [255, 255, 255], bd: '#4a4f5a', sec: 16 },
  blue: { rgb: [110, 168, 254], bd: '#4d79b8', sec: 16 },
  yellow: { rgb: [255, 214, 64], bd: '#b89b35', sec: 9 },
  red: { rgb: [255, 107, 96], bd: '#b84d46', sec: 12 },
  violet: { rgb: [190, 146, 255], bd: '#8465b5', sec: 14 },
  green: { rgb: [79, 209, 139], bd: '#3a9967', sec: 14 }
};
const TAU = Math.PI * 2, Z = 34;
let target = PAL.white, cur = [...PAL.white.rgb], spd = TAU / PAL.white.sec, ph = 0, last = 0, raf = 0, timer = 0;
function fit() { const d = devicePixelRatio || 1; cv.width = cv.height = Math.round(Z * d); g.setTransform(d, 0, 0, d, 0, 0); paint(); }
function paint() {
  g.clearRect(0, 0, Z, Z); g.fillStyle = `rgb(${Math.round(cur[0])},${Math.round(cur[1])},${Math.round(cur[2])})`; g.beginPath();
  for (let j = 0; j < 3; j++) {
    const r = 9.6 + j * 2.6, rot = j === 1 ? -ph * .85 : ph;
    for (let i = 0; i < 24; i++) { const a = (i + j % 2 / 2) / 24 * TAU + rot, x = Z / 2 + r * Math.cos(a), y = Z / 2 + r * Math.sin(a); g.moveTo(x + .85, y); g.arc(x, y, .85, 0, TAU); }
  }
  g.fill();
}
function setCol(name) {
  target = PAL[name] || (name === 'turquoise' ? PAL.blue : PAL.white);
  b.style.borderColor = target.bd;
  if (still.matches) { cur = [...target.rgb]; spd = TAU / target.sec; paint(); }
}
function plan(ms) { clearTimeout(timer); if (raf) return; if (ms <= 0) raf = requestAnimationFrame(frame); else timer = setTimeout(() => { raf ||= requestAnimationFrame(frame); }, ms); }
function frame(ms) {
  raf = 0; const dt = Math.min(.1, (ms - last) / 1000) || 0; last = ms;
  if (!still.matches && !document.hidden) {
    const k = 1 - Math.exp(-dt * 4.2);
    for (let i = 0; i < 3; i++) cur[i] += (target.rgb[i] - cur[i]) * k;
    spd += (TAU / target.sec - spd) * k;
    ph = (ph + dt * spd) % (TAU * 20);
  }
  paint();
  if (!still.matches && !document.hidden) plan(45);
}
function wake() { clearTimeout(timer); if (still.matches || document.hidden) { cur = [...target.rgb]; paint(); return; } last = performance.now(); plan(0); }
// a short press opens the chat, a drag moves the button
let from = null, moved = false;
b.onpointerdown = e => { if (e.button) return; from = [e.screenX, e.screenY]; moved = false; b.setPointerCapture(e.pointerId); alfred.send('drag', 'start'); };
b.onpointermove = e => { if (!from) return; if (!moved && Math.hypot(e.screenX - from[0], e.screenY - from[1]) > 5) { moved = true; b.classList.add('mv'); } if (moved) alfred.send('drag', 'move'); };
b.onpointerup = b.onpointercancel = () => { if (!from) return; from = null; b.classList.remove('mv'); if (moved) alfred.send('drag', 'end'); };
b.onclick = () => { if (moved) moved = false; else alfred.send('open'); };
alfred.on('state', s => setCol(s?.colour));
document.addEventListener('visibilitychange', wake); still.addEventListener('change', wake); addEventListener('resize', fit);
fit(); wake(); alfred.send('ready');
