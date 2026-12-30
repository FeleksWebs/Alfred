'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), { clean } = require('../core/filler');
test('thinking sounds go, the sentence stays', () => { for (const [a, b] of [['Erm, what reminders do I have set?', 'What reminders do I have set?'], ['Oh, wait, can you, uh, open the lamp folder', 'Can you, open the lamp folder'], ['Can you find, um, my boat list', 'Can you find, my boat list']]) assert.equal(clean(a), b); });
test('real words stay', () => { for (const t of ['Open Uhmann', 'I am right', 'Sorry', 'Wait', 'um', 'Error in line four', 'Remind me to wait, then call', 'Actually no', 'He said "um, no" to me', 'Herm is my friend']) assert.equal(clean(t), t); });
