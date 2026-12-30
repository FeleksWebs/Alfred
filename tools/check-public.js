'use strict';
// Pre-flight public GitHub release check: runs check-personal.js AND verifies no private keys,
// tokens, builder notes, or personal data folders exist inside the project tree.
const fs = require('fs'), path = require('path'), cp = require('child_process');
const root = path.resolve(__dirname, '..');

const FORBIDDEN_DIRS = new Set(['builders', 'backups', 'notes-for-outsourced-ai', 'models', 'whisper', 'calendar']);
const FORBIDDEN_FILES = [/^alfred-(?:do|did|update|voice|hearing|use|screen-log|download)\.txt$/i, /^alfred-(?:wish-list|learning|stress-results|test-results)\.md$/i, /\.(?:pem|key|enc|pfx|p12)$/i];
const SECRET_RE = [
  ['GitHub token', /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b|\bgithub_pat_[A-Za-z0-9_]{20,}\b/],
  ['Private key block', /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/],
  ['API key', /\b(?:sk-ant-[A-Za-z0-9_-]{20,}|sk-[A-Za-z0-9]{32,}|AIza[0-9A-Za-z_-]{35})\b/]
];
const SKIP = new Set(['node_modules', '.git', 'dist']);
const issues = [];

function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name), rel = path.relative(root, full);
    if (e.isDirectory()) {
      if (SKIP.has(e.name)) continue;
      if (FORBIDDEN_DIRS.has(e.name.toLowerCase())) { issues.push(`forbidden dir: ${rel}`); continue; }
      walk(full);
    } else if (e.isFile()) {
      if (FORBIDDEN_FILES.some(r => r.test(e.name))) { issues.push(`forbidden file: ${rel}`); continue; }
      if (!/\.(?:js|json|html|css|md|txt|ps1|yml|yaml)$/i.test(e.name)) continue;
      const text = fs.readFileSync(full, 'utf8');
      for (const [label, re] of SECRET_RE) {
        if (re.test(text)) issues.push(`${label} in ${rel}`);
      }
    }
  }
}

walk(root);
const personal = cp.spawnSync(process.execPath, [path.join(__dirname, 'check-personal.js')], { cwd: root, encoding: 'utf8' });
if (personal.status !== 0) issues.push('check-personal.js failed: ' + (personal.stdout || personal.stderr || '').trim());

if (issues.length) {
  console.error('Public release check FAILED:\n' + issues.map(i => '- ' + i).join('\n'));
  process.exit(1);
}
console.log('Public release check PASSED: no secrets, private keys, builder files, or personal data found.');
