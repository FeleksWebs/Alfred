'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { cleanSinks, pickSink, matchSink, sinkAsk } = require('../core/sink');
const { Talk } = require('../core/talk');

const LIST = [
  { deviceId: 'default', kind: 'audiooutput', label: 'Default - Speakers (Realtek(R) Audio)' },
  { deviceId: 'communications', kind: 'audiooutput', label: 'Communications - Headset Earphone (Bluetooth)' },
  { deviceId: 'mic-1', kind: 'audioinput', label: 'Microphone (USB)' },
  { deviceId: 'spk-1', kind: 'audiooutput', label: 'Speakers (Realtek(R) Audio)' },
  { deviceId: 'hp-1', kind: 'audiooutput', label: 'Headphones (USB Audio)' },
  { deviceId: 'hp-1', kind: 'audiooutput', label: 'Headphones (USB Audio)' }
];

test('cleanSinks keeps only real audio outputs without duplicates', () => {
  assert.deepEqual(cleanSinks(LIST), [
    { id: 'spk-1', label: 'Speakers (Realtek(R) Audio)' },
    { id: 'hp-1', label: 'Headphones (USB Audio)' }
  ]);
  assert.deepEqual(cleanSinks(null), []);
});

test('pickSink matches by id first, then by label, and handles disconnect/reconnect', () => {
  const saved = { id: 'hp-1', label: 'Headphones (USB Audio)' };
  assert.equal(pickSink(null, LIST), null);
  assert.equal(pickSink({}, LIST), null);
  assert.deepEqual(pickSink(saved, LIST), { id: 'hp-1', label: 'Headphones (USB Audio)' });

  // id wins over label if both exist on different entries
  const renamed = [
    { id: 'hp-1', label: 'Headphones (2- USB Audio)' },
    { id: 'other', label: 'Headphones (USB Audio)' }
  ];
  assert.deepEqual(pickSink(saved, renamed), { id: 'hp-1', label: 'Headphones (2- USB Audio)' });

  // preserves saved label if live device has an empty label
  assert.deepEqual(pickSink(saved, [{ id: 'hp-1', label: '' }]), { id: 'hp-1', label: 'Headphones (USB Audio)' });

  // falls back to label (case/space insensitive) when id changed
  const newId = [
    { id: 'spk-1', label: 'Speakers (Realtek(R) Audio)' },
    { id: 'hp-99', label: '  headphones  (usb audio) ' }
  ];
  assert.deepEqual(pickSink(saved, newId), { id: 'hp-99', label: 'headphones  (usb audio)' });

  // device unplugged -> null (normal output); device returns -> matched again
  const gone = [{ id: 'spk-1', label: 'Speakers (Realtek(R) Audio)' }];
  assert.equal(pickSink(saved, gone), null);
  assert.deepEqual(pickSink(saved, [...gone, { id: 'hp-2', label: 'Headphones (USB Audio)' }]), { id: 'hp-2', label: 'Headphones (USB Audio)' });

  // default/communications are never returned
  assert.equal(pickSink({ id: 'default', label: '' }, LIST), null);
});

test('matchSink finds one or many outputs by spoken words or synonyms', () => {
  assert.equal(matchSink('headphones', LIST)?.one?.id, 'hp-1');
  assert.equal(matchSink('speakers', LIST)?.one?.id, 'spk-1');
  assert.equal(matchSink('speaker', LIST)?.one?.id, 'spk-1');
  assert.equal(matchSink('realtek speakers', LIST)?.one?.id, 'spk-1');
  assert.equal(matchSink('headset', LIST)?.one?.id, 'hp-1');
  assert.equal(matchSink('bose headset', LIST), null);

  const two = [
    { id: 's1', label: 'Speakers (Realtek(R) Audio)' },
    { id: 's2', label: 'Speakers (USB Audio)' }
  ];
  assert.equal(matchSink('speakers', two)?.many?.length, 2);
  assert.equal(matchSink('usb speakers', two)?.one?.id, 's2');
});

test('sinkAsk parses output commands and ignores unrelated sentences', () => {
  assert.deepEqual(sinkAsk('talk through my headphones'), { op: 'set', want: 'headphones' });
  assert.deepEqual(sinkAsk('Alfred, could you talk through my headphones, please?'), { op: 'set', want: 'headphones' });
  assert.deepEqual(sinkAsk('use the speakers'), { op: 'set', want: 'speakers' });
  assert.deepEqual(sinkAsk('use the monitor speakers'), { op: 'set', want: 'monitor speakers' });
  assert.deepEqual(sinkAsk('switch your voice to USB Audio'), { op: 'set', want: 'usb audio' });
  assert.deepEqual(sinkAsk('which sound output do you use?'), { op: 'which' });
  assert.deepEqual(sinkAsk('what speakers are you using?'), { op: 'which' });
  assert.deepEqual(sinkAsk('what sound outputs are there?'), { op: 'list' });
  assert.deepEqual(sinkAsk('use the normal output'), { op: 'default' });
  assert.deepEqual(sinkAsk('use the Windows default'), { op: 'default' });
  assert.deepEqual(sinkAsk('switch your voice back to normal'), { op: 'default' });
  assert.deepEqual(sinkAsk('reset your sound output'), { op: 'default' });

  for (const q of [
    'play music on the speakers',
    'play Spotify on my headphones',
    'turn up the speakers',
    'mute the speakers',
    'talk through the plan',
    'talk through my day',
    'use the other monitor',
    'use the normal font',
    'use the default browser',
    'which headphones should I buy?',
    'open sound settings',
    'what output did the script give?'
  ]) assert.equal(sinkAsk(q), null, q);
});

test('Talk routes spoken sound output requests to act: sink', () => {
  const t = new Talk({});
  assert.deepEqual(t.hear('talk through my headphones'), { say: '', act: 'sink', op: 'set', want: 'headphones' });
  assert.deepEqual(t.hear('use the normal output'), { say: '', act: 'sink', op: 'default' });
  assert.deepEqual(t.hear('which sound output do you use?'), { say: '', act: 'sink', op: 'which' });
  assert.equal(t.hear('play music on the speakers').unknown, true);
});
