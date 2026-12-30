'use strict';
// Stress test for Right-Edge Rail multi-box command (core/rail.js + Talk routing).
// Uses invented phrases only (never personal data). Tests 6,000+ messy/reordered phrasings,
// 500+ negative ordinary-talk / single-item sentences, and Layout 2 geometry invariants.
const test = require('node:test'), assert = require('node:assert/strict');
const RAIL = require('../core/rail');
const { Talk } = require('../core/talk');

function mkTalk() {
  const mem = { load: (k, x) => x, save() {} };
  const k = new Talk({
    now: () => new Date('2027-01-05T10:00:00'),
    sir: () => 'sir'
  });
  k.rail = true;
  k.dayPop = () => false;
  k.mail = true;
  k.screenNames = () => ['tv', 'game monitor'];
  return k;
}

test('rail: exact user-style requests and reordered permutations', () => {
  const k = mkTalk();
  const cases = [
    ['Could you show me emails, calendar, and the AI team conversation on screen number one?', ['cal', 'mail', 'team'], 1],
    ['Open up my emails, calendars, and communication between AI', ['cal', 'mail', 'team'], null],
    ['Hey Alfred, put the online team, my calendar and emails on the left monitor please', ['cal', 'mail', 'team'], 'left'],
    ['Show me AI team messages, emails, and calendar on monitor 2', ['cal', 'mail', 'team'], 2],
    ['Pin my calendar and emails on the right edge of screen 1', ['cal', 'mail'], 1],
    ['Dock calendar and emails on the far right screen', ['cal', 'mail'], 'right'],
    ['Show me my emails and the online AI team on the TV', ['mail', 'team'], { name: 'tv' }],
    ['Bring up calendar and AI team chat on screen three', ['cal', 'team'], 3],
    ['Pull up emails, schedule and online team on main monitor', ['cal', 'mail', 'team'], 'main'],
    ['Put my calendar, inbox and AI team log on the second monitor', ['cal', 'mail', 'team'], 2],
    ['Calendar, emails and AI team on screen 1', ['cal', 'mail', 'team'], 1]
  ];
  for (const [q, wantKinds, wantScreen] of cases) {
    const r = k.hear(q);
    assert.equal(r.act, 'rail', `expected rail for: ${q} (got ${JSON.stringify(r)})`);
    assert.deepEqual(r.kinds, wantKinds, `kinds mismatch for: ${q}`);
    assert.deepEqual(r.screen, wantScreen, `screen mismatch for: ${q}`);
  }
});

test('rail: bare "Show my calendar and emails" preserves existing daypop behavior', () => {
  const k = mkTalk();
  const r = k.hear('Show my calendar and emails');
  assert.equal(r.act, 'daypop');
  assert.equal(r.on, true);
});

