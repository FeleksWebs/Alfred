'use strict';
const $ = id => document.getElementById(id);
const el = (tag, cls, txt) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (txt !== undefined) n.textContent = txt;
  return n;
};

const STAGES = ['1. Welcome', '2. AI & Voice', '3. Email & Cal', '4. Extras', '5. Ready'];

let env = { gpuName: '', gpuGb: 0, ramGb: 0, smartFit: true, hasSmart: false, models: [], tbFound: false, detectedAIs: [] };
let step = 0;
let initialized = false;
let choices = {
  addressMode: 'sir',
  userName: '',
  login: true,
  aiChoice: 'smart',
  aloud: 'asked',
  connectTb: true,
  calDir: '',
  onlineMode: 'none',
  musicAt: 'spotify',
  privateFolders: [],
  autoUpdate: false
};

function drawStepper() {
  const nav = $('steps');
  nav.replaceChildren();
  STAGES.forEach((label, i) => {
    const cls = 'stp' + (i === step ? ' on' : i < step ? ' done' : '');
    const b = el('button', cls, (i < step ? '✓ ' : '') + label);
    b.type = 'button';
    b.onclick = () => { step = i; draw(); };
    nav.appendChild(b);
  });
}

function drawStage0(root) {
  root.appendChild(el('h2', '', 'Welcome to Alfred'));
  root.appendChild(el('p', 'sub', 'Alfred is your private desktop assistant. Everything runs locally on your PC first — nothing leaves your computer unless you ask.'));

  const g3 = el('div', 'g3');
  const cards = [
    ['100% Offline-First', 'okt', 'Works cleanly with zero internet or online accounts required.'],
    ['Read-Only Safety', 'blt', 'Reads emails and files safely; always asks before changing anything.'],
    ['Encrypted Storage', '', 'Memories, lists, and settings stay encrypted in your Windows profile.']
  ];
  for (const [title, cls, desc] of cards) {
    const b = el('div', 'box');
    b.appendChild(el('b', cls, title));
    b.appendChild(el('p', '', desc));
    g3.appendChild(b);
  }
  root.appendChild(g3);

  const g2 = el('div', 'g2');
  const addrBox = el('div', 'box hi');
  addrBox.appendChild(el('b', '', 'How should Alfred address you?'));
  const arow = el('div', 'row');
  for (const [val, label] of [['name', 'First name'], ['sir', 'Sir'], ['none', 'No title']]) {
    const btn = el('button', 'ch' + (choices.addressMode === val ? ' on' : ''), label);
    btn.type = 'button';
    btn.onclick = () => { choices.addressMode = val; draw(); };
    arow.appendChild(btn);
  }
  addrBox.appendChild(arow);
  const inp = document.createElement('input');
  inp.type = 'text';
  inp.maxLength = 30;
  inp.value = choices.userName;
  inp.placeholder = 'Optional: type your first name...';
  inp.oninput = e => {
    choices.userName = e.target.value;
    if (choices.userName.trim() && choices.addressMode !== 'name') {
      choices.addressMode = 'name';
      arow.querySelectorAll('button').forEach((b, idx) => b.classList.toggle('on', idx === 0));
    }
  };
  addrBox.appendChild(inp);

  const winBox = el('div', 'box hi');
  winBox.appendChild(el('b', '', 'Start with Windows'));
  winBox.appendChild(el('p', '', 'Have Alfred quietly ready in the background when you sign in.'));
  const lbl = el('label', 'ck');
  const ck = document.createElement('input');
  ck.type = 'checkbox';
  ck.checked = choices.login;
  ck.onchange = e => { choices.login = e.target.checked; };
  lbl.append(ck, el('span', '', 'Launch Alfred automatically at sign-in'));
  winBox.appendChild(lbl);

  g2.append(addrBox, winBox);
  root.appendChild(g2);
}

