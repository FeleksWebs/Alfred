'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), { rows, check } = require('../core/settings');

const byId = groups => Object.fromEntries(groups.flatMap(g => g.items).map(i => [i.id, i]));

test('group order and conditional sections', () => {
  const normal = rows({});
  assert.deepEqual(normal.map(g => g.group), ['Looks', 'Voice', 'AI', 'What he may notice', 'What he does by himself', 'This PC']);
  assert.ok(byId(normal).smarter);

  const builder = rows({ buildersPC: true, smart: true });
  assert.deepEqual(builder.map(g => g.group), ['Looks', 'Voice', 'AI', 'What he may notice', 'What he does by himself', 'This PC', 'For the builders']);
  assert.equal(byId(builder).smarter, undefined);
  assert.deepEqual(builder.at(-1).items.map(i => i.id), ['orders', 'learning', 'bigTest', 'stressTest']);
});

test('rows match defaults and explicit state', () => {
  const d = byId(rows({}));
  assert.equal(d.size.value, 'normal');
  assert.deepEqual(d.size.options, [['small', 'Small'], ['normal', 'Normal'], ['large', 'Large']]);
  assert.equal(d.day.value, true);
  assert.equal(d.button.value, true);
  assert.equal(d.spot.kind, 'button');
  assert.equal(d.aloud.value, 'asked');
  assert.deepEqual(d.aloud.options, [['asked', 'When I talk to him'], ['always', 'Every answer'], ['never', 'Never, only text']]);
  assert.equal(d.talk.value, true);
  assert.equal(d.online.value, true);
  assert.equal(d.login.value, false);
  assert.deepEqual(d.model.options, [['on', 'On'], ['off', 'Off']]);
  assert.equal(d.model.value, 'on');

  const s = byId(rows({
    size: 'large', day: false, button: false, login: true,
    model: 'gemma3:4b', models: ['qwen3.5:9b', 'gemma3:4b', 'gemma3:4b', '', 'off'],
    online: false, aloud: 'never', talk: false, orders: false, buildersPC: true, smart: true
  }));
  assert.equal(s.size.value, 'large');
  assert.equal(s.day.value, false);
  assert.equal(s.button.value, false);
  assert.equal(s.login.value, true);
  assert.equal(s.online.value, false);
  assert.equal(s.aloud.value, 'never');
  assert.equal(s.talk.value, false);
  assert.equal(s.orders.value, false);
  assert.deepEqual(s.model.options, [['qwen3.5:9b', 'qwen3.5:9b'], ['gemma3:4b', 'gemma3:4b'], ['off', 'Off']]);
  assert.equal(s.model.value, 'gemma3:4b');

  const off = byId(rows({ model: 'off', models: [] }));
  assert.equal(off.model.value, 'off');
  assert.deepEqual(off.model.options, [['on', 'On'], ['off', 'Off']]);

  for (const g of rows({ buildersPC: true })) {
    for (const item of g.items) {
      assert.ok(typeof item.name === 'string' && item.name.length > 0, item.id);
      assert.ok(typeof item.help === 'string' && item.help.endsWith('.'), item.id);
    }
  }
});

test('check accepts only valid ids and values for the current state', () => {
  const base = { models: ['qwen3.5:9b', 'gemma3:4b'], smart: false, buildersPC: false };
  assert.equal(check('size', 'small', base), true);
  assert.equal(check('size', 'huge', base), false);
  assert.equal(check('day', true, base), true);
  assert.equal(check('day', false, base), true);
  assert.equal(check('day', 'true', base), false);
  assert.equal(check('day', 1, base), false);
  assert.equal(check('spot', null, base), true);
  assert.equal(check('spot', true, base), true);
  assert.equal(check('spot', false, base), false);
  assert.equal(check('spot', 'reset', base), false);
  assert.equal(check('aloud', 'always', base), true);
  assert.equal(check('aloud', 'quiet', base), false);
  assert.equal(check('model', 'qwen3.5:9b', base), true);
  assert.equal(check('model', 'off', base), true);
  assert.equal(check('model', 'on', base), false);
  assert.equal(check('model', 'other:7b', base), false);
  assert.equal(check('model', 'on', { models: [] }), true);
  assert.equal(check('model', 'off', { models: [] }), true);
  assert.equal(check('model', 'qwen3.5:9b', { models: [] }), false);
  assert.equal(check('smarter', null, base), true);
  assert.equal(check('smarter', null, { ...base, smart: true }), false);
  assert.equal(check('orders', false, base), false);
  assert.equal(check('bigTest', null, base), false);
  assert.equal(check('stressTest', null, base), false);
  assert.equal(check('orders', false, { ...base, buildersPC: true }), true);
  assert.equal(check('bigTest', null, { ...base, buildersPC: true }), true);
  assert.equal(check('stressTest', null, { ...base, buildersPC: true }), true);
  for (const bad of [null, undefined, 123, '', 'sir', '__proto__', 'constructor', 'toString']) {
    assert.equal(check(bad, true, { ...base, buildersPC: true }), false, String(bad));
  }
});
