'use strict';
// His mouth: a small program of its own, so a heavy sentence never slows the ring, and it can be ended at any moment. Works on the processor only.
const fs = require('fs'), os = require('os'), path = require('path'), dir = process.argv[2], P = f => path.join(dir, 'model', f);
let v = null, h = null, kind = '', toPh = null;
const port = process.parentPort, out = (m, t) => port.postMessage(m, t);
const threads = Math.max(2, Math.min(4, (os.cpus().length >> 1) - 1));

function makePhonemizer() {
  const koffi = require('koffi'), lib = koffi.load(P('espeak-ng.dll'));
  const init = lib.func('int espeak_Initialize(int output, int buflength, const char* path, int options)');
  const setVoice = lib.func('int espeak_SetVoiceByName(const char* name)');
  const toIpa = lib.func('const char* espeak_TextToPhonemes(_Inout_ void** textptr, int textmode, int phonememode)');
  if (init(2, 0, path.join(dir, 'model'), 0x8000) < 0) throw new Error('espeak init failed');
  if (setVoice('gmw/en') !== 0) throw new Error('espeak British voice not found');
  const vocab = new Set(fs.readFileSync(P('tokens.txt'), 'utf8').split(/\r?\n/).filter(Boolean).map(l => l.slice(0, l.lastIndexOf(' '))));
  const clause = str => {
    const bytes = Buffer.from(str + '\0', 'utf8'), mem = koffi.alloc('uint8', bytes.length);
    try {
      koffi.encode(mem, 'uint8', bytes, bytes.length);
      const box = [mem], parts = [];
      for (let g = 0; g < 64 && box[0]; g++) { const ph = toIpa(box, 1, 2); if (ph) parts.push(ph); }
      return parts.join(' ').replace(/\([a-z]{2,3}(?:-[a-z]{2})?\)/g, '').replace(/\s+/g, ' ').trim();
    } finally { koffi.free(mem); }
  };
  return text => {
    const pieces = String(text || '').trim().split(/([,;:.!?—…"]+)/g);
    let raw = '';
    for (let i = 0; i < pieces.length; i++) {
      const piece = pieces[i]; if (!piece) continue;
      if (i % 2 === 1) { raw += piece; continue; }
      const trimmed = piece.trim(); if (!trimmed) { raw += piece; continue; }
      raw += (/^\s/.test(piece) ? ' ' : '') + clause(trimmed) + (/\s$/.test(piece) ? ' ' : '');
    }
    const cps = [];
    for (const ch of raw.replace(/\s+/g, ' ').trim()) if (vocab.has(ch)) cps.push(ch.codePointAt(0));
    const chunks = [];
    for (let i = 0; i < cps.length; ) {
      if (cps.length - i <= 380) { chunks.push(cps.slice(i)); break; }
      let cut = i + 380; while (cut > i + 120 && cps[cut] !== 32) cut--;
      if (cut <= i + 120) cut = i + 380;
      const part = cps.slice(i, cut); if (part.length) chunks.push(part);
      i = cps[cut] === 32 ? cut + 1 : cut;
    }
    return chunks;
  };
}

try {
  v = require(path.join(dir, 'engine', 'sherpa-onnx.node')); const t = Date.now();
  if (fs.existsSync(P('kokoro-v1.0.onnx'))) {
    kind = 'kokoro'; toPh = makePhonemizer();
    h = v.createOfflineTts({ model: { kokoro: { model: P('kokoro-v1.0.onnx'), voices: P('voice.bin'), tokens: P('tokens.txt') }, numThreads: threads, provider: 'cpu' } });
  } else {
    kind = 'supertonic';
    h = v.createOfflineTts({ model: { supertonic: { durationPredictor: P('duration_predictor.int8.onnx'), textEncoder: P('text_encoder.int8.onnx'), vectorEstimator: P('vector_estimator.int8.onnx'), vocoder: P('vocoder.int8.onnx'), ttsJson: P('tts.json'), unicodeIndexer: P('unicode_indexer.bin'), voiceStyle: P('voice.bin') }, numThreads: threads, provider: 'cpu' } });
  }
  out({ ready: true, took: Date.now() - t });
} catch (e) { out({ error: String(e.message || e) }); }

/** Cuts the silence at both ends and makes every sentence equally loud. env: loudness 30 times a second, for the ring. */
function tidy(x, sr) {
  const lim = .012; let a = 0, b = x.length - 1; while (a < b && Math.abs(x[a]) < lim) a++; while (b > a && Math.abs(x[b]) < lim) b--; a = Math.max(0, a - sr * .02 | 0); b = Math.min(x.length, b + sr * .06 | 0); let s = 0, n = 0; for (let i = a; i < b; i++) if (Math.abs(x[i]) > .01) { s += x[i] * x[i]; n++; }
  const k = n ? Math.min(6, .1 / Math.sqrt(s / n)) : 1, y = new Float32Array(b - a), fade = Math.min(y.length >> 1, sr * .008 | 0); for (let i = 0; i < y.length; i++) { const z = x[a + i] * k; y[i] = Math.abs(z) > .8 ? Math.sign(z) * (.8 + .18 * Math.tanh((Math.abs(z) - .8) / .18)) : z; } for (let i = 0; i < fade; i++) { y[i] *= i / fade; y[y.length - 1 - i] *= i / fade; }
  const w = Math.round(sr / 30), env = []; for (let i = 0; i < y.length; i += w) { let q = 0; const e = Math.min(y.length, i + w); for (let j = i; j < e; j++) q += y[j] * y[j]; env.push(Math.round(Math.min(1, Math.sqrt(q / (e - i)) / .19) * 100) / 100); } return { y, env };
}

port.on('message', ({ data: m }) => {
  if (!h) return out({ id: m.id, error: 'no voice' });
  try {
    const t = Date.now();
    let r;
    if (kind === 'kokoro') {
      const chunks = toPh(m.text);
      if (!chunks.length) return out({ id: m.id, samples: new Float32Array(0), rate: 24000, env: [], took: Date.now() - t });
      r = v.offlineTtsGenerateWithConfig(h, { text: '', enableExternalBuffer: false, generationConfig: { sid: m.sid ?? 0, speed: m.speed || 0.91, phonemeCodepoints: chunks } });
    } else {
      r = v.offlineTtsGenerateWithConfig(h, { text: m.text, enableExternalBuffer: false, generationConfig: { sid: m.sid ?? 1, numSteps: m.steps || 16, speed: m.speed || 1.1, extra: { lang: m.lang || 'en' } } });
    }
    const { y, env } = tidy(r.samples, r.sampleRate);
    out({ id: m.id, samples: y, rate: r.sampleRate, env, took: Date.now() - t });
  } catch (e) { out({ id: m.id, error: String(e.message || e) }); }
});
