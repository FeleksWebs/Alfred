'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const SEAL = require('../core/seal');
const RELAY = require('../core/relay');
const keygen = require('../tools/keygen');
const worker = require('../deploy/bug-relay/worker');

const keys = SEAL.generateKeys();

test('seal and open round-trip across 100 varied plain-text reports', () => {
  const samples = [
    'Calendar window clipped when resized small.',
    'Voice stopped listening after monitor sleep.',
    'Email list showed duplicates.\nLine 2 with tab\tand UTF-8: café, Łódź, 日本語, £45.',
    'A'.repeat(SEAL.MAX_TEXT)
  ];
  for (let i = 0; i < 96; i++) {
    samples.push(`Report #${i}: action failed after ${i * 3} seconds on display ${(i % 3) + 1}.`);
  }
  for (const text of samples) {
    const env = SEAL.seal(text, keys.publicKey, { version: '0.59.22' });
    assert.equal(SEAL.validEnvelope(env), true);
    const bytes = Buffer.byteLength(JSON.stringify(env), 'utf8');
    assert.ok(bytes <= SEAL.MAX_ENVELOPE_BYTES, `envelope too large: ${bytes}`);
    assert.equal(JSON.stringify(env).includes(text.slice(0, 24)), false, 'plaintext leaked in envelope');
    const out = SEAL.open(env, keys.privateKey);
    assert.equal(out.text, text.trim());
    assert.equal(out.version, '0.59.22');
    assert.equal(out.id, env.id);
  }
});

test('seal rejects oversized text, attachments/data-URIs, binary control chars, and wrong keys', () => {
  assert.throws(() => SEAL.seal('', keys.publicKey));
  assert.throws(() => SEAL.seal('   ', keys.publicKey));
  assert.throws(() => SEAL.seal('x'.repeat(SEAL.MAX_TEXT + 1), keys.publicKey));
  assert.throws(() => SEAL.seal('hello\x00world', keys.publicKey));
  assert.throws(() => SEAL.seal('see data:image/png;base64,iVBORw0KGgo=', keys.publicKey));
  assert.throws(() => SEAL.seal(Buffer.from('abc'), keys.publicKey));
  assert.throws(() => SEAL.seal('valid text', keys.privateKey));
});

test('open detects tampered ciphertext, tag, IV, or wrong private key', () => {
  const env = SEAL.seal('Sensitive bug details here.', keys.publicKey);
  const other = SEAL.generateKeys();
  assert.throws(() => SEAL.open(env, other.privateKey));

  const badCt = { ...env, ct: Buffer.from('tampered-ciphertext').toString('base64') };
  assert.throws(() => SEAL.open(badCt, keys.privateKey));

  const tagBuf = Buffer.from(env.tag, 'base64');
  tagBuf[0] ^= 0xff;
  assert.throws(() => SEAL.open({ ...env, tag: tagBuf.toString('base64') }, keys.privateKey));

  const extra = { ...env, attachment: 'nope' };
  assert.equal(SEAL.validEnvelope(extra), false);
  assert.throws(() => SEAL.open(extra, keys.privateKey));
});

test('relay validates HTTPS URLs strictly and sends sealed payloads via transport', async () => {
  assert.equal(RELAY.validUrl('https://alfred-bug-relay.example.workers.dev/report'), true);
  assert.equal(RELAY.validUrl('http://alfred-bug-relay.example.workers.dev/report'), false);
  assert.equal(RELAY.validUrl('https://localhost/report'), false);
  assert.equal(RELAY.validUrl('https://127.0.0.1/report'), false);
  assert.equal(RELAY.validUrl('https://192.168.1.5/report'), false);
  assert.equal(RELAY.validUrl('https://user:pass@example.com/report'), false);
  assert.equal(RELAY.validUrl('file:///C:/test.json'), false);

  // Unconfigured default template returns not-configured cleanly
  const uncfg = await RELAY.send('test bug', { config: { bugRelayUrl: '', publicKey: '' } });
  assert.equal(uncfg.ok, false);
  assert.equal(uncfg.why, 'not-configured');

  let captured = null;
  const res = await RELAY.send('Calendar snap offset by 4px.', {
    config: { bugRelayUrl: 'https://relay.example.workers.dev', publicKey: keys.publicKey },
    version: '0.59.22',
    testerCode: 'beta-01',
    transport: async (url, body, headers) => {
      captured = { url, body, headers };
      return { status: 201, body: '{"ok":true}' };
    }
  });
  assert.equal(res.ok, true);
  assert.equal(captured.headers['X-Alfred-Tester'], 'beta-01');
  const parsed = JSON.parse(captured.body);
  assert.equal(SEAL.open(parsed, keys.privateKey).text, 'Calendar snap offset by 4px.');
});

