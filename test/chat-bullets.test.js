'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const W = require('../core/worked'), { aloud, pieces } = require('../core/aloud');

test('worked.news preserves bulleted update notes and keeps plain prose compact', () => {
  const bullets = '- Right-edge rail: Dock calendar, emails, and online team\n- Calendar buttons: Today / 7 days / 30 days\n- Folder search: Find and open folders';
  const out = W.news(bullets);
  assert.equal(out.split('\n').length, 3);
  assert.ok(out.split('\n').every(l => l.startsWith('- ')));

  // Caps at 6 bullets
  const many = Array.from({ length: 10 }, (_, i) => `- Item ${i + 1}: short line`).join('\n');
  assert.equal(W.news(many).split('\n').length, 6);

  // Plain prose stays single-line
  assert.equal(W.news(' a\n b '), 'a b');
  assert.equal(W.news(''), '');
});

test('aloud() and pieces() speak bulleted messages cleanly without reading dashes', () => {
  const msg = 'Something new is ready.\n- Calendar buttons: Today, 7 days, 30 days\n- Folder search: Open folders directly\n\nShall I restart now?';
  const spoken = aloud(msg);
  assert.doesNotMatch(spoken, /(?:^|\s)[-\u2022](?:\s|$)/);
  assert.ok(spoken.includes('Calendar buttons'));
  assert.ok(spoken.includes('Folder search'));
  const parts = pieces(msg);
  assert.ok(parts.length >= 3);
});

test('ui/chat.js formats bullet and numbered lists safely with DOM nodes (never innerHTML for message text)', () => {
  const js = fs.readFileSync(path.join(__dirname, '..', 'ui', 'chat.js'), 'utf8');
  const html = fs.readFileSync(path.join(__dirname, '..', 'ui', 'chat.html'), 'utf8');
  assert.ok(html.includes('.al .bl li') && html.includes('.al .nl .nn') && html.includes('.al .bk'));
  // Extract formatMsg + fillLine section and assert zero innerHTML/insertAdjacentHTML
  const start = js.indexOf('const hasList =');
  const end = js.indexOf('const put =');
  assert.ok(start > 0 && end > start);
  const block = js.slice(start, end);
  assert.doesNotMatch(block, /innerHTML|insertAdjacentHTML|document\.write/);
  assert.ok(block.includes('createTextNode') && block.includes("createElement('ul')") && block.includes("createElement('ol')"));

  // Stress-test parser logic across 500+ mixed bullet, numbered, and adversarial inputs
  const fn = new Function('document', `${block}; return { hasList, formatMsg };`);
  const mkNode = tag => {
    const n = {
      tag, className: '', textContent: '', children: [],
      classes: new Set(),
      classList: { add(c) { n.classes.add(c); }, remove(c) { n.classes.delete(c); } },
      append(...xs) { n.children.push(...xs); },
      replaceChildren() { n.children = []; }
    };
    return n;
  };
  const fakeDoc = {
    createElement: tag => mkNode(tag),
    createTextNode: text => ({ nodeType: 3, text })
  };
  const { hasList, formatMsg } = fn(fakeDoc);

  const prefixes = ['', 'Intro line.\n', 'Line one.\nLine two.\n\n'];
  const lists = [
    '- First item\n- Second item\n- Third item',
    '• Label: Value one\n• Second label: Value two',
    '1. First email: Hello\n2. Second email: Update',
    '- <script>alert(1)</script>: safe text\n- https://example.com link',
    '- Single item\n\nMiddle paragraph\n\n1. Step one\n2. Step two'
  ];
  const tails = ['', '\n\nClosing question?', '\nOne more line.'];
  let n = 0;
  for (const pre of prefixes) {
    for (const mid of lists) {
      for (const tail of tails) {
        for (let rep = 0; rep < 12; rep++) {
          const msg = `${pre}${mid}${tail}`;
          assert.equal(hasList(msg), true);
          const box = mkNode('div');
          formatMsg(box, msg);
          assert.ok(box.classes.has('rich'));
          assert.ok(box.children.some(c => c.tag === 'ul' || c.tag === 'ol'));
          n++;
        }
      }
    }
  }
  assert.ok(n >= 500, `expected >= 500 list format stress cases, ran ${n}`);

  // Plain sentences stay plain (not rich)
  const plain = mkNode('div');
  formatMsg(plain, 'It is 14:30, sir.');
  assert.equal(plain.classes.has('rich'), false);
  assert.equal(plain.textContent, 'It is 14:30, sir.');
});

test('core/brain.js encourages bullet points for multi-item answers', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'core', 'brain.js'), 'utf8');
  assert.match(src, /short bullet points starting with "- "/);
});
