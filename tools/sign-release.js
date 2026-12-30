'use strict';
// Signs release files on PC A using %APPDATA%\Alfred Desk Buddy\dev-keys\private.pem.
// Produces SHA256SUMS.txt and SHA256SUMS.txt.sig to upload alongside a GitHub Release.

const fs = require('fs');
const path = require('path');
const UPDATER = require('../core/updater');
const { defaultPrivateKeyPath } = require('./keygen');

function signFiles(files, opts = {}) {
  if (!Array.isArray(files) || !files.length) throw new Error('Pass at least one release file to sign.');
  const keyPath = opts.privatePath || defaultPrivateKeyPath();
  if (!fs.existsSync(keyPath)) throw new Error(`Private key not found at ${keyPath}. Run "node tools/keygen.js" first.`);
  const privateKey = fs.readFileSync(keyPath, 'utf8');
  const outDir = opts.outDir || path.dirname(path.resolve(files[0]));

  const lines = [];
  for (const f of files) {
    const abs = path.resolve(f);
    const data = fs.readFileSync(abs);
    lines.push(`${UPDATER.sha256(data)}  ${path.basename(abs)}`);
  }
  const sumsText = lines.join('\n') + '\n';
  const sigB64 = UPDATER.signChecksums(sumsText, privateKey);

  const sumsFile = path.join(outDir, 'SHA256SUMS.txt');
  const sigFile = path.join(outDir, 'SHA256SUMS.txt.sig');
  fs.writeFileSync(sumsFile, sumsText, 'utf8');
  fs.writeFileSync(sigFile, sigB64 + '\n', 'utf8');
  return { sumsFile, sigFile, sumsText, sigB64 };
}

if (require.main === module) {
  const files = process.argv.slice(2).filter(a => !a.startsWith('--'));
  try {
    const r = signFiles(files);
    console.log('Signed release files successfully:');
    console.log(' ', r.sumsFile);
    console.log(' ', r.sigFile);
  } catch (e) {
    console.error('sign-release error:', e.message);
    process.exit(1);
  }
}

module.exports = { signFiles };
