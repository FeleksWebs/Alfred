'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const SEAL = require('./seal');
const TRIAGE = require('./triage');
const RELAY = require('./relay');

const VALID_STATUS = new Set(['new', 'reviewing', 'fixed']);
const FIXED_TTL_MS = 30 * 86400 * 1000;
const REPO_RE = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;

function keyDir(userData) {
  return path.join(userData, 'dev-keys');
}

function privateKeyPath(userData) {
  return path.join(keyDir(userData), 'private.pem');
}

function publicKeyPath(userData) {
  return path.join(keyDir(userData), 'public.pem');
}

function inboxDir(userData) {
  return path.join(userData, 'incoming-reports');
}

function hasKey(userData) {
  return fs.existsSync(privateKeyPath(userData));
}

function readPublicKey(userData) {
  const localPub = publicKeyPath(userData);
  if (fs.existsSync(localPub)) {
    const pem = fs.readFileSync(localPub, 'utf8').trim();
    if (SEAL.isPublicKeyPem(pem)) return pem;
  }
  const cfg = RELAY.loadConfig();
  if (SEAL.isPublicKeyPem(cfg.publicKey)) return cfg.publicKey;
  return '';
}

function ensureKey(userData, opts = {}) {
  const priv = privateKeyPath(userData);
  const pub = publicKeyPath(userData);
  if (fs.existsSync(priv)) {
    return { created: false, privatePath: priv, publicPath: pub };
  }
  const { publicKey, privateKey } = SEAL.generateKeys();
  fs.mkdirSync(keyDir(userData), { recursive: true });
  fs.writeFileSync(priv, privateKey, { mode: 0o600 });
  fs.writeFileSync(pub, publicKey, 'utf8');
  if (opts.publicKeysJson && fs.existsSync(opts.publicKeysJson)) {
    try {
      const cur = JSON.parse(fs.readFileSync(opts.publicKeysJson, 'utf8'));
      if (!SEAL.isPublicKeyPem(cur.publicKey)) {
        cur.publicKey = publicKey.trim();
        fs.writeFileSync(opts.publicKeysJson, JSON.stringify(cur, null, 2) + '\n', 'utf8');
      }
    } catch {}
  }
  return { created: true, privatePath: priv, publicPath: pub };
}

