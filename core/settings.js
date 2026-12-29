'use strict';
// Settings window model and validation. Pure data, no side effects.
const LOOKS = require('./looks');
const SIZES = [['small', 'Small'], ['normal', 'Normal'], ['large', 'Large']];
const ALOUD = [['asked', 'When I talk to him'], ['always', 'Every answer'], ['never', 'Never, only text']];

function cleanModels(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const m of list) {
    if (typeof m === 'string' && m.trim() && m !== 'off' && m !== 'on' && !out.includes(m)) out.push(m);
  }
  return out;
}

function rows(state = {}) {
  const s = state || {};
  const size = SIZES.some(([v]) => v === s.size) ? s.size : 'normal';
  const aloud = ALOUD.some(([v]) => v === s.aloud) ? s.aloud : 'asked';
  const models = cleanModels(s.models);
  const modelOptions = models.length ? [...models.map(m => [m, m]), ['off', 'Off']] : [['on', 'On'], ['off', 'Off']];
  const modelValue = s.model === 'off' ? 'off' : models.length ? (models.includes(s.model) ? s.model : '') : 'on';

  const sinks = Array.isArray(s.sinks) ? s.sinks.filter(d => d && typeof d.id === 'string' && d.id) : [], gone = !!s.sink && !s.sinkNow;
  const groups = [
    {
      group: 'Looks',
      items: [
        { id: 'size', kind: 'choice', name: 'Ring size', help: 'How large Alfred appears on your desktop.', value: size, options: SIZES.map(o => [...o]) },
        ...['in', 'out'].map(k => ({ id: k === 'in' ? 'lookIn' : 'lookOut', kind: 'choice', name: LOOKS.KINDS[k].title, help: k === 'in' ? 'Click one to see it. By voice: next way to appear.' : 'Click one to see it. By voice: next way to disappear.', value: LOOKS.state(s.look)[k], options: [...LOOKS.KINDS[k].list.map(o => [...o]), ['mix', 'Different each time']] })),
        { id: 'lookPop', kind: 'choice', name: LOOKS.KINDS.pop.title, help: 'A small window in the middle of the main screen. Click one to see it.', value: s.look?.popOff ? 'off' : LOOKS.state(s.look).pop, options: [...LOOKS.KINDS.pop.list.map(o => [...o]), ['mix', 'Different each time'], ['off', 'Off']] },
        { id: 'day', kind: 'switch', name: 'My day beside the ring', help: 'Show today\u2019s events, reminders and to-dos next to Alfred.', value: s.day !== false },
        { id: 'button', kind: 'switch', name: 'Round button on the screen', help: 'Keep the small floating button visible to open the chat.', value: s.button !== false },
        { id: 'spot', kind: 'button', name: 'Put the round button back in the corner', help: 'Move the floating button back to its starting corner.', value: null, label: 'Move back' }
      ]
    },
    {
      group: 'Voice',
      items: [
        { id: 'aloud', kind: 'choice', name: 'He speaks', help: 'Choose when Alfred reads his answers aloud.', value: aloud, options: ALOUD.map(o => [...o]) },
        ...(sinks.length > 1 || s.sink ? [{ id: 'sink', kind: 'choice', name: 'He talks through', help: gone ? `${s.sink.label || 'Your choice'} is not connected, so he uses the normal output.` : 'Choose speakers or headphones only for Alfred.', value: s.sinkNow?.id || 'normal', options: [['normal', 'Same as Windows'], ...sinks.map((d, i) => [d.id, d.label || `Sound output ${i + 1}`])] }] : []),
        ...(s.hasHuman ? [{ id: 'human', kind: 'switch', name: 'New voice (test)', help: 'Sounds more human. His spoken answers start a little later.', value: s.human === true }] : []),
        { id: 'talk', kind: 'switch', name: 'Hold right Ctrl to talk', help: 'Hold the right Ctrl key to speak to Alfred.', value: s.talk !== false }
      ]
    },
    {
      group: 'AI',
      items: [
        { id: 'model', kind: 'choice', name: 'Local AI', help: 'Choose which offline AI runs on this PC, or switch it off.', value: modelValue, options: modelOptions },
        { id: 'decide', kind: 'switch', name: 'He decides small things himself', help: 'Length, name, a free time and a reminder for an event. He says what he chose and asks before he saves.', value: s.decide !== false },
        { id: 'online', kind: 'switch', name: 'Online AI team, only when I ask', help: 'Allow Alfred to ask online AIs when you ask him to.', value: s.online !== false },
        ...(s.smart ? [] : [{ id: 'smarter', kind: 'button', name: 'Get a smarter AI (6.6 GB)', help: 'Download a larger offline AI for better answers.', value: null, label: 'Download' }])
      ]
    },
    {
      group: 'What he may notice',
      items: [['apps', 'Programs I open', 'Which programs, and at what time of day. Never what is inside them.'], ['asks', 'What I ask him', 'Which things I ask for often.'], ['music', 'Music I play', 'The artist shown by Spotify.'], ['calendar', 'My calendar routines', 'Events that come back on the same day.'], ['work', 'How I work', 'When I start and finish, and the program I use most.'], ['mood', 'My mood', 'Only a word such as tired, with the day and time. Never what I said.', 1], ['style', 'Me and my answers', 'What I say about myself, and whether I like answers short, simple or long.', 1], ['tasks', 'How I get jobs done', 'When jobs get finished, and which kinds wait.', 1]].map(([k, name, help, own]) => ({ id: 'notice-' + k, kind: 'switch', name, help: `${help} ${own ? 'He tells you what he learned, and you can say: forget that.' : 'He asks before he remembers anything.'}`, value: !!s.notice?.[k] }))
    },
    {
      group: 'This PC',
      items: [
        { id: 'login', kind: 'switch', name: 'Start with Windows', help: 'Start Alfred automatically when you sign in to Windows.', value: !!s.login },
        { id: 'checkPC', kind: 'button', name: 'Check this PC', help: 'Check your hardware and time your local AIs without changing anything.', value: null, label: 'Check' }
      ]
    }
  ];

  if (s.buildersPC) {
    groups.push({
      group: 'For the builders',
      items: [
        { id: 'orders', kind: 'switch', name: 'Let the builders start tests', help: 'Allow the builders to start safe tests from the notes folder.', value: s.orders !== false },
        { id: 'bigTest', kind: 'button', name: 'Run the big test', help: 'Test all local AIs on standard questions without touching your lists.', value: null, label: 'Run' },
        { id: 'stressTest', kind: 'button', name: 'Run the stress test', help: 'Run a long reliability test on the current local AI.', value: null, label: 'Run' }
      ]
    });
  }

  return groups;
}

function check(id, value, state = {}) {
  if (typeof id !== 'string') return false;
  for (const g of rows(state)) {
    const item = g.items.find(x => x.id === id);
    if (!item) continue;
    if (item.kind === 'switch') return typeof value === 'boolean';
    if (item.kind === 'choice') return Array.isArray(item.options) && item.options.some(([v]) => v === value);
    if (item.kind === 'button') return value === null || value === true;
    return false;
  }
  return false;
}

module.exports = { rows, check };
