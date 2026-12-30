'use strict';
const list = document.getElementById('list');
const tabs = document.getElementById('tabs');
const qInput = document.getElementById('q');
const sb = document.getElementById('sb');
const qc = document.getElementById('qc');

const SHORT_TAB = {
  'What he may notice': 'Notice',
  'What he does by himself': 'On his own',
  'For the builders': 'Developer'
};

let allGroups = [], activeGroup = '', query = '';

function tabLabel(name) { return SHORT_TAB[name] || name; }

function drawTabs() {
  tabs.replaceChildren();
  const q = query.trim().toLowerCase();
  for (const g of allGroups) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'tab';
    b.setAttribute('role', 'tab');
    const selected = !q && g.group === activeGroup;
    b.setAttribute('aria-selected', String(selected));
    const lbl = document.createElement('span');
    lbl.textContent = tabLabel(g.group);
    const cnt = document.createElement('span');
    cnt.className = 'cnt';
    cnt.textContent = String((g.items || []).length);
    b.append(lbl, cnt);
    b.onclick = () => {
      activeGroup = g.group;
      if (query) { query = ''; qInput.value = ''; sb.classList.remove('has'); }
      render();
      list.scrollTop = 0;
    };
    tabs.append(b);
  }
}

function render() {
  if (!allGroups.length) { tabs.replaceChildren(); list.replaceChildren(); return; }
  if (!allGroups.some(g => g.group === activeGroup)) activeGroup = allGroups[0].group;
  drawTabs();

  const top = list.scrollTop;
  const active = document.activeElement;
  const focusKey = active && list.contains(active) ? active.dataset.k : null;
  const focusId = active && list.contains(active) ? active.dataset.id : null;
  const byKey = new Map();
  const byId = new Map();
  const nodes = [];
  let seq = 0;

  const q = query.trim().toLowerCase();
  const shown = q
    ? allGroups
        .map(g => ({
          group: g.group,
          items: (g.items || []).filter(i =>
            `${g.group} ${tabLabel(g.group)} ${i.name} ${i.help}`.toLowerCase().includes(q)
          )
        }))
        .filter(g => g.items.length > 0)
    : allGroups.filter(g => g.group === activeGroup);

  if (!shown.length) {
    const p = document.createElement('p');
    p.className = 'empty';
    p.textContent = `No settings match \u201c${query.trim()}\u201d.`;
    list.replaceChildren(p);
    return;
  }

  for (const g of shown) {
    const sec = document.createElement('section');
    const h2 = document.createElement('h2');
    const hid = 'g-' + (++seq);
    h2.id = hid;
    h2.textContent = g.group;
    sec.setAttribute('aria-labelledby', hid);
    const card = document.createElement('div');
    card.className = 'card';

    for (const item of g.items || []) {
      const row = document.createElement('div');
      row.className = 'row';
      const meta = document.createElement('div');
      meta.className = 'meta';
      const nid = 'n-' + (++seq);
      const did = 'h-' + seq;
      const name = document.createElement('span');
      name.className = 'name';
      name.id = nid;
      name.textContent = item.name;
      const help = document.createElement('span');
      help.className = 'help';
      help.id = did;
      help.textContent = item.help;
      meta.append(name, help);

      const ctrl = document.createElement('div');
      ctrl.className = 'ctrl';

      if (item.kind === 'switch') {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'sw';
        btn.setAttribute('role', 'switch');
        btn.setAttribute('aria-checked', String(!!item.value));
        btn.setAttribute('aria-labelledby', nid);
        btn.setAttribute('aria-describedby', did);
        btn.dataset.k = 'sw:' + item.id;
        btn.dataset.id = item.id;
        btn.onclick = () => alfred.send('set', { id: item.id, value: !item.value });
        byKey.set(btn.dataset.k, btn);
        byId.set(item.id, btn);
        ctrl.append(btn);
      } else if (item.kind === 'choice') {
        const rg = document.createElement('div');
        rg.className = 'rg';
        rg.setAttribute('role', 'radiogroup');
        rg.setAttribute('aria-labelledby', nid);
        rg.setAttribute('aria-describedby', did);
        const opts = Array.isArray(item.options) ? item.options : [];
        const checkedIdx = opts.findIndex(([v]) => v === item.value);
        const focusIdx = checkedIdx >= 0 ? checkedIdx : 0;
        const btns = [];

        for (let i = 0; i < opts.length; i++) {
          const [val, label] = opts[i];
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.setAttribute('role', 'radio');
          btn.setAttribute('aria-checked', String(val === item.value));
          btn.tabIndex = i === focusIdx ? 0 : -1;
          btn.textContent = label;
          btn.dataset.k = 'rd:' + item.id + ':' + val;
          btn.dataset.id = item.id;
          btn.onclick = () => {
            if (val !== item.value) alfred.send('set', { id: item.id, value: val });
          };
          btn.onkeydown = e => {
            let next = -1;
            if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (i + 1) % btns.length;
            else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (i - 1 + btns.length) % btns.length;
            else if (e.key === 'Home') next = 0;
            else if (e.key === 'End') next = btns.length - 1;
            if (next < 0) return;
            e.preventDefault();
            for (let j = 0; j < btns.length; j++) btns[j].tabIndex = j === next ? 0 : -1;
            btns[next].focus({ preventScroll: true });
            const nextVal = opts[next][0];
            if (nextVal !== item.value) alfred.send('set', { id: item.id, value: nextVal });
          };
          btns.push(btn);
          byKey.set(btn.dataset.k, btn);
          if (i === focusIdx) byId.set(item.id, btn);
          rg.append(btn);
        }
        ctrl.append(rg);
      } else if (item.kind === 'button') {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'act';
        btn.textContent = item.label || item.name;
        btn.setAttribute('aria-label', item.name);
        btn.setAttribute('aria-describedby', did);
        btn.dataset.k = 'bt:' + item.id;
        btn.dataset.id = item.id;
        btn.onclick = () => alfred.send('set', { id: item.id, value: null });
        byKey.set(btn.dataset.k, btn);
        byId.set(item.id, btn);
        ctrl.append(btn);
      }

      row.append(meta, ctrl);
      card.append(row);
    }
    sec.append(h2, card);
    nodes.push(sec);
  }

  list.replaceChildren(...nodes);
  list.scrollTop = top;
  const target = (focusKey && byKey.get(focusKey)) || (focusId && byId.get(focusId));
  if (target) target.focus({ preventScroll: true });
  list.scrollTop = top;
}

qInput.oninput = () => {
  query = qInput.value;
  sb.classList.toggle('has', !!query.trim());
  render();
  list.scrollTop = 0;
};
qc.onclick = () => {
  query = ''; qInput.value = ''; sb.classList.remove('has');
  render(); qInput.focus();
};
const closeBtn = document.getElementById('x');
if (closeBtn) closeBtn.onclick = () => alfred.send('close');

alfred.on('settings', groups => {
  allGroups = Array.isArray(groups) ? groups : [];
  render();
});

addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    e.preventDefault();
    if (query) { query = ''; qInput.value = ''; sb.classList.remove('has'); render(); }
    else alfred.send('close');
  }
});
Promise.all([400, 500].map(w => document.fonts.load(w + ' 16px Figtree'))).catch(() => {}).then(() => alfred.send('ready'));
