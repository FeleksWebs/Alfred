'use strict';
// PC A one-command bug-report triage helper.
// Usage:
//   node tools/triage-reports.js --dir <folder-with-sealed-json> [--key <private.pem>] [--out <digest.md>]
//   node tools/triage-reports.js --repo Owner/alfred-reports [--key <private.pem>] [--out <digest.md>]

const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const TRIAGE = require('../core/triage');
const { defaultPrivateKeyPath } = require('./keygen');

function pullFromGitHub(repo) {
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)) throw new Error('Invalid GitHub repo name.');
  const treeRaw = execFileSync('gh', ['api', `repos/${repo}/git/trees/HEAD?recursive=1`], { encoding: 'utf8', windowsHide: true });
  const tree = JSON.parse(treeRaw);
  const files = (tree.tree || []).filter(n => n.type === 'blob' && /^reports\/.+\.json$/.test(n.path)).slice(0, 200);
  const out = [];
  for (const f of files) {
    const raw = execFileSync('gh', ['api', `repos/${repo}/contents/${f.path}`, '--jq', '.content'], { encoding: 'utf8', windowsHide: true }).trim();
    const decoded = Buffer.from(raw.replace(/\s+/g, ''), 'base64').toString('utf8');
    out.push(decoded);
  }
  return out;
}

function run(opts = {}) {
  const keyPath = opts.keyPath || defaultPrivateKeyPath();
  if (!fs.existsSync(keyPath)) throw new Error(`Private key not found at ${keyPath}. Run "node tools/keygen.js" first.`);
  const privateKey = fs.readFileSync(keyPath, 'utf8');
  let envelopes = [];
  if (opts.dir) envelopes = TRIAGE.loadDir(opts.dir);
  else if (opts.repo) envelopes = pullFromGitHub(opts.repo);
  else {
    const defaultDir = path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), 'Alfred Desk Buddy', 'incoming-reports');
    envelopes = TRIAGE.loadDir(defaultDir);
  }
  const result = TRIAGE.triage(envelopes, privateKey);
  const markdown = TRIAGE.formatMarkdown(result);
  if (opts.outFile) {
    fs.mkdirSync(path.dirname(path.resolve(opts.outFile)), { recursive: true });
    fs.writeFileSync(opts.outFile, markdown, 'utf8');
  }
  return { result, markdown };
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const get = flag => { const i = args.indexOf(flag); return i >= 0 ? args[i + 1] : ''; };
  try {
    const { markdown } = run({
      dir: get('--dir'),
      repo: get('--repo'),
      keyPath: get('--key') || undefined,
      outFile: get('--out') || undefined
    });
    process.stdout.write(markdown);
  } catch (e) {
    console.error('triage-reports error:', e.message);
    process.exit(1);
  }
}

module.exports = { run, pullFromGitHub };
