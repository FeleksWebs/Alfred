'use strict';
// Looks at this PC and times the local AI models that are already here. It installs nothing and changes nothing.
const { execFile } = require('child_process');
const run = (f, a) => new Promise(ok => execFile(f, a, { windowsHide: true, timeout: 20000 }, (e, out) => ok(e ? null : String(out))));
const PS = `$ErrorActionPreference='SilentlyContinue';$g=@(Get-ItemProperty 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Class\\{4d36e968-e325-11ce-bfc1-08002be10318}\\0*'|Where-Object{$_.DriverDesc}|ForEach-Object{@{name=$_.DriverDesc;bytes=[string]$_.'HardwareInformation.qwMemorySize'}});@{gpus=$g;ram=[string](Get-CimInstance Win32_PhysicalMemory|Measure-Object Capacity -Sum).Sum;cpu=(Get-CimInstance Win32_Processor|Select-Object -First 1).Name;cores=(Get-CimInstance Win32_Processor|Select-Object -First 1).NumberOfCores;free=[string](Get-PSDrive C).Free}|ConvertTo-Json -Depth 4 -Compress`;
const GB = b => Math.round(+b / 2 ** 30 * 10) / 10;
function read(json, smi) {
  let j = {}; try { j = JSON.parse(json || '{}'); } catch { /* unknown stays unknown */ }
  let gpus = [].concat(j.gpus || []).filter(Boolean).map(g => ({ name: g.name, gb: +g.bytes ? GB(g.bytes) : null }));
  for (const l of (smi || '').trim().split('\n').filter(Boolean)) { const [name, total, used] = l.split(',').map(s => s.trim()); if (!+total) continue; const hit = gpus.find(g => g.name === name); const v = { name, gb: Math.round(+total / 1024 * 10) / 10, used: Math.round(+used / 1024 * 10) / 10 }; if (hit) Object.assign(hit, v); else gpus.push(v); }
  gpus.sort((a, b) => (b.gb || 0) - (a.gb || 0));
  return { gpus, ram: +j.ram ? Math.round(GB(j.ram)) : null, cpu: j.cpu?.trim() || null, cores: j.cores || null, free: +j.free ? Math.round(GB(j.free)) : null };
}
async function specs(exec = run) { return read(await exec('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', PS]), await exec('nvidia-smi', ['--query-gpu=name,memory.total,memory.used', '--format=csv,noheader,nounits'])); }
// The table from the build plan. Sizes are estimates until they are measured.
function advise(gb) {
  if (!gb) return null; const n = gb + .6; // a "12 GB" card reports slightly less
  return n >= 24 ? { fast: 'Qwen3.8 27B', size: 18, voice: 'small Qwen3-TTS' } : n >= 16 ? { fast: 'Gemma 4 12B', size: 8, voice: 'full Qwen3-TTS' } : n >= 12 ? { fast: 'Qwen3.5 9B', size: 6.6, voice: 'small Qwen3-TTS' } : n >= 10 ? { fast: 'Qwen3.5 9B', size: 6.6, voice: 'the voice on what is left of the card, or on the processor' } : n >= 8 ? { fast: 'Qwen3.5 4B', size: 4, voice: 'small Qwen3-TTS or Supertonic' } : { fast: 'Qwen3.5 4B, slowly', size: 4, voice: 'Supertonic or Kokoro' };
}
const T = (name, d, p) => ({ type: 'function', function: { name, description: d, parameters: { type: 'object', properties: Object.fromEntries(Object.entries(p).map(([k, v]) => [k, { type: 'string', description: v }])), required: Object.keys(p) } } });
const TOOLS = [T('open_app', 'Open a program', { name: 'program name' }), T('find_file', 'Find a file or folder by name', { name: 'words from the name' }), T('add_todo', 'Add a job to the to-do list', { text: 'the job' }), T('remind', 'Set a reminder', { text: 'what about', when: 'when, in the words of the user' }), T('take_note', 'Save a note', { text: 'the note' }), T('weather', 'Weather forecast', { day: 'which day' })];
const ASK = [['Could you open the calculator for me?', 'open_app', /calc/i], ['Where did I put the invoice from March?', 'find_file', /invoice/i], ['I need to buy light bulbs, put it with my jobs.', 'add_todo', /bulb/i], ['Give me a nudge about the oven at six.', 'remind', /oven/i], ['Write down that the spare key is with the neighbour.', 'take_note', /key/i], ['Will I need an umbrella tomorrow?', 'weather', /tomorrow/i], ['Thank you, that is kind.', null, /./], ['Start the web browser, please.', 'open_app', /browser|chrome|edge|firefox/i], ['Which folder has the holiday photos?', 'find_file', /holiday|photo/i], ['How many legs does a spider have?', null, /8|eight/i]];
const BASES = ['http://127.0.0.1:11436', 'http://127.0.0.1:11434', 'http://127.0.0.1:11435']; // Ollama's own place, and one used by an older app
async function models(get = fetch) {
  const all = []; let found = false;
  for (const base of BASES) try { const r = await get(base + '/api/tags', { signal: AbortSignal.timeout(3000) }); for (const m of (await r.json()).models) if (!/embed/i.test(m.name) && !all.some(x => x.name === m.name)) all.push({ name: m.name, gb: Math.round(m.size / 1e9 * 10) / 10, base }); found = true; } catch { /* nothing runs there */ }
  return found ? all : null;
}
async function time(model, { get = fetch, base = 'http://127.0.0.1:11434', step = () => {}, stopped = () => false } = {}) {
  const out = { model, right: 0, asked: 0, wrong: [], load: null, waits: [], speed: [], error: null };
  let think = { think: false };
  const call = async body => { try { return await send(body); } catch (e) { if (think.think === false && /think/i.test(e.message)) { think = {}; return send(body); } throw e; } };
  const send = body => get(base + '/api/chat', { method: 'POST', body: JSON.stringify({ model, stream: false, ...think, options: { temperature: 0 }, ...body }), signal: AbortSignal.timeout(180000) }).then(async r => { const j = await r.json(); if (!r.ok || j.error) throw new Error(j.error || 'HTTP ' + r.status); return j; });
  try {
    const w = await call({ messages: [{ role: 'user', content: 'Say hello.' }], keep_alive: '5m' }); out.load = w.load_duration / 1e9; step();
    for (const [q, tool, rx] of ASK) { if (stopped()) break; const t = Date.now(), r = await call({ messages: [{ role: 'system', content: 'You are a butler on a Windows PC. Use a tool when one fits, otherwise answer in one short sentence.' }, { role: 'user', content: q }], tools: TOOLS, keep_alive: '5m' }); out.waits.push(Date.now() - t); if (r.eval_duration) out.speed.push(r.eval_count / r.eval_duration * 1e9); const c = r.message.tool_calls?.[0]?.function, a = c && (typeof c.arguments === 'string' ? c.arguments : JSON.stringify(c.arguments)), ok = tool ? c?.name === tool && rx.test(a) : !c && rx.test(r.message.content || ''); out.asked++; if (ok) out.right++; else out.wrong.push(q); step(); }
  } catch (e) { out.error = e.message; }
  try { await get(base + '/api/generate', { method: 'POST', body: JSON.stringify({ model, keep_alive: 0 }), signal: AbortSignal.timeout(10000) }); } catch { /* it unloads by itself after five minutes */ }
  return out;
}
const med = l => l.length ? [...l].sort((a, b) => a - b)[l.length >> 1] : null;
function report(s, screens, list, tests) {
  const L = ['ALFRED: CHECK OF THIS PC', '', ...(s.gpus.length ? s.gpus.map(g => `Graphics card: ${g.name}, ${g.gb ? g.gb + ' GB' : 'memory unknown'}${g.used !== undefined ? ` (${g.used} GB in use now)` : ''}`) : ['Graphics card: could not be read']), `Normal memory (RAM): ${s.ram ? s.ram + ' GB' : 'could not be read'}`, `Processor: ${s.cpu || 'could not be read'}${s.cores ? `, ${s.cores} cores` : ''}`, `Free space on C: ${s.free !== null ? s.free + ' GB' : 'could not be read'}`, ...screens.map((d, i) => `Monitor ${i + 1}: ${d.w} x ${d.h}, scale ${Math.round(d.scale * 100)}%, ${d.hz} Hz`), ''];
  const a = advise(s.gpus[0]?.gb); if (a) L.push(`Suggested local AI, from the plan: ${a.fast} (about ${a.size} GB), with ${a.voice}. This is an estimate, not a measurement.`, '');
  if (list === null) L.push('Ollama is not running, so no local AI was found.'); else { L.push(`Local AIs found: ${list.map(m => `${m.name} (${m.gb} GB)`).join(', ') || 'none'}`); for (const t of tests) L.push('', t.model, t.error ? `  Stopped: ${t.error}` : `  Right: ${t.right} of ${t.asked}`, ...(t.load !== null ? [`  First start: ${t.load.toFixed(1)} s`] : []), ...(t.waits.length ? [`  Usual wait: ${(med(t.waits) / 1000).toFixed(2)} s, longest ${(Math.max(...t.waits) / 1000).toFixed(2)} s`] : []), ...(t.speed.length ? [`  Speed: ${Math.round(med(t.speed))} word pieces a second`] : []), ...t.wrong.map(q => `  Wrong: ${q}`)); }
  return L.join('\r\n') + '\r\n';
}
module.exports = { specs, read, advise, models, time, report, ASK };
