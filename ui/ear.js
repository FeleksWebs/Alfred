'use strict';
// The microphone. It is opened when the key goes down and closed again when it is let go. The sound stays in memory and is never saved.
let rec = null, stream = null, turn = 0, want = false;
const shut = () => { stream?.getTracks().forEach(t => t.stop()); stream = null; rec = null; };
async function start() {
  const me = ++turn; want = true; shut();
  try {
    const s = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: false, noiseSuppression: true, autoGainControl: true } });
    if (me !== turn || !want) { s.getTracks().forEach(t => t.stop()); if (me === turn) alfred.send('ear', { state: 'short' }); return; }
    stream = s; sendSinks(); const parts = [], r = rec = new MediaRecorder(s); r.ondataavailable = e => { if (e.data.size) parts.push(e.data); };
    r.onstart = () => { if (me === turn) alfred.send('ear', { state: 'on' }); };
    r.onstop = async () => {
      s.getTracks().forEach(t => t.stop()); if (me !== turn) return; shut();
      try { const c = new OfflineAudioContext(1, 1, SR), a = await c.decodeAudioData(await new Blob(parts, { type: r.mimeType }).arrayBuffer()), x = a.getChannelData(0), v = voiced(x); alfred.send('ear', { state: 'sound', voice: v, seconds: a.duration, wav: v > 0 ? wav(level(x)) : null }); } catch (e) { alfred.send('ear', { state: 'error', why: String(e.message || e) }); }
    }; r.start();
  } catch (e) { if (me === turn) alfred.send('ear', { state: 'error', why: e.name === 'NotAllowedError' ? 'blocked' : e.name === 'NotFoundError' ? 'none' : String(e.message || e) }); }
}
alfred.on('ear', w => { if (w === 'start') return start(); want = false; if (w === 'cancel') { turn++; const r = rec; shut(); if (r?.state === 'recording') r.stop(); return; } if (rec?.state === 'recording') rec.stop(); });
// ---------- sound outputs and his mouth: plays each sentence, one after the other ----------
let ctx = null, src = null, rest = 0, said = 0, sinkId = '', sinkJob = Promise.resolve();
async function sendSinks() {
  try {
    const all = await navigator.mediaDevices.enumerateDevices();
    const list = all.filter(d => d.kind === 'audiooutput' && d.deviceId && d.deviceId !== 'default' && d.deviceId !== 'communications').map(d => ({ id: d.deviceId, label: d.label || '' }));
    alfred.send('ear', { state: 'sinks', list });
  } catch (e) { alfred.send('ear', { state: 'sinks', list: [], why: String(e.message || e) }); }
}
function applySink() {
  sinkJob = sinkJob.then(async () => {
    if (!ctx || ctx.state === 'closed' || typeof ctx.setSinkId !== 'function') return;
    const target = sinkId || '';
    if (ctx.sinkId === target) return;
    try { await ctx.setSinkId(target); }
    catch (e) {
      alfred.send('ear', { state: 'sink-error', why: String(e.message || e) });
      if (target) { try { await ctx.setSinkId(''); } catch { /* stay on default */ } }
    }
  });
  return sinkJob;
}
alfred.on('sink', v => { if (v === 'list') return sendSinks(); sinkId = typeof v?.id === 'string' ? v.id : ''; applySink(); });
alfred.on('mouth', async ({ id, samples, rate }) => {
  const me = ++said; try { clearTimeout(rest); if (!ctx || ctx.state === 'closed') ctx = new AudioContext({ latencyHint: 'interactive' }); await applySink(); if (me !== said) return; if (ctx.state !== 'running') await ctx.resume(); if (me !== said) return; const b = ctx.createBuffer(1, samples.length, rate); b.copyToChannel(new Float32Array(samples), 0); const s = src = ctx.createBufferSource(); s.buffer = b; s.connect(ctx.destination); s.onended = () => { if (src !== s) return; src = null; alfred.send('ear', { state: 'played', id }); rest = setTimeout(() => { if (!src) { ctx?.close(); ctx = null; } }, 20000); }; s.start(ctx.currentTime + .03); alfred.send('ear', { state: 'plays', id, at: Date.now() + 30 + (ctx.outputLatency || 0) * 1000 }); }
  catch (e) { alfred.send('ear', { state: 'played', id, why: String(e.message || e) }); }
});
alfred.on('hush', () => { said++; const s = src; src = null; try { s?.stop(); } catch { /* it had ended */ } });
navigator.mediaDevices?.addEventListener?.('devicechange', () => { sendSinks(); });
sendSinks().finally(() => alfred.send('ready'));