function createTestReport(userData, version = '0.59.25', customText = '') {
  if (!hasKey(userData)) return { ok: false, why: 'no-key' };
  const pub = readPublicKey(userData);
  if (!pub) return { ok: false, why: 'no-public-key' };
  const text = (customText && customText.trim()) ||
    `What went wrong:\nAlfred keeps mishearing the word "world" when I speak to him.\n\nAbout the app:\nAlfred ${version}, ${new Date().toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}\nLocal AI: loaded`;
  const env = SEAL.seal(text.slice(0, SEAL.MAX_TEXT), pub, { version });
  const dir = path.join(inboxDir(userData), 'local-test');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${env.id}.json`);
  fs.writeFileSync(file, JSON.stringify(env, null, 2) + '\n', 'utf8');
  return { ok: true, id: env.id, file };
}

function cleanStatuses(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [k, v] of Object.entries(raw)) {
    if (typeof k !== 'string' || k.length > 160) continue;
    if (typeof v === 'string' && VALID_STATUS.has(v)) {
      out[k] = { status: v, fixedAt: null };
    } else if (v && typeof v === 'object' && VALID_STATUS.has(v.status)) {
      const fixedAt = v.status === 'fixed' && Number.isFinite(v.fixedAt) ? v.fixedAt : null;
      out[k] = { status: v.status, fixedAt };
    }
  }
  return out;
}

function setStatusEntry(statusMap, fp, status, now = Date.now()) {
  const next = cleanStatuses(statusMap);
  if (typeof fp !== 'string' || !fp || !VALID_STATUS.has(status)) return next;
  next[fp] = { status, fixedAt: status === 'fixed' ? now : null };
  return next;
}

function deleteReport(userData, ids) {
  const want = new Set((Array.isArray(ids) ? ids : []).filter(x => typeof x === 'string' && /^[a-f0-9]{16}$/.test(x)));
  if (!want.size) return 0;
  const root = inboxDir(userData);
  if (!fs.existsSync(root)) return 0;
  let removed = 0;
  const walk = cur => {
    let entries;
    try { entries = fs.readdirSync(cur, { withFileTypes: true }); } catch { return; }
    for (const ent of entries) {
      const full = path.join(cur, ent.name);
      if (ent.isDirectory()) {
        if (ent.name === '.git') continue;
        walk(full);
      } else if (ent.isFile() && ent.name.toLowerCase().endsWith('.json')) {
        const stem = path.basename(ent.name, '.json');
        let hit = want.has(stem);
        if (!hit) {
          try {
            const parsed = JSON.parse(fs.readFileSync(full, 'utf8'));
            if (parsed && want.has(parsed.id)) hit = true;
          } catch {}
        }
        if (hit) {
          try { fs.unlinkSync(full); removed++; } catch {}
        }
      }
    }
  };
  walk(root);
  return removed;
}

function pruneExpiredFixed(userData, statusMap = {}, opts = {}) {
  const now = Number.isFinite(opts.now) ? opts.now : Date.now();
  const next = cleanStatuses(statusMap);
  if (!hasKey(userData)) return { pruned: 0, statusMap: next };
  const st = loadState(userData, next, { ...opts, now });
  let pruned = 0;
  for (const item of st.items) {
    if (item.status === 'fixed' && Number.isFinite(item.fixedAt) && now - item.fixedAt >= FIXED_TTL_MS) {
      deleteReport(userData, item.ids);
      delete next[item.fp];
      pruned++;
    }
  }
  for (const [fp, entry] of Object.entries(next)) {
    if (entry.status === 'fixed' && Number.isFinite(entry.fixedAt) && now - entry.fixedAt >= FIXED_TTL_MS) {
      delete next[fp];
    }
  }
  return { pruned, statusMap: next };
}

function loadState(userData, statusMap = {}, opts = {}) {
  const now = Number.isFinite(opts.now) ? opts.now : Date.now();
  const keyOk = hasKey(userData);
  const cfg = opts.config || RELAY.loadConfig();
  const repo = cfg.reportsRepo || cfg.githubRepo || '';
  const statuses = cleanStatuses(statusMap);

  if (!keyOk) {
    return {
      hasKey: false,
      repo,
      ownerVerified: false,
      ownerLogin: opts.ownerLogin || '',
      total: 0,
      valid: 0,
      skipped: 0,
      counts: { all: 0, new: 0, reviewing: 0, fixed: 0 },
      items: [],
      statusMsg: opts.statusMsg || 'Set up your PC A creator key to decrypt and view bug reports.'
    };
  }

  const priv = fs.readFileSync(privateKeyPath(userData), 'utf8');
  const envelopes = TRIAGE.loadDir(opts.dir || inboxDir(userData));
  const res = TRIAGE.triage(envelopes, priv);

  const items = res.groups.map(g => {
    const entry = statuses[g.fingerprint];
    const st = entry ? entry.status : 'new';
    const fixedAt = st === 'fixed' ? (entry.fixedAt || now) : null;
    const daysLeft = st === 'fixed' ? Math.max(0, Math.ceil((FIXED_TTL_MS - Math.max(0, now - fixedAt)) / 86400000)) : null;
    return {
      fp: g.fingerprint,
      id: g.ids[0] || '',
      ids: g.ids,
      title: g.summary,
      text: g.text,
      count: g.count,
      version: g.versions.at(-1) || '',
      versions: g.versions,
      latestAt: g.latestAt,
      status: st,
      fixedAt,
      daysLeft
    };
  });

  const counts = {
    all: items.length,
    new: items.filter(x => x.status === 'new').length,
    reviewing: items.filter(x => x.status === 'reviewing').length,
    fixed: items.filter(x => x.status === 'fixed').length
  };

  return {
    hasKey: true,
    repo,
    ownerVerified: !!opts.ownerVerified,
    ownerLogin: opts.ownerLogin || '',
    total: res.total,
    valid: res.valid,
    skipped: res.skipped,
    counts,
    items,
    statusMsg: opts.statusMsg || (items.length ? `Decrypted locally with PC A private key (${res.valid} report${res.valid === 1 ? '' : 's'}).` : 'PC A private key verified. No encrypted reports in inbox yet.')
  };
}

function syncGitHub(userData, repo, opts = {}) {
  const cleanRepo = String(repo || '').trim();
  if (!REPO_RE.test(cleanRepo)) return { ok: false, why: 'no-repo' };
  const expectedOwner = cleanRepo.split('/')[0];
  const exec = opts.exec || ((cmd, args, extraEnv = {}) => execFileSync(cmd, args, {
    encoding: 'utf8',
    windowsHide: true,
    timeout: 20000,
    env: { ...process.env, ...extraEnv }
  }));

  // 1) Prefer gh CLI when installed (explicit owner login verification)
  let ghMissing = false;
  let login = '';
  try {
    login = String(exec('gh', ['api', 'user', '--jq', '.login']) || '').trim();
  } catch (e) {
    const msg = String(e.message || '');
    if (e.code === 'ENOENT' || /ENOENT|not recognized/i.test(msg)) ghMissing = true;
    else ghMissing = true; // fall back to native git credential manager
  }

  if (!ghMissing && login) {
    if (login.toLowerCase() !== expectedOwner.toLowerCase()) {
      return { ok: false, why: 'not-owner', login, expected: expectedOwner };
    }
    let tree;
    try {
      const raw = exec('gh', ['api', `repos/${cleanRepo}/git/trees/HEAD?recursive=1`]);
      tree = JSON.parse(raw);
    } catch (e) {
      return { ok: false, why: /404|Not Found/i.test(String(e.message || '')) ? 'repo-not-found' : 'fetch-failed', detail: e.message, login, repo: cleanRepo };
    }

    const dest = path.join(inboxDir(userData), 'github');
    fs.mkdirSync(dest, { recursive: true });
    const files = (tree.tree || []).filter(n => n.type === 'blob' && /^reports\/.+\.json$/.test(n.path)).slice(0, 200);
    let added = 0;

    for (const f of files) {
      const safeName = path.basename(f.path).replace(/[^A-Za-z0-9_.-]/g, '');
      if (!safeName.endsWith('.json')) continue;
      const outFile = path.join(dest, safeName);
      if (fs.existsSync(outFile)) continue;
      try {
        const b64 = String(exec('gh', ['api', `repos/${cleanRepo}/contents/${f.path}`, '--jq', '.content']) || '').trim();
        const decoded = Buffer.from(b64.replace(/\s+/g, ''), 'base64').toString('utf8');
        if (Buffer.byteLength(decoded, 'utf8') <= 16384) {
          fs.writeFileSync(outFile, decoded, 'utf8');
          added++;
        }
      } catch {}
    }

    return { ok: true, method: 'gh', login, added, totalRemote: files.length };
  }

  // 2) Fallback: native git with Windows Git Credential Manager (GIT_TERMINAL_PROMPT=0 prevents hanging)
  const cloneDir = path.join(inboxDir(userData), 'github-repo');
  const remoteUrl = `https://github.com/${cleanRepo}.git`;
  const gitEnv = { GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never' };
  const beforeCount = TRIAGE.loadDir(cloneDir).length;
  try {
    if (fs.existsSync(path.join(cloneDir, '.git'))) {
      exec('git', ['-C', cloneDir, 'pull', '--ff-only', 'origin'], gitEnv);
    } else {
      fs.mkdirSync(path.dirname(cloneDir), { recursive: true });
      exec('git', ['clone', '--depth', '1', remoteUrl, cloneDir], gitEnv);
    }
  } catch (e) {
    const errText = `${e.stderr || ''} ${e.stdout || ''} ${e.message || ''}`;
    if (/Repository not found|not found/i.test(errText)) {
      return { ok: false, why: 'repo-not-found', repo: cleanRepo };
    }
    if (/Authentication failed|could not read Username|403|Permission|denied/i.test(errText)) {
      return { ok: false, why: 'auth-failed', repo: cleanRepo };
    }
    if (/ENOENT|not recognized/i.test(errText)) {
      return { ok: false, why: 'gh-unavailable', repo: cleanRepo };
    }
    return { ok: false, why: 'fetch-failed', detail: errText.slice(0, 180), repo: cleanRepo };
  }

  const afterCount = TRIAGE.loadDir(cloneDir).length;
  return {
    ok: true,
    method: 'git',
    login: expectedOwner,
    added: Math.max(0, afterCount - beforeCount),
    totalRemote: afterCount
  };
}

function formatForAI(item) {
  if (!item) return '';
  const cnt = item.count > 1 ? `, ${item.count} reports` : '';
  const ver = item.version ? `, v${item.version}` : '';
  return `Fix Alfred bug report (${item.id}${cnt}${ver}):\n${item.text}`;
}

module.exports = {
  VALID_STATUS,
  FIXED_TTL_MS,
  keyDir,
  privateKeyPath,
  publicKeyPath,
  inboxDir,
  hasKey,
  readPublicKey,
  ensureKey,
  createTestReport,
  cleanStatuses,
  setStatusEntry,
  deleteReport,
  pruneExpiredFixed,
  loadState,
  syncGitHub,
  formatForAI
};
