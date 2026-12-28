'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { ask, Finder, safe, line } = require('../core/find');

// Fixed clock: Monday 28 December 2026, 11:05
const NOW = new Date(2026, 11, 28, 11, 5);

function makeTmp() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'alfred-find-'));
}

function put(root, rel, mtime = NOW, body = 'x') {
  const full = path.join(root, rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, body);
  fs.utimesSync(full, mtime, mtime);
  return full;
}

test('ask: invoice from March uses latest past March', () => {
  const r = ask('Find the invoice from March', NOW);
  assert.deepEqual(r.words, ['invoice']);
  assert.equal(r.types, null);
  assert.equal(r.newest, false);
  assert.deepEqual(r.from, new Date(2026, 2, 1));
  assert.deepEqual(r.to, new Date(2026, 3, 1));

  // When now is February 2026, "March" means March 2025
  const feb = new Date(2026, 1, 10, 12, 0);
  const prev = ask('Find the invoice from March', feb);
  assert.deepEqual(prev.from, new Date(2025, 2, 1));
  assert.deepEqual(prev.to, new Date(2025, 3, 1));
});

test('ask: speech-to-text queries, CV, PDF and documents folder', () => {
  assert.deepEqual(ask('Where is my CV', NOW), {
    words: ['cv'], types: null, from: null, to: null, newest: false,
  });

  const pdf = ask('Um Alfred can you please find a PDF about insurance for me', NOW);
  assert.deepEqual(pdf.words, ['insurance']);
  assert.deepEqual(pdf.types, ['.pdf']);
  assert.equal(pdf.from, null);
  assert.equal(pdf.newest, false);

  const docs = ask('Search my documents for holiday', NOW);
  assert.deepEqual(docs.words, ['holiday']);
  assert.equal(docs.types, null);
  assert.equal(docs.newest, false);
});

test('ask: photo saved yesterday, spoken times and number words', () => {
  const p = ask('Look for the photo I saved yesterday', NOW);
  assert.deepEqual(p.words, []);
  assert.ok(p.types.includes('.jpg') && p.types.includes('.png'));
  assert.deepEqual(p.from, new Date(2026, 11, 27));
  assert.deepEqual(p.to, new Date(2026, 11, 28));
  assert.equal(p.newest, false);

  const pm = ask('Look for the photo I saved yesterday at 5:00 PM', NOW);
  assert.deepEqual(pm.words, []);
  assert.deepEqual(pm.from, new Date(2026, 11, 27, 16, 0));
  assert.deepEqual(pm.to, new Date(2026, 11, 27, 18, 0));

  const dot = ask('Find the PDF I downloaded at 17.30', NOW);
  assert.deepEqual(dot.types, ['.pdf']);
  assert.deepEqual(dot.from, new Date(2026, 11, 27, 16, 30));
  assert.deepEqual(dot.to, new Date(2026, 11, 27, 18, 30));

  const ago = ask('Find the zip file from two days ago', NOW);
  assert.deepEqual(ago.words, []);
  assert.ok(ago.types.includes('.zip'));
  assert.deepEqual(ago.from, new Date(2026, 11, 26));
  assert.deepEqual(ago.to, new Date(2026, 11, 27));
});

test('ask: newest file vs last week/month', () => {
  const last = ask('Find the last file I downloaded', NOW);
  assert.deepEqual(last, { words: [], types: null, from: null, to: null, newest: true });

  const week = ask('Find the invoice from last week', NOW);
  assert.equal(week.newest, false);
  assert.deepEqual(week.from, new Date(2026, 11, 21));
  assert.deepEqual(week.to, new Date(2026, 11, 28));

  const month = ask('Find the spreadsheet from last month', NOW);
  assert.equal(month.newest, false);
  assert.ok(month.types.includes('.xlsx'));
  assert.deepEqual(month.from, new Date(2026, 10, 1));
  assert.deepEqual(month.to, new Date(2026, 11, 1));
});

test('ask: all 8 file kinds are recognised', () => {
  assert.ok(ask('Find a PDF about tax', NOW).types.includes('.pdf'));
  assert.ok(ask('Find my Word document about rent', NOW).types.includes('.docx'));
  assert.ok(ask('Find the Excel spreadsheet for budget', NOW).types.includes('.xlsx'));
  assert.ok(ask('Find a picture of sunset', NOW).types.includes('.jpg'));
  assert.ok(ask('Find the video from holiday', NOW).types.includes('.mp4'));
  assert.ok(ask('Find my music from November', NOW).types.includes('.mp3'));
  assert.ok(ask('Find the presentation about sales', NOW).types.includes('.pptx'));
  assert.ok(ask('Find the zip archive for photos', NOW).types.includes('.zip'));
});

