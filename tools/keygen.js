'use strict';
// Generates PC A's RSA-2048 keypair for encrypted bug reports and release signing.
// Public key -> core/public-keys.json (safe for GitHub).
// Private key -> %APPDATA%\Alfred Desk Buddy\dev-keys\private.pem (NEVER inside git repo).

const fs = require('fs');
const path = require('path');
const os = require('os');
const SEAL = require('../core/seal');

function defaultPrivateKeyPath() {
  const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
  return path.join(appData, 'Alfred Desk Buddy', 'dev-keys', 'private.pem');
}

function run(opts = {}) {
  const keyPath = opts.privatePath || defaultPrivateKeyPath();
  const pubFile = opts.publicFile || path.join(__dirname, '..', 'core', 'public-keys.json');
  const force = !!opts.force;

  if (!force && fs.existsSync(keyPath)) {
    throw new Error(`Private key already exists at ${keyPath}. Pass --force to overwrite.`);
  }
  const { publicKey, privateKey } = SEAL.generateKeys();
  fs.mkdirSync(path.dirname(keyPath), { recursive: true });
  fs.writeFileSync(keyPath, privateKey, { mode: 0o600 });

  let existing = { githubRepo: '', bugRelayUrl: '', publicKey: '' };
  try { existing = { ...existing, ...JSON.parse(fs.readFileSync(pubFile, 'utf8')) }; } catch {}
  existing.publicKey = publicKey.trim();
  fs.writeFileSync(pubFile, JSON.stringify(existing, null, 2) + '\n', 'utf8');
  return { keyPath, pubFile, publicKey };
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const force = args.includes('--force');
  try {
    const r = run({ force });
    console.log('Generated Alfred RSA-2048 keypair.');
    console.log('  Public key saved to (safe for GitHub):', r.pubFile);
    console.log('  Private key saved OUTSIDE repo to:    ', r.keyPath);
  } catch (e) {
    console.error('keygen error:', e.message);
    process.exit(1);
  }
}

module.exports = { run, defaultPrivateKeyPath };
