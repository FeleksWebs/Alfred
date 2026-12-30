'use strict';
const fs = require('fs');
const path = require('path');
const https = require('https');
const SEAL = require('./seal');

const KEYS_FILE = path.join(__dirname, 'public-keys.json');

function loadConfig(file = KEYS_FILE) {
  try {
    const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
    return {
      githubRepo: typeof raw.githubRepo === 'string' ? raw.githubRepo.trim() : '',
      reportsRepo: typeof raw.reportsRepo === 'string' ? raw.reportsRepo.trim() : '',
      bugRelayUrl: typeof raw.bugRelayUrl === 'string' ? raw.bugRelayUrl.trim() : '',
      publicKey: typeof raw.publicKey === 'string' ? raw.publicKey.trim() : ''
    };
  } catch {
    return { githubRepo: '', reportsRepo: '', bugRelayUrl: '', publicKey: '' };
  }
}

function validUrl(u) {
  if (typeof u !== 'string' || !u || u.length > 300) return false;
  try {
    const parsed = new URL(u);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    const h = parsed.hostname.toLowerCase();
    if (!h || h === 'localhost' || h === '127.0.0.1' || h === '::1' || h.endsWith('.local')) return false;
    if (/^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.|169\.254\.)/.test(h)) return false;
    return true;
  } catch {
    return false;
  }
}

function ready(cfg = loadConfig()) {
  return !!(cfg && validUrl(cfg.bugRelayUrl) && SEAL.isPublicKeyPem(cfg.publicKey));
}

function postJson(url, body, headers, timeoutMs = 12000) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const data = Buffer.from(body, 'utf8');
    const req = https.request({
      hostname: u.hostname,
      port: u.port || 443,
      path: u.pathname + u.search,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': data.length,
        'User-Agent': 'Alfred-Desk-Buddy',
        ...headers
      }
    }, res => {
      let text = '';
      res.setEncoding('utf8');
      res.on('data', chunk => { if (text.length < 2048) text += chunk; });
      res.on('end', () => resolve({ status: res.statusCode || 0, body: text }));
    });
    req.setTimeout(timeoutMs, () => { req.destroy(new Error('timeout')); });
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

async function send(plainText, opts = {}) {
  const cfg = opts.config || loadConfig();
  if (!ready(cfg)) return { ok: false, why: 'not-configured' };
  const clean = String(plainText || '').replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '').trim().slice(0, SEAL.MAX_TEXT);
  if (!SEAL.isPlainText(clean)) return { ok: false, why: 'invalid-text' };
  const envelope = SEAL.seal(clean, cfg.publicKey, { version: opts.version || '' });
  const body = JSON.stringify(envelope);
  const headers = {};
  if (typeof opts.testerCode === 'string' && opts.testerCode.trim()) {
    headers['X-Alfred-Tester'] = opts.testerCode.trim().slice(0, 80);
  }
  const transport = opts.transport || postJson;
  try {
    const res = await transport(cfg.bugRelayUrl, body, headers, opts.timeoutMs || 12000);
    if (res.status >= 200 && res.status < 300) return { ok: true, id: envelope.id, status: res.status };
    if (res.status === 429) return { ok: false, why: 'rate-limited', status: 429 };
    if (res.status === 403) return { ok: false, why: 'code-rejected', status: 403 };
    return { ok: false, why: 'http-' + res.status, status: res.status };
  } catch (e) {
    return { ok: false, why: e.message || 'network-error' };
  }
}

module.exports = { KEYS_FILE, loadConfig, validUrl, ready, send };