test('keygen writes public key to JSON and private key outside repo without overwriting', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'alfred-kg-'));
  const priv = path.join(dir, 'private.pem');
  const pub = path.join(dir, 'public-keys.json');
  fs.writeFileSync(pub, JSON.stringify({ githubRepo: 'Owner/Alfred', bugRelayUrl: 'https://r.example.com', publicKey: '' }));
  try {
    const out = keygen.run({ privatePath: priv, publicFile: pub });
    assert.ok(fs.existsSync(priv));
    const json = JSON.parse(fs.readFileSync(pub, 'utf8'));
    assert.equal(json.githubRepo, 'Owner/Alfred');
    assert.equal(json.bugRelayUrl, 'https://r.example.com');
    assert.equal(SEAL.isPublicKeyPem(json.publicKey), true);
    assert.throws(() => keygen.run({ privatePath: priv, publicFile: pub }), /already exists/);
    const env = SEAL.seal('keygen check', json.publicKey);
    assert.equal(SEAL.open(env, fs.readFileSync(priv, 'utf8')).text, 'keygen check');
    assert.ok(out.publicKey);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Cloudflare Worker gatekeeper enforces 10/hr IP limit, 50/day cap, tester code, schema, and duplicate drop', async () => {
  const uploads = [];
  let fakeNow = Date.parse('2026-12-30T12:00:00Z');
  const handle = worker.createHandler({
    now: () => fakeNow,
    fetch: async (url, init) => {
      uploads.push({ url, init });
      return new Response(JSON.stringify({ content: { path: 'ok' } }), { status: 201 });
    }
  });
  const env = { GH_TOKEN: 'dummy-worker-test-val', GH_REPO: 'Owner/alfred-reports', TESTER_CODES: 'alpha-1,beta-2' };

  const mkReq = (body, ip = '203.0.113.1', code = 'alpha-1', method = 'POST') => new Request('https://relay.example.com/', {
    method,
    headers: {
      'content-type': 'application/json',
      'cf-connecting-ip': ip,
      ...(code ? { 'x-alfred-tester': code } : {})
    },
    body: method === 'POST' ? body : undefined
  });

  // Wrong method -> 405
  assert.equal((await handle(mkReq('', '203.0.113.1', 'alpha-1', 'GET'), env)).status, 405);

  // Oversized payload -> 413
  assert.equal((await handle(mkReq('x'.repeat(9000)), env)).status, 413);

  // Invalid tester code -> 403
  const env1 = SEAL.seal('Bug 1', keys.publicKey);
  assert.equal((await handle(mkReq(JSON.stringify(env1), '203.0.113.1', 'wrong-code'), env)).status, 403);

  // Invalid schema / attachment -> 400
  assert.equal((await handle(mkReq(JSON.stringify({ ...env1, file: 'bad.exe' })), env)).status, 400);

  // Valid report -> 201 and written to private reports repo
  const ok1 = await handle(mkReq(JSON.stringify(env1)), env);
  assert.equal(ok1.status, 201);
  assert.equal(uploads.length, 1);
  assert.match(uploads[0].url, /^https:\/\/api\.github\.com\/repos\/Owner\/alfred-reports\/contents\/reports\/2026-12-30\/[a-f0-9]{16}\.json$/);

  // Duplicate payload -> 200 duplicate without second GitHub write
  const dup = await handle(mkReq(JSON.stringify(env1)), env);
  assert.equal(dup.status, 200);
  assert.equal((await dup.json()).duplicate, true);
  assert.equal(uploads.length, 1);

  // Send 9 more unique reports from same IP (total 10 in hour) -> all 201
  for (let i = 2; i <= 10; i++) {
    const e = SEAL.seal(`Bug #${i} from IP 1`, keys.publicKey);
    const r = await handle(mkReq(JSON.stringify(e), '203.0.113.1'), env);
    assert.equal(r.status, 201, `report ${i} should pass`);
  }
  // 11th report in same hour from same IP -> 429!
  const e11 = SEAL.seal('Bug #11 over IP limit', keys.publicKey);
  const r11 = await handle(mkReq(JSON.stringify(e11), '203.0.113.1'), env);
  assert.equal(r11.status, 429);
  assert.equal(r11.headers.get('retry-after'), '3600');

  // Different IPs can send up to 50/day total (40 more reports across 5 IPs)
  for (let i = 11; i <= 50; i++) {
    const ip = `203.0.113.${10 + Math.floor(i / 8)}`;
    const e = SEAL.seal(`Global report #${i}`, keys.publicKey);
    const r = await handle(mkReq(JSON.stringify(e), ip), env);
    assert.equal(r.status, 201, `global report ${i} should pass`);
  }
  // 51st report globally on same day -> 429!
  const e51 = SEAL.seal('Global report #51 over daily cap', keys.publicKey);
  const r51 = await handle(mkReq(JSON.stringify(e51), '203.0.113.99'), env);
  assert.equal(r51.status, 429);
  assert.equal((await r51.json()).error, 'daily-cap-reached');
});