function drawStage1(root) {
  const head = el('div', 'row sp');
  const left = el('div');
  left.appendChild(el('h2', '', 'PC Check, Offline AI & Voice'));
  left.appendChild(el('p', 'sub', 'Alfred checks your hardware so you get smooth offline answers and voice control.'));
  const hwText = env.gpuName
    ? `${env.gpuName}${env.gpuGb ? ` (${env.gpuGb} GB)` : ''}${env.ramGb ? ` · ${env.ramGb} GB RAM` : ''}`
    : (env.ramGb ? `${env.ramGb} GB RAM detected` : 'Hardware check ready');
  head.append(left, el('span', 'pill ok', hwText));
  root.appendChild(head);

  const opts = [];
  if (env.hasSmart) {
    opts.push(['keep', 'Keep installed Offline AI (Recommended)', `Ready on this PC: ${env.models.join(', ')}`, 'Already installed']);
  } else {
    opts.push(['smart', 'Smart Offline AI (Recommended)', '6.6 GB download · Best answers, file and email summaries.', env.smartFit ? 'Fits this PC well' : 'Needs ~8 GB VRAM or 16 GB RAM']);
    if (env.models.length) {
      opts.push(['keep', 'Keep current local AI', `Installed: ${env.models.join(', ')}`, 'Ready now']);
    }
  }
  opts.push(['off', 'Skip Offline AI for now', '0 MB · Instant offline lists, reminders, calendar, apps, and window layouts.', 'Add anytime in Settings']);

  const col = el('div', '');
  col.style.display = 'flex';
  col.style.flexDirection = 'column';
  col.style.gap = '9px';
  for (const [val, title, desc, badge] of opts) {
    const b = el('button', 'opt' + (choices.aiChoice === val ? ' on' : ''));
    b.type = 'button';
    const txt = el('div');
    txt.append(el('strong', '', title), el('small', '', desc));
    b.append(txt, el('span', 'pill', badge));
    b.onclick = () => { choices.aiChoice = val; draw(); };
    col.appendChild(b);
  }
  root.appendChild(col);

  const vbox = el('div', 'box hi');
  const vrow = el('div', 'row sp');
  const vl = el('div');
  vl.append(el('b', '', 'Voice & Push-to-Talk (Right Ctrl)'), el('p', '', 'Hold Right Ctrl to speak, or type anytime. Voice stays 100% on your PC.'));
  const vr = el('div', 'row');
  for (const [val, label] of [['asked', 'Speak when I talk'], ['always', 'Always speak'], ['never', 'Text only']]) {
    const b = el('button', 'ch' + (choices.aloud === val ? ' on' : ''), label);
    b.type = 'button';
    b.onclick = () => { choices.aloud = val; draw(); };
    vr.appendChild(b);
  }
  vrow.append(vl, vr);
  vbox.appendChild(vrow);
  root.appendChild(vbox);
}

function drawStage2(root) {
  root.appendChild(el('h2', '', 'Connect Email & Calendar'));
  root.appendChild(el('p', 'sub', 'Want Alfred to summarize recent emails and display your Today / 7-day / 30-day calendar? Everything here is optional — you can skip it cleanly.'));

  const tb = el('div', 'box hi');
  const th = el('div', 'row sp');
  th.append(
    el('b', '', 'Mozilla Thunderbird (Recommended for Email & Calendar)'),
    el('span', 'pill ' + (env.tbFound ? 'ok' : 'warn'), env.tbFound ? 'Installed on this PC' : 'Not detected yet')
  );
  tb.appendChild(th);
  tb.appendChild(el('p', '', 'It works great if you use Thunderbird — Alfred reads its local inbox directly in strict read-only mode (zero cloud passwords, and Alfred can never send, edit, or delete emails).'));

  const inner = el('div', 'box');
  if (env.tbFound) {
    const r = el('div', 'row sp');
    const l = el('div');
    l.append(el('b', 'okt', 'Thunderbird profile found automatically'), el('p', '', 'Read-only access enabled for newest emails and summaries.'));
    const ckLbl = el('label', 'ck');
    const ck = document.createElement('input');
    ck.type = 'checkbox';
    ck.checked = choices.connectTb;
    ck.onchange = e => { choices.connectTb = e.target.checked; };
    ckLbl.append(ck, el('span', '', 'Connect Thunderbird'));
    r.append(l, ckLbl);
    inner.appendChild(r);
  } else {
    const r = el('div', 'row sp');
    const l = el('div');
    l.append(el('b', '', 'Thunderbird is not installed yet'), el('p', '', 'Install free Thunderbird anytime and Alfred detects it automatically — or skip this step for now.'));
    const acts = el('div', 'row');
    const dl = el('button', 'btn pri', 'Get Thunderbird (Free)');
    dl.type = 'button';
    dl.onclick = () => alfred.send('setup', { op: 'getTb' });
    const re = el('button', 'btn', 'Re-check');
    re.type = 'button';
    re.onclick = () => alfred.send('setup', { op: 'recheckTb' });
    acts.append(dl, re);
    r.append(l, acts);
    inner.appendChild(r);
  }
  tb.appendChild(inner);
  root.appendChild(tb);

  const cal = el('div', 'box');
  const cr = el('div', 'row sp');
  const cl = el('div');
  cl.append(el('b', '', 'Local Calendar Folder (.ics files)'), el('p', '', choices.calDir ? `Linked folder: ${choices.calDir}` : 'Optional: choose a folder with .ics calendar files (Thunderbird, Google, or iCal export).'));
  const cacts = el('div', 'row');
  const pick = el('button', 'btn', choices.calDir ? 'Change Folder' : 'Choose Folder');
  pick.type = 'button';
  pick.onclick = () => alfred.send('setup', { op: 'pickCal' });
  cacts.appendChild(pick);
  if (choices.calDir) {
    const clr = el('button', 'btn ghost', 'Clear');
    clr.type = 'button';
    clr.onclick = () => { choices.calDir = ''; draw(); };
    cacts.appendChild(clr);
  }
  cr.append(cl, cacts);
  cal.appendChild(cr);
  root.appendChild(cal);
}

