'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), P = require('../core/pccheck');
test('reads the PC, and says so when it cannot', async () => {
  const s = P.read(JSON.stringify({ gpus: { name: 'NVIDIA GeForce RTX 4070', bytes: '12878610432' }, ram: '34359738368', cpu: 'Test CPU ', cores: 8, free: '107374182400' }), 'NVIDIA GeForce RTX 4070, 12282, 1024\n');
  assert.deepEqual(s, { gpus: [{ name: 'NVIDIA GeForce RTX 4070', gb: 12, used: 1 }], ram: 32, cpu: 'Test CPU', cores: 8, free: 100 });
  assert.equal(P.advise(12).fast, 'Qwen3.5 9B'); assert.equal(P.advise(15.99).fast, 'Gemma 4 12B'); assert.equal(P.advise(null), null);
  const e = await P.specs(async () => null); assert.equal(e.gpus.length, 0); assert.match(P.report(e, [], null, []), /could not be read/); assert.match(P.report(e, [], null, []), /Ollama is not running/);
});
test('times a local AI fairly', async () => {
  const seen = [], get = async (u, o) => { const b = JSON.parse(o.body); seen.push([u, b]); if (u.endsWith('generate')) return { ok: true, json: async () => ({}) }; const q = b.messages.at(-1).content, a = P.ASK.find(x => x[0] === q), m = !a ? { content: 'Hello' } : a[1] ? { content: '', tool_calls: [{ function: { name: a[1] === 'weather' ? 'open_app' : a[1], arguments: { x: q } } }] } : { content: 'Eight, sir.' }; return { ok: true, json: async () => ({ message: m, load_duration: 2e9, eval_count: 20, eval_duration: 1e9 }) }; };
  let n = 0; const r = await P.time('demo', { get, step: () => n++ }); assert.equal(r.error, null); assert.equal(r.asked, 10); assert.equal(n, 11); assert.ok(r.wrong.includes('Will I need an umbrella tomorrow?')); assert.equal(r.right, 9, r.wrong.join()); assert.equal(seen.at(-1)[1].keep_alive, 0); assert.ok(seen.every(x => x[0].startsWith('http://127.0.0.1:')));
  const bad = await P.time('x', { get: async () => ({ ok: false, status: 500, json: async () => ({ error: 'out of memory' }) }) }); assert.equal(bad.error, 'out of memory');
});
test('finds local AIs in both places and copes with models that must think', async () => {
  const get = async u => { if (!u.includes('11435')) throw new Error('nobody home'); return { ok: true, json: async () => ({ models: [{ name: 'a:8b', size: 5.2e9 }, { name: 'nomic-embed-text', size: 1 }] }) }; };
  assert.deepEqual(await P.models(get), [{ name: 'a:8b', gb: 5.2, base: 'http://127.0.0.1:11435' }]); assert.equal(await P.models(async () => { throw new Error('x'); }), null);
  let n = 0; const r = await P.time('a', { base: 'http://127.0.0.1:11435', get: async (u, o) => { assert.ok(u.includes('11435')); n++; return 'think' in JSON.parse(o.body) ? { ok: false, status: 400, json: async () => ({ error: 'does not support thinking' }) } : { ok: true, json: async () => ({ message: { content: 'Eight' }, load_duration: 1 }) }; } }); assert.equal(r.error, null); assert.equal(r.asked, 10); assert.equal(P.advise(10).fast, 'Qwen3.5 9B');
});
