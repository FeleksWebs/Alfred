'use strict';
const crypto = require('crypto');
const https = require('https');
const SEAL = require('./seal');

const REPO_RE = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;

function validRepo(repo) {
  return typeof repo === 'string' && REPO_RE.test(repo.trim()) && !repo.includes('..');
}

function releaseUrl(repo) {
  if (!validRepo(repo)) return null;
  return `https://api.github.com/repos/${repo.trim()}/releases/latest`;
}

function validReleasePageUrl(url, repo) {
  if (!validRepo(repo) || typeof url !== 'string') return false;
  const prefix = `https://github.com/${repo.trim()}/releases/`;
  return url.startsWith(prefix);
}

function validAssetUrl(url, repo) {
  if (!validRepo(repo) || typeof url !== 'string') return false;
  const prefix = `https://github.com/${repo.trim()}/releases/download/`;
  return url.startsWith(prefix);
}

function parseVersion(v) {
  if (typeof v !== 'string') return null;
  const m = v.trim().match(/^v?(\d+)\.(\d+)\.(\d+)(?:-[0-9A-Za-z.-]+)?$/);
  if (!m) return null;
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

function newer(latest, current) {
  const a = parseVersion(latest), b = parseVersion(current);
  if (!a || !b) return false;
  for (let i = 0; i < 3; i++) {
    if (a[i] > b[i]) return true;
    if (a[i] < b[i]) return false;
  }
  return false;
}

function sha256(data) {
  return crypto.createHash('sha256').update(data).digest('hex');
}

function verifySha256(data, expectedHex) {
  if (typeof expectedHex !== 'string' || !/^[a-fA-F0-9]{64}$/.test(expectedHex.trim())) return false;
  const got = Buffer.from(sha256(data), 'hex');
  const want = Buffer.from(expectedHex.trim().toLowerCase(), 'hex');
  return got.length === want.length && crypto.timingSafeEqual(got, want);
}

function signChecksums(text, privateKeyPem) {
  if (typeof text !== 'string' || !text.trim()) throw new Error('Empty checksums.');
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(text, 'utf8');
  signer.end();
  return signer.sign(privateKeyPem, 'base64');
}

function verifyChecksums(text, sigB64, publicKeyPem) {
  if (typeof text !== 'string' || typeof sigB64 !== 'string' || !SEAL.isPublicKeyPem(publicKeyPem)) return false;
  try {
    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(text, 'utf8');
    verifier.end();
    return verifier.verify(publicKeyPem, Buffer.from(sigB64.trim(), 'base64'));
  } catch {
    return false;
  }
}

function parseChecksums(text) {
  const out = {};
  for (const raw of String(text || '').split(/\r?\n/)) {
    const m = raw.trim().match(/^([a-fA-F0-9]{64})\s+\*?([^\s/\\]+)$/);
    if (m) out[m[2]] = m[1].toLowerCase();
  }
  return out;
}

function formatNotes(body) {
  const lines = String(body || '')
    .replace(/<[^>]+>/g, '')
    .split(/\r?\n/)
    .map(l => l.trim().replace(/^[-*•]+\s*/, '').replace(/^#+\s*/, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').trim())
    .filter(l => l.length >= 3 && !/^sha256/i.test(l));
  const picked = lines.slice(0, 6).map(l => (l.length > 120 ? l.slice(0, 117).trimEnd() + '...' : l));
  return picked.length ? picked.map(l => `- ${l}`).join('\n') : '- Improvements and bug fixes.';
}

function getJson(url, timeoutMs = 10000) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const req = https.request({
      hostname: u.hostname,
      port: u.port || 443,
      path: u.pathname + u.search,
      method: 'GET',
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'Alfred-Desk-Buddy'
      }
    }, res => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', c => { if (body.length < 131072) body += c; });
      res.on('end', () => {
        if (res.statusCode < 200 || res.statusCode >= 300) return reject(new Error('http-' + res.statusCode));
        try { resolve(JSON.parse(body)); } catch { reject(new Error('bad-json')); }
      });
    });
    req.setTimeout(timeoutMs, () => req.destroy(new Error('timeout')));
    req.on('error', reject);
    req.end();
  });
}