function drawStage3(root) {
  root.appendChild(el('h2', '', 'Optional Connections & Privacy'));
  root.appendChild(el('p', 'sub', 'Attach only what you want. Leave everything off for a 100% standalone offline assistant.'));

  const g2 = el('div', 'g2');

  const aiBox = el('div', 'box');
  aiBox.append(el('b', '', 'Online AI Tools (Optional)'), el('p', '', env.detectedAIs.length ? `Detected on this PC: ${env.detectedAIs.join(', ')}.` : 'Connect Claude, Gemini, or ChatGPT if installed — or keep Alfred 100% offline.'));
  const arow = el('div', 'row');
  for (const [val, label] of [['none', 'Offline only'], ['auto', 'Auto-detect'], ['custom', 'Connect tool…']]) {
    const b = el('button', 'ch' + (choices.onlineMode === val ? ' on' : ''), label);
    b.type = 'button';
    b.onclick = () => {
      choices.onlineMode = val;
      if (val === 'custom') alfred.send('setup', { op: 'connectAI' });
      draw();
    };
    arow.appendChild(b);
  }
  aiBox.appendChild(arow);

  const mBox = el('div', 'box');
  mBox.append(el('b', '', 'Music Player'), el('p', '', 'Where should Alfred open music when you ask?'));
  const mrow = el('div', 'row');
  for (const [val, label] of [['spotify', 'Spotify'], ['youtube', 'YouTube']]) {
    const b = el('button', 'ch' + (choices.musicAt === val ? ' on' : ''), label);
    b.type = 'button';
    b.onclick = () => { choices.musicAt = val; draw(); };
    mrow.appendChild(b);
  }
  mBox.appendChild(mrow);

  const pBox = el('div', 'box');
  const ph = el('div', 'row sp');
  ph.appendChild(el('b', '', 'Private Folders (Never Search)'));
  const addP = el('button', 'ch', '+ Add Folder');
  addP.type = 'button';
  addP.onclick = () => alfred.send('setup', { op: 'pickPrivate' });
  ph.appendChild(addP);
  pBox.appendChild(ph);
  pBox.appendChild(el('p', '', 'Alfred will never look inside these folders when finding files.'));
  const chips = el('div', 'chips');
  if (!choices.privateFolders.length) {
    chips.appendChild(el('span', 'pill', 'None added yet'));
  } else {
    for (const folder of choices.privateFolders) {
      const name = folder.split(/[\\/]/).filter(Boolean).at(-1) || folder;
      const chip = el('span', 'chip');
      chip.appendChild(el('span', '', name));
      const rm = el('button', '', '×');
      rm.type = 'button';
      rm.title = 'Remove';
      rm.onclick = () => { choices.privateFolders = choices.privateFolders.filter(x => x !== folder); draw(); };
      chip.appendChild(rm);
      chips.appendChild(chip);
    }
  }
  pBox.appendChild(chips);

  const uBox = el('div', 'box');
  uBox.append(el('b', '', 'Signed GitHub Releases Updates'), el('p', '', 'Opt-in check for cryptographically signed Alfred updates. Always asks Yes/Not now before downloading.'));
  const ulbl = el('label', 'ck');
  const uck = document.createElement('input');
  uck.type = 'checkbox';
  uck.checked = choices.autoUpdate;
  uck.onchange = e => { choices.autoUpdate = e.target.checked; };
  ulbl.append(uck, el('span', '', 'Check GitHub for signed updates'));
  uBox.appendChild(ulbl);

  g2.append(aiBox, mBox, pBox, uBox);
  root.appendChild(g2);
}

