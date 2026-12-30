'use strict';

// Alfred Encrypted Bug-Report Gatekeeper (Cloudflare Worker)
// - Zero secrets in code: set GH_TOKEN, GH_REPO, and optional TESTER_CODES as Worker Secrets.
// - Accepts ONLY sealed plain-text envelopes <= 8 KB (zero attachments).
// - Enforces 10 reports/hour per IP and 50 reports/day globally, plus duplicate drop.
// - Writes ONLY to reports/<YYYY-MM-DD>/<id>.json in a separate private GitHub repo (e.g. alfred-reports).

const MAX_BYTES = 8192;
const PER_IP_PER_HOUR = 10;
const GLOBAL_PER_DAY = 50;
const ALG = 'RSA-OAEP-256+AES-256-GCM';
const KEYS = ['v', 'alg', 'id', 'sentAt', 'ek', 'iv', 'tag', 'ct'];
const B64 = /^[A-Za-z0-9+/]+={0,2}$/;
const REPO_RE = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;

function b64Len(s) {
  const pad = s.endsWith('==') ? 2 : s.endsWith('=') ? 1 : 0;
  return Math.floor((s.length * 3) / 4) - pad;
}

function validEnvelope(env) {
  if (!env || typeof env !== 'object' || Array.isArray(env)) return false;
  const k = Object.keys(env);
  if (k.length !== KEYS.length) return false;
  for (const name of KEYS) if (!Object.prototype.hasOwnProperty.call(env, name)) return false;
  if (env.v !== 1 || env.alg !== ALG) return false;
  if (typeof env.id !== 'string' || !/^[a-f0-9]{16}$/.test(env.id)) return false;
  if (typeof env.sentAt !== 'string' || env.sentAt.length > 40 || Number.isNaN(Date.parse(env.sentAt))) return false;
  for (const f of ['ek', 'iv', 'tag', 'ct']) {
    if (typeof env[f] !== 'string' || !env[f] || !B64.test(env[f])) return false;
  }
  if (b64Len(env.iv) !== 12 || b64Len(env.tag) !== 16) return false;
  const ekLen = b64Len(env.ek), ctLen = b64Len(env.ct);
  if (ekLen < 128 || ekLen > 1024 || ctLen < 2 || ctLen > 6000) return false;
  return true;
}

function jsonResp(obj, status = 200, extra = {}) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...extra }
  });
}

async function sha256Hex(str) {
  const data = new TextEncoder().encode(str);
  const hash = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(hash)].map(b => b.toString(16).padStart(2, '0')).join('');
}

function toBase64Utf8(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function createHandler(opts = {}) {
  const mem = new Map();
  const nowFn = opts.now || (() => Date.now());
  const fetchFn = opts.fetch || ((...a) => fetch(...a));

  async function kvGet(env, key) {
    if (env.RL_KV) return env.RL_KV.get(key);
    const hit = mem.get(key);
    if (!hit || hit.exp <= nowFn()) { mem.delete(key); return null; }
    return hit.val;
  }
  async function kvPut(env, key, val, ttlSec) {
    if (env.RL_KV) return env.RL_KV.put(key, String(val), { expirationTtl: ttlSec });
    mem.set(key, { val: String(val), exp: nowFn() + ttlSec * 1000 });
  }

  return async function handle(request, env = {}) {
    if (request.method !== 'POST') return jsonResp({ error: 'method-not-allowed' }, 405);

    const cl = Number(request.headers.get('content-length') || '0');
    if (cl > MAX_BYTES) return jsonResp({ error: 'payload-too-large' }, 413);

    const raw = await request.text();
    const rawBytes = new TextEncoder().encode(raw).length;
    if (!rawBytes || rawBytes > MAX_BYTES) return jsonResp({ error: 'payload-too-large' }, 413);

    if (env.TESTER_CODES) {
      const allowed = String(env.TESTER_CODES).split(',').map(s => s.trim()).filter(Boolean);
      const got = (request.headers.get('x-alfred-tester') || '').trim();
      if (allowed.length && !allowed.includes(got)) return jsonResp({ error: 'invalid-tester-code' }, 403);
    }

    let envelope;
    try { envelope = JSON.parse(raw); } catch { return jsonResp({ error: 'invalid-json' }, 400); }
    if (!validEnvelope(envelope)) return jsonResp({ error: 'invalid-envelope' }, 400);

    const now = new Date(nowFn());
    const dayKey = now.toISOString().slice(0, 10);
    const hourKey = now.toISOString().slice(0, 13);
    const ip = (request.headers.get('cf-connecting-ip') || request.headers.get('x-forwarded-for') || 'unknown').split(',')[0].trim();
    const ipHash = (await sha256Hex(ip)).slice(0, 16);

    // Duplicate payload drop (same ciphertext within 24h)
    const dupKey = `dup:${(await sha256Hex(envelope.ct)).slice(0, 24)}`;
    if (await kvGet(env, dupKey)) return jsonResp({ ok: true, duplicate: true }, 200);

    // Per-IP rate limit: 10 reports/hour
    const ipKey = `ip:${ipHash}:${hourKey}`;
    const ipCount = Number(await kvGet(env, ipKey) || '0');
    if (ipCount >= PER_IP_PER_HOUR) {
      return jsonResp({ error: 'ip-rate-limit', limit: PER_IP_PER_HOUR }, 429, { 'Retry-After': '3600' });
    }

    // Global daily cap: 50 reports/day
    const globKey = `day:${dayKey}`;
    const globCount = Number(await kvGet(env, globKey) || '0');
    if (globCount >= GLOBAL_PER_DAY) {
      return jsonResp({ error: 'daily-cap-reached', limit: GLOBAL_PER_DAY }, 429, { 'Retry-After': '86400' });
    }

    const repo = String(env.GH_REPO || '').trim();
    const token = String(env.GH_TOKEN || '').trim();
    if (!REPO_RE.test(repo) || !token) return jsonResp({ error: 'relay-not-configured' }, 503);

    const filePath = `reports/${dayKey}/${envelope.id}.json`;
    const ghUrl = `https://api.github.com/repos/${repo}/contents/${filePath}`;
    const ghBody = JSON.stringify({
      message: `bug report ${envelope.id}`,
      content: toBase64Utf8(JSON.stringify(envelope, null, 2) + '\n')
    });

    const ghRes = await fetchFn(ghUrl, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json',
        'User-Agent': 'Alfred-Bug-Relay'
      },
      body: ghBody
    });

    if (!ghRes.ok) return jsonResp({ error: 'upstream-failed', status: ghRes.status }, 502);

    await kvPut(env, ipKey, ipCount + 1, 3700);
    await kvPut(env, globKey, globCount + 1, 86500);
    await kvPut(env, dupKey, '1', 86400);

    return jsonResp({ ok: true, id: envelope.id }, 201);
  };
}

const defaultHandler = createHandler();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { createHandler, validEnvelope, MAX_BYTES, PER_IP_PER_HOUR, GLOBAL_PER_DAY };
}
// Cloudflare Workers ES-module entrypoint compatibility:
// When deploying with Wrangler, use `export default { fetch: defaultHandler };` (see README.md).
