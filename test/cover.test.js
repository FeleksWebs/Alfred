'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), { covers } = require('../core/cover'), M = [0, 0, 1920, 1080], w = (rect, style = 0x94000000, o = {}) => ({ rect, monitor: M, style, name: 'UnityWndClass', mine: false, ...o });
test('knows a full-screen game from an ordinary window', () => {
  assert.equal(covers(w(M)), true); assert.equal(covers(w([-1, -1, 1921, 1081])), true); assert.equal(covers({ ...w([-1366, 0, 0, 768]), monitor: [-1366, 0, 0, 768] }), true);
  assert.equal(covers(w([-1366, 0, 1920, 1080], 0x94000000, { name: '#32770' })), false);
  assert.equal(covers(w([-8, -8, 1928, 1048], 0x15CF0000)), false); assert.equal(covers(w([100, 100, 1400, 900], 0x14CF0000)), false); assert.equal(covers(w([-8, -8, 1928, 1088], 0x15CF0000)), false);
  assert.equal(covers(w(M, 0x96000000, { name: 'Progman' })), false); assert.equal(covers(w(M, 0x94000000, { mine: true })), false); assert.equal(covers(null), false);
});