test('ask: returns null when not about files on this PC', () => {
  const notFiles = [
    'find me a recipe',
    'look up the news',
    'where is Portugal',
    'where is my phone',
    'search YouTube for lofi',
    'find a restaurant',
    'find out when the train leaves',
    'find a word that rhymes with orange',
    'search my emails for invoice',
    'where are my keys',
    'look up what time it is in Tokyo',
    'find a cheap flight to Spain',
  ];
  for (const s of notFiles) {
    assert.equal(ask(s, NOW), null, `expected null for: ${s}`);
  }
});

test('Finder: scores name matches before folder matches, and newer before older', async () => {
  const tmp = makeTmp();
  try {
    const docs = path.join(tmp, 'Documents');
    const dl = path.join(tmp, 'Downloads');
    put(docs, 'holiday/notes.txt', new Date(2026, 11, 27));
    put(dl, 'holiday-plan.pdf', new Date(2026, 5, 10));
    put(docs, 'holiday-budget.xlsx', new Date(2026, 10, 5));

    const finder = new Finder({ roots: [docs, dl], now: NOW });
    const res = await finder.search(ask('Search my documents for holiday', NOW));
    assert.equal(res.cut, false);
    assert.deepEqual(res.hits.map(h => h.name), [
      'holiday-budget.xlsx', // name match, newer
      'holiday-plan.pdf',    // name match, older
      'notes.txt',           // folder match
    ]);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('Finder: small typing mistakes match for 5+ letters only', async () => {
  const tmp = makeTmp();
  try {
    const docs = path.join(tmp, 'Documents');
    put(docs, 'car-insurance.pdf', new Date(2026, 8, 1));
    put(docs, 'ink.pdf', new Date(2026, 8, 1));

    const finder = new Finder({ roots: [docs], now: NOW });
    const typo = await finder.search({ words: ['insurence'], types: ['.pdf'], from: null, to: null, newest: false });
    assert.deepEqual(typo.hits.map(h => h.name), ['car-insurance.pdf']);

    // Short word (< 5 letters) must not fuzzy-match
    const short = await finder.search({ words: ['inv'], types: null, from: null, to: null, newest: false });
    assert.deepEqual(short.hits, []);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('Finder: month in filename counts like the date', async () => {
  const tmp = makeTmp();
  try {
    const dl = path.join(tmp, 'Downloads');
    // All saved in April, but names carry March 2026 dates
    const april = new Date(2026, 3, 5);
    put(dl, 'invoice-2026-03.pdf', april);
    put(dl, 'invoice-march.pdf', april);
    put(dl, 'invoice-03-2026.pdf', april);
    put(dl, 'invoice-2025-03.pdf', new Date(2025, 2, 20)); // wrong year
    put(dl, 'invoice-april.pdf', april);                    // wrong month

    const finder = new Finder({ roots: [dl], now: NOW });
    const res = await finder.search(ask('Find the invoice from March', NOW));
    assert.deepEqual(res.hits.map(h => h.name).sort(), [
      'invoice-03-2026.pdf',
      'invoice-2026-03.pdf',
      'invoice-march.pdf',
    ]);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('Finder: newest returns at most 5 hits sorted newest first', async () => {
  const tmp = makeTmp();
  try {
    const dl = path.join(tmp, 'Downloads');
    for (let i = 1; i <= 8; i++) {
      put(dl, `item-${i}.pdf`, new Date(2026, 11, i, 10, 0));
    }
    const finder = new Finder({ roots: [dl], now: NOW });
    const res = await finder.search(ask('Find the last file I downloaded', NOW));
    assert.equal(res.hits.length, 5);
    assert.deepEqual(res.hits.map(h => h.name), ['item-8.pdf', 'item-7.pdf', 'item-6.pdf', 'item-5.pdf', 'item-4.pdf']);
    assert.equal(res.hits[0].folder, 'Downloads');
    assert.equal(res.hits[0].size, 1);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('Finder: skips hidden folders, node_modules, .git, vendor, AppData and custom skip', async () => {
  const tmp = makeTmp();
  try {
    const docs = path.join(tmp, 'Documents');
    const priv = path.join(docs, 'PrivateVault');
    put(docs, 'good-invoice.pdf', NOW);
    put(docs, '.hidden/invoice.pdf', NOW);
    put(docs, '.git/invoice.pdf', NOW);
    put(docs, 'node_modules/pkg/invoice.pdf', NOW);
    put(docs, 'vendor/lib/invoice.pdf', NOW);
    put(docs, 'AppData/Local/invoice.pdf', NOW);
    put(priv, 'secret-invoice.pdf', NOW);

    const finder = new Finder({ roots: [docs], now: NOW, skip: [priv] });
    const res = await finder.search(ask('Find the invoice', NOW));
    assert.deepEqual(res.hits.map(h => h.name), ['good-invoice.pdf']);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('Finder: does not follow directory links or junctions', async () => {
  const tmp = makeTmp();
  try {
    const docs = path.join(tmp, 'Documents');
    const outside = path.join(tmp, 'Outside');
    put(docs, 'real-cv.pdf', NOW);
    put(outside, 'linked-cv.pdf', NOW);

    const linkPath = path.join(docs, 'ShortcutDir');
    fs.symlinkSync(outside, linkPath, process.platform === 'win32' ? 'junction' : 'dir');

    const finder = new Finder({ roots: [docs], now: NOW });
    const res = await finder.search(ask('Where is my CV', NOW));
    assert.deepEqual(res.hits.map(h => h.name), ['real-cv.pdf']);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('Finder: stops at most limit and marks cut true', async () => {
  const tmp = makeTmp();
  try {
    const dl = path.join(tmp, 'Downloads');
    for (let i = 1; i <= 20; i++) put(dl, `doc-${i}.pdf`, NOW);

    const finder = new Finder({ roots: [dl], now: NOW, most: 5 });
    const res = await finder.search(ask('Find the last file I downloaded', NOW));
    assert.equal(res.cut, true);
    assert.equal(res.looked, 5);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('safe: allows direct open only for safe documents, pictures, music and video', () => {
  const yes = ['a.pdf', 'b.docx', 'c.xlsx', 'd.pptx', 'e.txt', 'f.jpg', 'g.png', 'h.mp3', 'i.mp4', 'C:\\Docs\\Note.PDF'];
  const no = [
    'archive.zip', 'pack.7z', 'app.exe', 'setup.msi', 'run.bat', 'fix.ps1', 'evil.vbs', 'script.js',
    'short.lnk', 'site.url', 'page.html', 'page.htm', 'macro.docm', 'macro.xlsm', 'macro.pptm',
    'vector.svg', 'noext', '', 'trailing.pdf ',
  ];
  for (const f of yes) assert.equal(safe(f), true, `expected safe: ${f}`);
  for (const f of no) assert.equal(safe(f), false, `expected unsafe: ${f}`);
});

test('line: formats name, folder and date cleanly', () => {
  assert.equal(
    line({ name: 'invoice-march.pdf', folder: 'Downloads', at: new Date(2026, 2, 14, 10, 0) }, NOW),
    'invoice-march.pdf, in Downloads, 14 March',
  );
  assert.equal(
    line({ name: 'notes.txt', folder: 'Desktop', at: new Date(2026, 11, 28, 9, 0) }, NOW),
    'notes.txt, in Desktop, today',
  );
  assert.equal(
    line({ name: 'photo.jpg', folder: 'Pictures', at: new Date(2026, 11, 27, 18, 0) }, NOW),
    'photo.jpg, in Pictures, yesterday',
  );
  assert.equal(
    line({ name: 'tax.pdf', folder: 'Documents', at: new Date(2025, 2, 14, 10, 0) }, NOW),
    'tax.pdf, in Documents, 14 March 2025',
  );
});

test('his own words for the newest files and for a time', () => { const W = new Date(2026, 11, 28, 14, 50), day = d => d && d.getDate(); for (const q of ['Can you just tell me the most recent download on the downloads folder?', 'Tell me the last downloaded file', "What's in the downloads folder?", 'What is in my documents folder', 'List my downloads', 'newest file on my desktop', "What's on my desktop"]) assert.equal(ask(q, W)?.newest, true, q); for (const [q, a, b] of [["yesterday's files", 27, 28], ['What files are from two days ago', 26, 27], ['What did I download today? The files', 28, 29], ['What are my files from this month', 1, 1], ['Tell me the files from the last 3 days', 26, 29]]) { const r = ask(q, W); assert.deepEqual([day(r?.from), day(r?.to)], [a, b], q); } for (const q of ['What is the latest news', 'What did I do yesterday', 'Any new emails today?', "What's on my list?", 'What is on my calendar this week']) assert.equal(ask(q, W), null, q); });