function drawStage4(root) {
  root.appendChild(el('span', 'pill ok', 'Setup Ready'));
  root.appendChild(el('h2', '', 'Alfred is ready on your desk'));
  root.appendChild(el('p', 'sub', 'Anything you skipped can be switched on anytime inside Alfred\'s tabbed Settings window.'));

  const aiLabel = choices.aiChoice === 'off'
    ? 'Off (fast offline commands only)'
    : choices.aiChoice === 'keep'
      ? (env.models[0] || 'Keep installed local AI')
      : (env.hasSmart ? 'Smart Offline AI (installed)' : 'Download Smart Offline AI (6.6 GB)');

  const rows = [
    ['Address you as', choices.addressMode === 'none' ? 'No title' : choices.addressMode === 'name' ? (choices.userName.trim() || 'No title') : 'Sir'],
    ['Offline AI', aiLabel],
    ['Voice', choices.aloud === 'asked' ? 'When you talk to him' : choices.aloud === 'always' ? 'Every answer' : 'Text only'],
    ['Email (Thunderbird)', env.tbFound && choices.connectTb ? 'Connected (Read-only)' : 'Skipped — attach anytime'],
    ['Calendar (.ics)', choices.calDir ? 'Linked folder' : 'Skipped — attach anytime'],
    ['Online AI tools', choices.onlineMode === 'none' ? 'Offline only' : 'Enabled when you ask'],
    ['Music', choices.musicAt === 'youtube' ? 'YouTube' : 'Spotify'],
    ['Signed Updates', choices.autoUpdate ? 'On (asks before download)' : 'Manual only']
  ];

  const g2 = el('div', 'g2');
  for (const [k, v] of rows) {
    const r = el('div', 'sumrow');
    r.append(el('span', '', k), el('b', '', v));
    g2.appendChild(r);
  }
  root.appendChild(g2);

  const tipsBox = el('div', 'box hi');
  tipsBox.appendChild(el('b', '', '3 things to try first:'));
  const ul = el('ul', 'tips');
  const items = [
    'Hold Right Ctrl and say: "Remind me in 10 minutes to stretch"',
    'Say: "Show my calendar and emails on the right edge"',
    'Say: "Open your settings" to customize looks, voice, or connected AIs'
  ];
  for (const t of items) ul.appendChild(el('li', '', t));
  tipsBox.appendChild(ul);
  root.appendChild(tipsBox);
}

function draw() {
  drawStepper();
  $('stag').textContent = `Stage ${step + 1} of ${STAGES.length}`;
  const root = $('body');
  root.replaceChildren();
  if (step === 0) drawStage0(root);
  else if (step === 1) drawStage1(root);
  else if (step === 2) drawStage2(root);
  else if (step === 3) drawStage3(root);
  else drawStage4(root);

  $('back').disabled = step === 0;
  $('skip').hidden = !(step === 1 || step === 2 || step === 3);
  $('next').textContent = step === STAGES.length - 1 ? 'Meet Alfred' : 'Continue';
}

$('back').onclick = () => { if (step > 0) { step--; draw(); } };
$('skip').onclick = () => {
  if (step === 2) choices.connectTb = false;
  if (step < STAGES.length - 1) { step++; draw(); }
};
$('next').onclick = () => {
  if (step < STAGES.length - 1) { step++; draw(); }
  else alfred.send('setup', { op: 'finish', choices });
};
$('x').onclick = () => alfred.send('close');
addEventListener('keydown', e => { if (e.key === 'Escape') alfred.send('close'); });

alfred.on('setup', v => {
  if (!v || typeof v !== 'object') return;
  if (v.env) {
    env = { ...env, ...v.env };
    if (!initialized && v.env.defaults) {
      choices = { ...choices, ...v.env.defaults };
      initialized = true;
    }
  }
  if (typeof v.tbFound === 'boolean') {
    env.tbFound = v.tbFound;
    if (v.tbFound) choices.connectTb = true;
  }
  if (typeof v.calDir === 'string') choices.calDir = v.calDir;
  if (typeof v.addPrivate === 'string' && v.addPrivate && !choices.privateFolders.includes(v.addPrivate)) {
    choices.privateFolders = [...choices.privateFolders, v.addPrivate];
  }
  if (Array.isArray(v.detectedAIs)) env.detectedAIs = v.detectedAIs;
  draw();
});

alfred.send('ready');
