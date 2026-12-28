'use strict';
const list = document.getElementById('list');

function draw(groups) {
  const top = list.scrollTop;
  const active = document.activeElement;
  const focusKey = active && list.contains(active) ? active.dataset.k : null;
  const focusId = active && list.contains(active) ? active.dataset.id : null;
  const byKey = new Map();
  const byId = new Map();
  const nodes = [];
  let seq = 0;

  for (const g of groups || []) {
    const sec = document.createElement('section');
    const h2 = document.createElement('h2');
    const hid = 'g-' + (++seq);
    h2.id = hid;
    h2.textContent = g.group;
    sec.setAttribute('aria-labelledby', hid);
    sec.append(h2);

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
      sec.append(row);
    }
    nodes.push(sec);
  }

  list.replaceChildren(...nodes);
  list.scrollTop = top;
  const target = (focusKey && byKey.get(focusKey)) || (focusId && byId.get(focusId));
  if (target) target.focus({ preventScroll: true });
  list.scrollTop = top;
}

alfred.on('settings', draw);
addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    e.preventDefault();
    alfred.send('close');
  }
});
Promise.all([400, 500].map(w => document.fonts.load(w + ' 16px Figtree'))).catch(() => {}).then(() => alfred.send('ready'));
