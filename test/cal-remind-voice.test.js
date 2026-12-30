'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { EventEmitter } = require('events');
const { Talk } = require('../core/talk');
const { Reminders } = require('../core/reminders');
const MIS = require('../core/misheard');
const H = require('../core/human');
const { Mouth } = require('../core/mouth');

function makeStore() {
  const mem = {};
  return { load: (k, d) => (k in mem ? mem[k] : d), save: (k, v) => { mem[k] = v; } };
}

test('deleting a reminder via calendar phrasing ("can you delete Duolingo tomorrow?") asks confirmation, deletes, and undoes cleanly', () => {
  const now = new Date(2026, 11, 30, 18, 30, 0); // Wed 30 Dec 2026 18:30
  const tomorrow9 = new Date(2026, 11, 31, 9, 0, 0); // Thu 31 Dec 2026 09:00
  const reminders = new Reminders(makeStore());
  reminders.add('Duolingo practice', +tomorrow9);

  const emptyCal = { there: true, between: () => [] };
  const talk = new Talk({ reminders, calendar: emptyCal, sir: () => 'sir', now: () => now });
  talk.editEvent = () => ({ say: 'ok' });

  // Direct phrasing that previously failed
  const r1 = talk.hear('can you delete Duolingo tomorrow?');
  assert.match(r1.say, /Duolingo practice/i);
  assert.match(r1.say, /delete that reminder/i);
  assert.deepEqual(r1.choices, ['Yes', 'No']);

  // Confirm Yes -> removes reminder
  const r2 = talk.hear('Yes');
  assert.match(r2.say, /Removed/i);
  assert.equal(reminders.list().length, 0);

  // Undo -> restores reminder
  const r3 = talk.hear('undo');
  assert.match(r3.say, /Undone/i);
  assert.equal(reminders.list().length, 1);

  // Misheard "download tomorrow Duolingo" -> rewritten cleanly to delete
  const r4 = talk.hear('Could you download tomorrow Duolingo?');
  assert.match(r4.say, /Duolingo practice/i);
  assert.match(r4.say, /delete that reminder/i);
});

test('misheard.days only rewrites download -> delete before bare day words and never touches real file/download commands', () => {
  assert.equal(MIS.days('Could you download tomorrow Duolingo?'), 'Could you delete tomorrow Duolingo?');
  assert.equal(MIS.days('download Friday gym'), 'delete Friday gym');
  assert.equal(MIS.days('open downloads'), 'open downloads');
  assert.equal(MIS.days('find my download from tomorrow'), 'find my download from tomorrow');
  assert.equal(MIS.days('download tomorrow pdf file'), 'download tomorrow pdf file');
});

test('Human.fits respects maxFit ceiling (big -> small -> none)', () => {
  assert.equal(H.fits(8000, true, true, 'big'), 'big');
  assert.equal(H.fits(8000, true, true, 'small'), 'small');
  assert.equal(H.fits(8000, true, true, 'none'), 'none');
  assert.equal(H.fits(8000, false, true, 'small'), 'none');
});

test('Human automatically steps down big -> small -> backup voice when voice synthesis is slow', async () => {
  const R = H.RATE;
  const tone = s => Buffer.from(Int16Array.from({ length: Math.round(R * s) }, (_, i) => Math.sin(i / 9) * 6000).buffer);
  const still = s => Buffer.alloc(Math.round(R * s) * 2);
  const wait = n => new Promise(r => setTimeout(r, n));

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'alf-sd-'));
  for (const x of ['program', 'models']) fs.mkdirSync(path.join(dir, x));
  fs.writeFileSync(path.join(dir, 'butler.wav'), 'x');
  fs.writeFileSync(path.join(dir, 'butler.txt'), 'Good evening.');

  let delayMs = 90;
  const server = http.createServer((req, res) => {
    if (req.url === '/health') return res.end('ok');
    let b = '';
    req.on('data', d => { b += d; });
    req.on('end', () => {
      const input = JSON.parse(b).input;
      const d = input === 'Yes.' ? 10 : delayMs;
      setTimeout(() => {
        if (!res.destroyed) {
          res.write(Buffer.concat([tone(1.2), still(0.2)]));
          res.end();
        }
      }, d);
    });
  });
  await new Promise(ok => server.listen(0, '127.0.0.1', ok));

  const steps = [], launched = [], olds = [], logs = [];
  const child = () => Object.assign(new EventEmitter(), { pid: 0, kill() {} });
  const backup = () => {
    const o = Object.assign(new EventEmitter(), {
      postMessage(m) {
        olds.push(m.text);
        setTimeout(() => o.emit('message', { id: m.id, samples: new Float32Array(R), env: [], rate: R, took: 1 }), 2);
      },
      kill() {}
    });
    setTimeout(() => o.emit('message', { ready: true, took: 1 }), 2);
    return o;
  };

  let h = null;
  const mouth = new Mouth({
    make: () => (h = new H.Human({
      dir,
      backup,
      run: fit => { launched.push(fit); return child(); },
      port: server.address().port,
      log: t => logs.push(t),
      slowMs: 50,
      stallMs: 400,
      slowHits: 2,
      onStepDown: next => steps.push(next)
    })),
    play: p => setTimeout(() => mouth.played(p.id), 5),
    stay: () => 5000
  });

  try {
    // 2 slow replies on 'big' -> steps down to 'small'
    mouth.say('First slow sentence.');
    await wait(320);
    mouth.say('Second slow sentence.');
    await wait(450);
    assert.deepEqual(steps, ['small']);
    assert.ok(launched.includes('big') && launched.includes('small'));

    // 2 more slow replies on 'small' -> steps down to 'none' (fast backup voice)
    mouth.say('Third slow sentence.');
    await wait(320);
    mouth.say('Fourth slow sentence.');
    await wait(350);
    assert.deepEqual(steps, ['small', 'none']);

    // Next reply uses fast backup voice immediately
    mouth.say('Fast normal voice now.');
    await wait(200);
    assert.ok(olds.includes('Fast normal voice now.'));
    assert.ok(logs.some(l => /was slow/.test(l)));
  } finally {
    mouth.end();
    server.closeAllConnections();
    server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