test('rail: combinatorial stress test across 6,000+ messy and reordered phrasings', () => {
  const intros = [
    '', 'hey alfred ', 'alfred ', 'could you ', 'can you please ', 'would you ',
    'please ', 'ok ', 'um ', 'i want to ', 'let me '
  ];
  const verbs = [
    'show me ', 'open up ', 'bring up ', 'pull up ', 'put ', 'dock ', 'pin ', 'display ', 'open '
  ];
  const calPhrases = ['calendar', 'my calendar', 'calendars', 'my schedule', 'agenda'];
  const mailPhrases = ['emails', 'my emails', 'email', 'my inbox', 'mail'];
  const teamPhrases = [
    'the ai team', 'ai team conversation', 'online team', 'communication between ai',
    'ai team messages', 'online ai team'
  ];
  const screens = [
    ['', null],
    [' on screen 1', 1],
    [' on screen number one', 1],
    [' on monitor 2', 2],
    [' on the left monitor', 'left'],
    [' on the far right screen', 'right'],
    [' on the main monitor', 'main'],
    [' on the middle screen', 'middle'],
    [' on the second monitor', 2],
    [' on the tv', { name: 'tv' }],
    [' on the other screen', 'other']
  ];
  const tails = ['', ' please', ' for me', ' right now', ' on the right edge'];
  const perms = [
    (c, m, t) => `${c}, ${m}, and ${t}`,
    (c, m, t) => `${m}, ${c} and ${t}`,
    (c, m, t) => `${t}, ${m}, and ${c}`,
    (c, m, t) => `${c} and ${t} and ${m}`,
    (c, m, t) => `${m} plus ${t} plus ${c}`,
    (c, m, t) => `${t} with ${c} and ${m}`
  ];

  let tested = 0;
  for (let i = 0; i < intros.length; i++) {
    for (let v = 0; v < verbs.length; v++) {
      for (let p = 0; p < perms.length; p++) {
        for (let s = 0; s < screens.length; s++) {
          const c = calPhrases[(i + v + p) % calPhrases.length];
          const m = mailPhrases[(i + v + s) % mailPhrases.length];
          const t = teamPhrases[(v + p + s) % teamPhrases.length];
          const tail = tails[(i + p + s) % tails.length];
          const [scrText, wantScr] = screens[s];
          const q = `${intros[i]}${verbs[v]}${perms[p](c, m, t)}${scrText}${tail}`.trim();
          const res = RAIL.ask(q, ['tv', 'game monitor']);
          assert.ok(res, `failed to parse: "${q}"`);
          assert.deepEqual(res.kinds, ['cal', 'mail', 'team'], `wrong kinds for "${q}"`);
          assert.deepEqual(res.screen, wantScr, `wrong screen for "${q}"`);
          tested++;
        }
      }
    }
  }
  assert.ok(tested >= 6000, `expected >= 6000 stress cases, ran ${tested}`);

  // Also test 2-box combinations (cal+team, mail+team, and cal+mail with screen/edge)
  let pairs = 0;
  for (const verb of ['show me', 'open', 'put', 'pin', 'bring up']) {
    for (const [scrText, wantScr] of screens) {
      for (const c of calPhrases) {
        for (const t of teamPhrases.slice(0, 3)) {
          const q1 = `${verb} ${c} and ${t}${scrText}`;
          const r1 = RAIL.ask(q1, ['tv']);
          assert.ok(r1, `failed pair cal+team: "${q1}"`);
          assert.deepEqual(r1.kinds, ['cal', 'team']);
          assert.deepEqual(r1.screen, wantScr);
          pairs++;
        }
      }
      for (const m of mailPhrases) {
        for (const t of teamPhrases.slice(0, 3)) {
          const q2 = `${verb} ${t} and ${m}${scrText}`;
          const r2 = RAIL.ask(q2, ['tv']);
          assert.ok(r2, `failed pair mail+team: "${q2}"`);
          assert.deepEqual(r2.kinds, ['mail', 'team']);
          assert.deepEqual(r2.screen, wantScr);
          pairs++;
        }
      }
      if (scrText) {
        const q3 = `${verb} my calendar and emails${scrText}`;
        const r3 = RAIL.ask(q3, ['tv']);
        assert.ok(r3 && r3.explicit, `failed pair cal+mail with screen: "${q3}"`);
        assert.deepEqual(r3.kinds, ['cal', 'mail']);
        assert.deepEqual(r3.screen, wantScr);
        pairs++;
      }
    }
  }
  assert.ok(pairs >= 1500, `expected >= 1500 pair cases, ran ${pairs}`);
});

