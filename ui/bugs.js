'use strict';
const $ = id => document.getElementById(id);
const el = (tag, cls, txt) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (txt !== undefined) n.textContent = txt;
  return n;
};

let state = { hasKey: false, counts: { all: 0, new: 0, reviewing: 0, fixed: 0 }, items: [], statusMsg: '' };
let activeFilter = 'all';
let query = '';
let pinned = false;
const expanded = new Set();

const LABELS = { all: 'All', new: 'New', reviewing: 'In Progress', fixed: 'Fixed' };
const STATUS_NAME = { new: 'New', reviewing: 'In Progress', fixed: 'Fixed' };

function fmtWhen(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(+d)) return '';
  return d.toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

function drawFilters() {
  const bar = $('flts');
  bar.replaceChildren();
  const c = state.counts || { all: 0, new: 0, reviewing: 0, fixed: 0 };
  for (const k of ['all', 'new', 'reviewing', 'fixed']) {
    const b = el('button', 'flt' + (activeFilter === k ? ' on' : ''), `${LABELS[k]} (${c[k] || 0})`);
    b.type = 'button';
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-selected', String(activeFilter === k));
    b.onclick = () => { activeFilter = k; drawFilters(); drawList(); };
    bar.appendChild(b);
  }
}

function drawCard(item) {
  const card = el('article', 'card' + (item.status === 'fixed' ? ' fixed' : ''));
  const top = el('div', 'ctop');
  const left = el('div');

  const meta = el('div', 'cmeta');
  meta.appendChild(el('span', 'st ' + item.status, STATUS_NAME[item.status] || 'New'));
  if (item.count > 1) meta.appendChild(el('span', 'cnt', `${item.count} testers`));
  if (item.version) meta.appendChild(el('span', '', `v${item.version}`));
  const w = fmtWhen(item.latestAt);
  if (w) meta.appendChild(el('span', '', w));
  if (item.id) meta.appendChild(el('span', '', `#${item.id.slice(0, 8)}`));
  if (item.status === 'fixed' && Number.isFinite(item.daysLeft)) {
    meta.appendChild(el('span', '', item.daysLeft <= 0 ? 'Auto-deletes today' : `Auto-deletes in ${item.daysLeft}d`));
  }
  left.appendChild(meta);
  left.appendChild(el('h2', 'ctitle', item.title));

  const acts = el('div', 'cacts');
  const copyBtn = el('button', 'btn pri', 'Copy for AI');
  copyBtn.type = 'button';
  copyBtn.onclick = () => alfred.send('bugs', { op: 'copy', fp: item.fp });
  acts.appendChild(copyBtn);

  if (item.status !== 'reviewing' && item.status !== 'fixed') {
    const revBtn = el('button', 'btn', 'In Progress');
    revBtn.type = 'button';
    revBtn.onclick = () => alfred.send('bugs', { op: 'status', fp: item.fp, status: 'reviewing' });
    acts.appendChild(revBtn);
  }
  if (item.status !== 'fixed') {
    const fixBtn = el('button', 'btn ok', 'Mark Fixed');
    fixBtn.type = 'button';
    fixBtn.onclick = () => alfred.send('bugs', { op: 'status', fp: item.fp, status: 'fixed' });
    acts.appendChild(fixBtn);
  } else {
    const reBtn = el('button', 'btn', 'Reopen');
    reBtn.type = 'button';
    reBtn.onclick = () => alfred.send('bugs', { op: 'status', fp: item.fp, status: 'new' });
    acts.appendChild(reBtn);

    const delBtn = el('button', 'btn del', 'Delete');
    delBtn.type = 'button';
    delBtn.onclick = () => {
      if (!delBtn.classList.contains('sure')) {
        delBtn.classList.add('sure');
        delBtn.textContent = 'Confirm Delete?';
        setTimeout(() => { if (delBtn.isConnected) { delBtn.classList.remove('sure'); delBtn.textContent = 'Delete'; } }, 4000);
        return;
      }
      alfred.send('bugs', { op: 'delete', fp: item.fp, ids: item.ids });
    };
    acts.appendChild(delBtn);
  }

  top.append(left, acts);
  card.appendChild(top);

  const isOpen = expanded.has(item.fp) || item.text.length <= 260;
  const body = el('pre', 'cbody', isOpen ? item.text : item.text.slice(0, 240).trimEnd() + '...');
  card.appendChild(body);

  if (item.text.length > 260) {
    const tog = el('button', 'ctog', expanded.has(item.fp) ? 'Show less' : 'Show full report');
    tog.type = 'button';
    tog.onclick = () => {
      if (expanded.has(item.fp)) expanded.delete(item.fp);
      else expanded.add(item.fp);
      drawList();
    };
    card.appendChild(tog);
  }
  return card;
}

