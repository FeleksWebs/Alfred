'use strict';
// His mouth: a small program of its own, so a heavy sentence never slows the ring, and it can be ended at any moment. Works on the processor only.
const path = require('path'), dir = process.argv[2], P = f => path.join(dir, 'model', f); let v = null, h = null;
const port = process.parentPort, out = (m, t) => port.postMessage(m, t);
try {
  v = require(path.join(dir, 'engine', 'sherpa-onnx.node')); const t = Date.now();
  h = v.createOfflineTts({ model: { supertonic: { durationPredictor: P('duration_predictor.int8.onnx'), textEncoder: P('text_encoder.int8.onnx'), vectorEstimator: P('vector_estimator.int8.onnx'), vocoder: P('vocoder.int8.onnx'), ttsJson: P('tts.json'), unicodeIndexer: P('unicode_indexer.bin'), voiceStyle: P('voice.bin') }, numThreads: Math.max(2, Math.min(4, (require('os').cpus().length >> 1) - 1)), provider: 'cpu' } }); out({ ready: true, took: Date.now() - t });
} catch (e) { out({ error: String(e.message || e) }); }
/** Cuts the silence at both ends and makes every sentence equally loud. env: loudness 30 times a second, for the ring. */
function tidy(x, sr) {
  const lim = .012; let a = 0, b = x.length - 1; while (a < b && Math.abs(x[a]) < lim) a++; while (b > a && Math.abs(x[b]) < lim) b--; a = Math.max(0, a - sr * .02 | 0); b = Math.min(x.length, b + sr * .06 | 0); let s = 0, n = 0; for (let i = a; i < b; i++) if (Math.abs(x[i]) > .01) { s += x[i] * x[i]; n++; }
  const k = n ? Math.min(6, .1 / Math.sqrt(s / n)) : 1, y = new Float32Array(b - a), fade = Math.min(y.length >> 1, sr * .008 | 0); for (let i = 0; i < y.length; i++) { const z = x[a + i] * k; y[i] = Math.abs(z) > .8 ? Math.sign(z) * (.8 + .18 * Math.tanh((Math.abs(z) - .8) / .18)) : z; } for (let i = 0; i < fade; i++) { y[i] *= i / fade; y[y.length - 1 - i] *= i / fade; }
  const w = Math.round(sr / 30), env = []; for (let i = 0; i < y.length; i += w) { let q = 0; const e = Math.min(y.length, i + w); for (let j = i; j < e; j++) q += y[j] * y[j]; env.push(Math.round(Math.min(1, Math.sqrt(q / (e - i)) / .19) * 100) / 100); } return { y, env };
}
port.on('message', ({ data: m }) => { if (!h) return out({ id: m.id, error: 'no voice' }); try { const t = Date.now(), r = v.offlineTtsGenerateWithConfig(h, { text: m.text, enableExternalBuffer: false, generationConfig: { sid: m.sid ?? 1, numSteps: m.steps || 16, speed: m.speed || 1.1, extra: { lang: m.lang || 'en' } } }), { y, env } = tidy(r.samples, r.sampleRate); out({ id: m.id, samples: y, rate: r.sampleRate, env, took: Date.now() - t }); } catch (e) { out({ id: m.id, error: String(e.message || e) }); } });
