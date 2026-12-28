'use strict';
// Small sound helpers: is there a voice in it, and a WAV file for the speech recogniser. Used by the hidden listening window.
const SR = 16000;
/** Seconds with a voice in them. A quiet room or a hum gives 0, so nothing is made up out of silence. */
function voiced(x, sr = SR) { const n = Math.round(sr * .02), l = []; for (let i = 0; i + n <= x.length; i += n) { let s = 0; for (let j = i; j < i + n; j++) s += x[j] * x[j]; l.push(Math.sqrt(s / n)); } if (!l.length) return 0; const o = [...l].sort((a, b) => a - b), floor = o[Math.floor(o.length * .1)], top = o[Math.floor(o.length * .97)]; const need = Math.max(.004, Math.min(floor * 3, top * .5)); return top < .004 || top < floor * 1.8 ? 0 : l.filter(v => v > need).length * .02; }
/** Quiet microphones are made louder, never more than 12 times. */
function level(x) { let p = 0; for (const v of x) p = Math.max(p, Math.abs(v)); const k = p > 0 ? Math.min(12, .85 / p) : 1; if (k <= 1.05) return x; const y = new Float32Array(x.length); for (let i = 0; i < x.length; i++) y[i] = x[i] * k; return y; }
function wav(x, sr = SR) { const b = new ArrayBuffer(44 + x.length * 2), v = new DataView(b), s = (o, t) => { for (let i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)); }; s(0, 'RIFF'); v.setUint32(4, 36 + x.length * 2, true); s(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); s(36, 'data'); v.setUint32(40, x.length * 2, true); for (let i = 0; i < x.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x[i])) * 32767, true); return b; }
if (typeof module !== 'undefined') module.exports = { voiced, level, wav, SR };
