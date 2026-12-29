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
// Pieces follow each other without a hole: parts of one sentence touch, whole sentences get a short breath in between.
let endAt = 0, line = []; // what plays now and what comes next
alfred.on('mouth', async ({ id, samples, rate, joined }) => {
  const me = said, item = { id, s: null }; line.push(item); const late = () => me !== said;
  try {
    clearTimeout(rest); if (!ctx || ctx.state === 'closed') { ctx = new AudioContext({ latencyHint: 'interactive' }); endAt = 0; } await applySink(); if (late()) return; if (ctx.state !== 'running') await ctx.resume(); if (late()) return;
    const b = ctx.createBuffer(1, samples.length, rate); b.copyToChannel(new Float32Array(samples), 0); const s = item.s = src = ctx.createBufferSource(); s.buffer = b; s.connect(ctx.destination);
    const now = ctx.currentTime, at = Math.max(now + .03, endAt > now ? endAt + (joined ? 0 : .09) : 0); endAt = at + b.duration;
    s.onended = () => { if (late()) return; line = line.filter(x => x !== item); alfred.send('ear', { state: 'played', id }); rest = setTimeout(() => { if (!line.length) { ctx?.close(); ctx = null; } }, 20000); };
    s.start(at); setTimeout(() => { if (!late()) alfred.send('ear', { state: 'plays', id, at: Date.now() + (ctx?.outputLatency || 0) * 1000 }); }, Math.max(0, (at - now) * 1000));
  } catch (e) { line = line.filter(x => x !== item); alfred.send('ear', { state: 'played', id, why: String(e.message || e) }); }
});
alfred.on('hush', () => { said++; const l = line; line = []; src = null; endAt = 0; for (const x of l) try { x.s?.stop(); } catch { /* it had ended */ } });
navigator.mediaDevices?.addEventListener?.('devicechange', () => { sendSinks(); });
sendSinks().finally(() => alfred.send('ready'));