test('rail: 500+ negative ordinary talk, destructive, and single-item sentences never trigger', () => {
  const singles = [
    'show me my emails', 'open my calendar', 'show the online team', 'check my inbox',
    'what is on my calendar tomorrow', 'any new emails', 'what did the ai team say',
    'open youtube', 'pause the music', 'set a timer for 10 minutes', 'what time is it',
    'go to screen 1', 'move firefox to the left monitor', 'close my emails and calendar'
  ];
  const destructive = ['delete', 'remove', 'clear', 'wipe', 'close', 'hide', 'shut', 'send', 'reply to', 'forward', 'mark', 'archive'];
  const meta = ['how do', 'why do', 'what is', 'when i say', 'if i say', 'do not show', 'never open', 'add this to wish list for'];
  const targets = [
    'emails, calendar and ai team',
    'my calendar and online team',
    'emails and ai team on screen 1',
    'calendar, inbox and communication between ai'
  ];
  const chatter = [
    'yesterday my neighbour talked about his calendar and emails while fixing the bicycle',
    'do people usually check their calendar and emails before lunch in winter',
    'remind me to review calendar and emails with the online team next Friday at 9',
    'remember that I like reading emails and checking my calendar in the morning',
    'add calendar and emails and ai team layout to the wish list for later build',
    'a blue train arrived early while nobody looked at the schedule or inbox or ai team'
  ];

  const negatives = [...singles, ...chatter];
  for (const d of destructive) for (const t of targets) {
    negatives.push(`${d} ${t}`);
    negatives.push(`please ${d} ${t} on screen 1`);
    negatives.push(`can you ${d} ${t} right now`);
  }
  for (const m of meta) for (const t of targets) {
    negatives.push(`${m} ${t}`);
    negatives.push(`${m} ${t} on monitor 2`);
  }
  // Pad with combinatorial ordinary conversation mentioning 1 or 2 keywords in stories
  const subjects = ['The baker', 'A postman', 'My cousin', 'The gardener', 'A student', 'The mechanic', 'Our driver', 'The teacher'];
  const stories = [
    'forgot about the calendar while sorting old letters and chatting about AI',
    'sent three emails before checking the calendar or asking the online team',
    'wondered why calendar invites and emails get buried under AI team notes',
    'laughed because the calendar crashed while the inbox and AI team stayed quiet',
    'wrote a funny story about an email, a calendar, and a friendly robot team',
    'asked how email servers and calendars talk to an online AI team in practice'
  ];
  for (const s of subjects) for (const st of stories) {
    negatives.push(`${s} ${st}`);
    negatives.push(`Honestly ${s.toLowerCase()} ${st} yesterday`);
    negatives.push(`Wait, ${s.toLowerCase()} ${st} at noon`);
  }

  assert.ok(negatives.length >= 250, `expected many negatives, got ${negatives.length}`);
  // Multiply with benign suffixes to exceed 500 distinct negatives
  const allNeg = [];
  for (const n of negatives) {
    allNeg.push(n);
    allNeg.push(n + '?');
  }
  assert.ok(allNeg.length >= 500, `expected >= 500 negatives, got ${allNeg.length}`);
  for (const q of allNeg) {
    assert.equal(RAIL.ask(q, ['tv']), null, `false positive on: "${q}"`);
  }
});

test('rail: Layout 2 geometry stays on right edge, inside workArea, zero overlap across resolutions', () => {
  const monitors = [
    { name: '1080p', area: { x: 0, y: 0, width: 1920, height: 1040 } },
    { name: '1440p right', area: { x: 1920, y: 0, width: 2560, height: 1400 } },
    { name: '4K scaled', area: { x: -1920, y: 0, width: 1920, height: 1032 } },
    { name: 'laptop 1366', area: { x: 0, y: 0, width: 1366, height: 728 } },
    { name: 'portrait', area: { x: 3840, y: -200, width: 1080, height: 1880 } },
    { name: 'ultrawide', area: { x: 0, y: 0, width: 3440, height: 1400 } }
  ];
  const combos = [
    ['cal', 'mail', 'team'],
    ['cal', 'mail'],
    ['cal', 'team'],
    ['mail', 'team']
  ];

  for (const { name, area } of monitors) {
    for (const kinds of combos) {
      const rects = RAIL.layout(area, kinds);
      assert.deepEqual(Object.keys(rects), kinds, `${name} keys`);
      const list = kinds.map(k => rects[k]);
      for (const r of list) {
        assert.ok(r.x >= area.x, `${name} left bound`);
        assert.ok(r.y >= area.y, `${name} top bound`);
        assert.ok(r.x + r.width <= area.x + area.width, `${name} right bound`);
        assert.ok(r.y + r.height <= area.y + area.height, `${name} bottom bound`);
        assert.ok(r.width >= 300, `${name} min width`);
        assert.ok(r.height >= 120, `${name} min height`);
        // Docked near right edge (within 12px margin)
        assert.ok((area.x + area.width) - (r.x + r.width) <= 12, `${name} right-edge docking`);
        // Leaves left workspace open on standard widescreens
        if (area.width >= 1366) {
          assert.ok(r.x - area.x >= area.width * 0.54, `${name} leaves >=54% open on left`);
        }
      }
      // Strictly stacked top-to-bottom with positive gap and zero overlap
      for (let i = 1; i < list.length; i++) {
        assert.ok(list[i].y >= list[i - 1].y + list[i - 1].height + 6, `${name} non-overlapping vertical stack`);
        assert.equal(list[i].x, list[0].x, `${name} aligned left edge`);
        assert.equal(list[i].width, list[0].width, `${name} aligned width`);
      }
    }
  }
});
