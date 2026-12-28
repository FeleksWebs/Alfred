'use strict';
// Sums with exact fractions. 0.1 + 0.2 is 0.3 here. Nothing is ever run as code.
const { digits } = require('./words');
const gcd = (a, b) => { a = a < 0n ? -a : a; while (b) [a, b] = [b, a % b]; return a || 1n; };
const F = (n, d = 1n) => { if (d === 0n) throw new Error('zero'); if (d < 0n) { n = -n; d = -d; } const g = gcd(n, d); return { n: n / g, d: d / g }; };
const num = s => { const [a, b = ''] = s.split('.'); return F(BigInt(a + b || '0'), 10n ** BigInt(b.length)); };
const add = (a, b) => F(a.n * b.d + b.n * a.d, a.d * b.d), mul = (a, b) => F(a.n * b.n, a.d * b.d), neg = a => F(-a.n, a.d), div = (a, b) => F(a.n * b.d, a.d * b.n);
function read(text) {
  let s = digits(text.toLowerCase()).replace(/(\d),(?=\d{3}(?!\d))/g, '$1')
    .replace(/^\s*(?:alfred,?\s*)?(?:please\s*)?(?:what(?:'s| is|s)|how much is|calculate|work out|tell me)\s+/, '').replace(/[?!=]+\s*$/, '').replace(/£/g, '')
    .replace(/\bhalf of\b/g, '0.5 *').replace(/\b(?:a )?quarter of\b/g, '0.25 *')
    .replace(/\bper ?cent\b/g, '%').replace(/%\s*of\b/g, '% *').replace(/\bplus\b|\band\b/g, '+').replace(/\bminus\b|\btake away\b|\bless\b/g, '-')
    .replace(/\btimes\b|\bmultiplied by\b|×|(?<=\d)\s*x\s*(?=\d)/g, '*').replace(/\bdivided by\b|\bover\b|÷/g, '/').replace(/[−–]/g, '-');
  return s.replace(/\s+/g, '');
}
/** Returns { text, exact } or null when the words are not a sum. Throws Error('zero') when dividing by zero. */
function work(text) {
  const s = read(text);
  if (s.length > 200 || !/^[\d.+\-*/()%]+$/.test(s) || !/\d[%)]*[+\-*/]/.test(s) || /^\d{1,2}\/\d{1,2}(\/\d+)?$/.test(s) && /\d\/\d/.test(text) && !/what|calculate|work out/i.test(text)) return null;
  let i = 0;
  const expr = () => { let v = term(); while (s[i] === '+' || s[i] === '-') { const m = s[i++] === '-'; const r = term(true); let q = r.pct ? mul(v, r) : r; v = add(v, m ? neg(q) : q); } return v; };
  const term = () => { let v = unary(), only = true; while (s[i] === '*' || s[i] === '/') { only = false; const o = s[i++]; const r = unary(); v = o === '*' ? mul(v, r) : div(v, r); } return only ? v : { n: v.n, d: v.d }; };
  const unary = () => { if (s[i] === '-') { i++; return neg(unary()); } if (s[i] === '+') { i++; return unary(); } return atom(); };
  const atom = () => {
    let v;
    if (s[i] === '(') { i++; v = expr(); if (s[i++] !== ')') throw new Error('bad'); }
    else { const m = s.slice(i).match(/^(\d+(?:\.\d+)?|\.\d+)/); if (!m) throw new Error('bad'); i += m[0].length; v = num(m[0]); }
    if (s[i] === '%') { i++; const q = div(v, F(100n)); v = { ...q, pct: true }; }
    return v;
  };
  try { const v = expr(); if (i !== s.length) return null; return show(v); }
  catch (e) { if (e.message === 'zero') throw e; return null; }
}
function show(v) {
  const g = v.n < 0n, n = g ? -v.n : v.n, P = 10n ** 6n;
  let q = (n * P * 2n + v.d) / (v.d * 2n), whole = q / P, frac = String(q % P).padStart(6, '0').replace(/0+$/, '');
  const exact = n * P % v.d === 0n;
  return { text: (g && q ? '-' : '') + String(whole).replace(/\B(?=(\d{3})+$)/g, ',') + (frac ? '.' + frac : ''), exact };
}
module.exports = { work };
