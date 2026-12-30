'use strict';
const fs = require('fs');
const path = require('path');
const SEAL = require('./seal');

function fingerprint(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/\b\d{4}-\d{2}-\d{2}[t ]\d{2}:\d{2}(?::\d{2})?(?:z)?\b/gi, '')
    .replace(/\bv?\d+\.\d+\.\d+\b/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .slice(0, 140);
}

function summaryLine(text) {
  const first = String(text || '')
    .split(/\r?\n/)
    .map(l => l.trim())
    .find(l => l && !/^what went wrong:?$/i.test(l) && !/^about the app:?$/i.test(l)) || String(text || '').trim();
  const clean = first.replace(/\s+/g, ' ').trim();
  return clean.length > 110 ? clean.slice(0, 107).trimEnd() + '...' : clean;
}

function triage(envelopes, privateKeyPem) {
  const list = Array.isArray(envelopes) ? envelopes : [];
  let valid = 0, skipped = 0;
  const byKey = new Map();

  for (const item of list) {
    let env = item;
    if (typeof item === 'string') {
      try { env = JSON.parse(item); } catch { skipped++; continue; }
    }
    let opened;
    try {
      opened = SEAL.open(env, privateKeyPem);
    } catch {
      skipped++;
      continue;
    }
    valid++;
    const fp = fingerprint(opened.text) || opened.id;
    let group = byKey.get(fp);
    if (!group) {
      group = {
        fingerprint: fp,
        summary: summaryLine(opened.text),
        text: opened.text,
        count: 0,
        latestAt: opened.sentAt || opened.at || '',
        versions: new Set(),
        ids: []
      };
      byKey.set(fp, group);
    }
    group.count++;
    group.ids.push(opened.id);
    if (opened.version) group.versions.add(opened.version);
    const ts = opened.sentAt || opened.at || '';
    if (ts > group.latestAt) {
      group.latestAt = ts;
      group.text = opened.text;
    }
  }

  const groups = [...byKey.values()]
    .map(g => ({ ...g, versions: [...g.versions].sort() }))
    .sort((a, b) => (b.count - a.count) || b.latestAt.localeCompare(a.latestAt));

  return { total: list.length, valid, skipped, unique: groups.length, groups };
}

function loadDir(dir, maxFiles = 500) {
  const out = [];
  if (!dir || !fs.existsSync(dir)) return out;
  const walk = cur => {
    if (out.length >= maxFiles) return;
    let entries;
    try { entries = fs.readdirSync(cur, { withFileTypes: true }); } catch { return; }
    for (const ent of entries) {
      if (out.length >= maxFiles) break;
      const full = path.join(cur, ent.name);
      if (ent.isDirectory()) walk(full);
      else if (ent.isFile() && ent.name.toLowerCase().endsWith('.json')) {
        try {
          const st = fs.statSync(full);
          if (st.size > 0 && st.size <= 16384) out.push(fs.readFileSync(full, 'utf8'));
        } catch {}
      }
    }
  };
  walk(dir);
  return out;
}

function formatChat(res, maxItems = 6) {
  if (!res || !res.valid) {
    return res && res.skipped
      ? `No readable bug reports found (${res.skipped} could not be decrypted).`
      : 'There are no encrypted bug reports waiting to review.';
  }
  const head = `${res.valid} report${res.valid === 1 ? '' : 's'} (${res.unique} unique${res.skipped ? `, ${res.skipped} skipped` : ''}):`;
  const bullets = res.groups.slice(0, maxItems).map(g => {
    const cnt = g.count > 1 ? ` (${g.count}x)` : '';
    const ver = g.versions.length ? ` [v${g.versions.at(-1)}]` : '';
    return `- ${g.summary}${cnt}${ver}`;
  });
  if (res.groups.length > maxItems) bullets.push(`- ...and ${res.groups.length - maxItems} more.`);
  return `${head}\n${bullets.join('\n')}`;
}

function formatMarkdown(res) {
  const lines = [
    '# Alfred Bug Report Triage Digest',
    '',
    `- Total files: ${res.total}`,
    `- Decrypted: ${res.valid}`,
    `- Unique issues: ${res.unique}`,
    `- Skipped/unreadable: ${res.skipped}`,
    ''
  ];
  if (!res.groups.length) {
    lines.push('No readable bug reports.');
    return lines.join('\n') + '\n';
  }
  res.groups.forEach((g, idx) => {
    const ver = g.versions.length ? g.versions.join(', ') : 'unknown';
    lines.push(`## ${idx + 1}. ${g.summary}`);
    lines.push(`- Count: ${g.count}`);
    lines.push(`- Versions: ${ver}`);
    lines.push(`- Latest: ${g.latestAt}`);
    lines.push(`- IDs: ${g.ids.join(', ')}`);
    lines.push('');
    lines.push('```text');
    lines.push(g.text);
    lines.push('```');
    lines.push('');
  });
  return lines.join('\n');
}

const SEND_NEG = /\b(?:send|file|submit|create|make|write|start|log|report a|report the|report this|calendar|email|emails|mail|weather|music|todo|to-do|shopping|reminder|reminders)\b/i;

function ask(raw) {
  const s = String(raw || '').toLowerCase().replace(/[?!.,]+/g, ' ').replace(/\s+/g, ' ').trim()
    .replace(/^(?:(?:um+|uh+|well|so|actually|please)\s+)+/, '')
    .replace(/^(?:(?:hey|hi|ok|okay)\s+)?alfred\s+/, '')
    .replace(/^(?:(?:can|could|would|will) you\s+)?(?:please\s+)?/, '')
    .replace(/\s+(?:please|now)$/, '')
    .trim();
  if (!s || s.length > 100) return false;
  if (SEND_NEG.test(s)) return false;
  if (/^(?:open|show(?: me)?|bring up|pull up)\s+(?:the\s+|my\s+)?(?:developer\s+|creator\s+)?bugs?\s+inbox$/.test(s)) return true;
  return /^(?:review|triage|decrypt|check|show(?: me)?|read|inspect|list|pull)\s+(?:all\s+|the\s+|my\s+|any\s+)?(?:incoming\s+|new\s+|encrypted\s+|pending\s+|tester\s+|github\s+)?(?:bug|error|problem|issue)\s+reports?(?:\s+(?:inbox|queue|digest|summary))?$/.test(s);
}

module.exports = { fingerprint, summaryLine, triage, loadDir, formatChat, formatMarkdown, ask };