async function check(opts = {}) {
  const repo = typeof opts.repo === 'string' ? opts.repo.trim() : '';
  const current = String(opts.current || '0.0.0').replace(/^v/i, '');
  const url = releaseUrl(repo);
  if (!url) return { ok: false, configured: false, why: 'not-configured' };
  const fetcher = opts.fetchJson || getJson;
  try {
    const rel = await fetcher(url, opts.timeoutMs || 10000);
    const tag = String(rel?.tag_name || '').trim();
    const latest = tag.replace(/^v/i, '');
    if (!parseVersion(latest)) return { ok: false, configured: true, why: 'bad-release-version' };
    const isNewer = newer(latest, current);
    const htmlUrl = validReleasePageUrl(rel?.html_url, repo) ? rel.html_url : `https://github.com/${repo}/releases/latest`;
    const assets = Array.isArray(rel?.assets)
      ? rel.assets
          .filter(a => a && typeof a.name === 'string' && validAssetUrl(a.browser_download_url, repo))
          .map(a => ({ name: a.name, url: a.browser_download_url, size: Number(a.size) || 0 }))
      : [];
    return {
      ok: true,
      configured: true,
      upToDate: !isNewer,
      latest,
      current,
      bullets: formatNotes(rel?.body || ''),
      htmlUrl,
      assets
    };
  } catch (e) {
    return { ok: false, configured: true, why: e.message || 'network-error' };
  }
}

const NEG_DOMAIN = /\b(?:calendar|schedule|event|events|meeting|meetings|reminder|reminders|list|lists|to-?do|shopping|note|notes|email|emails|mail|weather|news|score|scores|status|windows|driver|drivers|steam|game|games|spotify|chrome|firefox|thunderbird|phone|bios|my\s+(?:profile|password|address|file|files|folder|doc|document|task|tasks|memory|memories))\b/i;

function ask(raw) {
  const s = String(raw || '').toLowerCase().replace(/[?!.,]+/g, ' ').replace(/\s+/g, ' ').trim()
    .replace(/^(?:(?:um+|uh+|well|so|actually|sorry|please)\s+)+/, '');
  if (!s || s.length > 140) return false;
  if (NEG_DOMAIN.test(s)) return false;

  // Direct "check for updates" / "look for updates" / "check github for updates"
  if (/^(?:(?:hey |hi |ok |okay )?alfred\s+)?(?:(?:can|could|would|will) you\s+)?(?:please\s+)?(?:check|look|see|search)(?:\s+github|\s+online)?\s+(?:for\s+)?(?:any\s+)?(?:new\s+)?(?:alfred\s+)?updates?(?:\s+(?:for|of)\s+(?:alfred|yourself|you))?(?:\s+on\s+github)?(?:\s+please|\s+now)?$/.test(s)) return true;

  // "is there a new version / update (of alfred)?" / "are there any updates?"
  if (/^(?:(?:hey |hi |ok |okay )?alfred\s+)?(?:is there|are there|do you have|got|have you got|has there been|did)\s+(?:a\s+|any\s+)?(?:new(?:er)?|latest)?\s*(?:alfred\s+)?(?:update|updates|version|release|build)(?:\s+(?:of|for)\s+(?:alfred|you|yourself))?(?:\s+(?:out|available|ready|on github|yet|come out))?$/.test(s)) return true;

  // "update alfred" / "update yourself" / "check alfred version/updates"
  if (/^(?:(?:hey |hi |ok |okay )?alfred\s+)?(?:(?:can|could|would|will) you\s+)?(?:please\s+)?(?:update\s+(?:alfred|yourself)|check\s+(?:for\s+)?(?:a\s+)?(?:new(?:er)?\s+)?(?:alfred\s+)?(?:version|release|update)|check\s+if\s+(?:there\s*(?:'s|is)\s+)?(?:a\s+)?(?:new(?:er)?\s+)?(?:update|version|release)(?:\s+(?:of|for)\s+(?:alfred|you|yourself))?(?:\s+(?:available|out|on github))?|am i on the (?:latest|newest)\s+(?:version|release|build)(?:\s+of\s+alfred)?|is alfred up to date|are you up to date)(?:\s+please|\s+now)?$/.test(s)) return true;

  // "any new updates / any updates available / new version of alfred"
  if (/^(?:(?:hey |hi |ok |okay )?alfred\s+)?(?:any\s+(?:new\s+)?(?:alfred\s+)?(?:updates?|releases?|versions?)(?:\s+(?:available|out|yet|on github))?|check\s+updates?(?:\s+now|\s+please)?)$/.test(s)) return true;

  return false;
}

module.exports = {
  validRepo,
  releaseUrl,
  validReleasePageUrl,
  validAssetUrl,
  parseVersion,
  newer,
  sha256,
  verifySha256,
  signChecksums,
  verifyChecksums,
  parseChecksums,
  formatNotes,
  check,
  ask
};