function drawList() {
  const list = $('list');
  list.replaceChildren();

  if (!state.hasKey) {
    const box = el('div', 'empty');
    box.appendChild(el('h2', '', 'Set up your Creator Key on PC A'));
    box.appendChild(el('p', '', 'Bug reports stay encrypted so only your private key on this PC can read them. Create your local keypair now (stored outside the project folder).'));
    const row = el('div', 'row');
    const mk = el('button', 'btn pri', 'Set up Creator Key');
    mk.type = 'button';
    mk.onclick = () => alfred.send('bugs', { op: 'setupKey' });
    row.appendChild(mk);
    box.appendChild(row);
    list.appendChild(box);
    return;
  }

  const q = query.trim().toLowerCase();
  const rows = (state.items || []).filter(item => {
    if (activeFilter !== 'all' && item.status !== activeFilter) return false;
    if (q && !(item.title + ' ' + item.text + ' ' + item.version).toLowerCase().includes(q)) return false;
    return true;
  });

  if (!rows.length) {
    const box = el('div', 'empty');
    if ((state.items || []).length === 0) {
      box.appendChild(el('h2', '', 'Your encrypted Bug Inbox is ready'));
      box.appendChild(el('p', '', 'Click "Send Test Report" to seal and decrypt a real test bug locally, or "Sync" once your private GitHub reports repo is connected.'));
      const row = el('div', 'row');
      const tb = el('button', 'btn pri', 'Send Test Report');
      tb.type = 'button';
      tb.onclick = () => alfred.send('bugs', { op: 'testReport' });
      const sb = el('button', 'btn', 'Sync GitHub');
      sb.type = 'button';
      sb.onclick = () => alfred.send('bugs', { op: 'sync' });
      row.append(tb, sb);
      box.appendChild(row);
    } else {
      box.appendChild(el('h2', '', 'No matching reports'));
      box.appendChild(el('p', '', 'Try clearing the search box or switching the status filter above.'));
    }
    list.appendChild(box);
    return;
  }

  for (const item of rows) list.appendChild(drawCard(item));
}

function draw() {
  const n = state.valid || 0;
  const u = (state.items || []).length;
  $('cnt').textContent = u ? `${n} report${n === 1 ? '' : 's'} · ${u} unique` : '0 reports';
  const kb = $('kb');
  if (!state.hasKey) {
    kb.className = 'pill warn';
    kb.textContent = 'Key Setup Needed';
  } else if (state.ownerVerified && state.ownerLogin) {
    kb.className = 'pill ok';
    kb.textContent = `Owner Verified (${state.ownerLogin})`;
  } else {
    kb.className = 'pill ok';
    kb.textContent = 'PC A Key Verified';
  }
  $('test').disabled = !state.hasKey;
  $('ftm').textContent = state.statusMsg || 'Creator-only encrypted bug inbox';
  drawFilters();
  drawList();
}

$('q').oninput = e => { query = e.target.value; drawList(); };
$('sync').onclick = () => alfred.send('bugs', { op: 'sync' });
$('test').onclick = () => alfred.send('bugs', { op: 'testReport' });
$('pin').onclick = () => {
  pinned = !pinned;
  $('pin').classList.toggle('on', pinned);
  $('pin').setAttribute('aria-pressed', String(pinned));
  alfred.send('bugs', { op: 'pin', on: pinned });
};
$('x').onclick = () => alfred.send('close');
addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    if ($('q').value) { $('q').value = ''; query = ''; drawList(); }
    else alfred.send('close');
  }
});

alfred.on('bugs', v => {
  if (!v || typeof v !== 'object') return;
  if (typeof v.pinned === 'boolean') {
    pinned = v.pinned;
    $('pin').classList.toggle('on', pinned);
    $('pin').setAttribute('aria-pressed', String(pinned));
  }
  state = { ...state, ...v };
  draw();
});

alfred.send('ready');
