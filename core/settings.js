'use strict';
// Settings window model and validation. Pure data, no side effects.
const LOOKS = require('./looks'), AIS = require('./ais');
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

  const devOn = s.devMode !== undefined ? !!s.devMode : !!s.buildersPC;
  const ai = s.ai ? AIS.status(s.ai) : null;
  const aiItems = [];
  if (ai) {
    if (ai.installed.length > 0) {
      aiItems.push({
        id: 'aiFirst', kind: 'choice', name: 'Preferred online AI',
        help: `${ai.summary} Choose which connected AI Alfred tries first.`,
        value: ai.installed.includes(ai.preferred) ? ai.preferred : 'auto',
        options: [['auto', 'Auto'], ...ai.installed.map(k => [k, AIS.LABELS[k]])]
      });
      for (const k of ai.installed) {
        aiItems.push({
          id: 'ai-' + k, kind: 'switch', name: `Use ${AIS.LABELS[k]}`,
          help: `Allow Alfred to consult your installed ${AIS.LABELS[k]} tool when you ask.`,
          value: ai.enabled[k] !== false
        });
      }
    }
    aiItems.push({
      id: 'aiConnect', kind: 'button', name: 'Connect your own AI tool',
      help: ai.installed.length ? 'Point Alfred to a custom Claude, Gemini, Codex, or Copilot executable on this PC.' : `${ai.summary}`,
      value: null, label: 'Connect\u2026'
    });
    if (ai.hasCustom) {
      aiItems.push({
        id: 'aiReset', kind: 'button', name: 'Clear custom AI paths',
        help: 'Remove manually added AI tool paths and use automatic detection only.',
        value: null, label: 'Clear'
      });
    }
  }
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
        { id: 'musicAt', kind: 'choice', name: 'Music comes from', help: 'What he opens when you ask for music.', value: s.musicAt === 'spotify' ? 'spotify' : 'youtube', options: require('./music').PLACES.map(o => [...o]) },
        { id: 'talk', kind: 'switch', name: 'Hold right Ctrl to talk', help: 'Hold the right Ctrl key to speak to Alfred.', value: s.talk !== false }
      ]
    },
    {
      group: 'AI',
      items: [
        { id: 'model', kind: 'choice', name: 'Local AI', help: 'Choose which offline AI runs on this PC, or switch it off.', value: modelValue, options: modelOptions },
        { id: 'decide', kind: 'switch', name: 'He decides small things himself', help: 'Length, name, a free time and a reminder for an event. He says what he chose and asks before he saves.', value: s.decide !== false },
        { id: 'online', kind: 'switch', name: 'Online AI team, only when I ask', help: 'Allow Alfred to ask online AIs when you ask him to.', value: s.online !== false },
        ...aiItems,
        ...(s.smart ? [] : [{ id: 'smarter', kind: 'button', name: 'Get a smarter AI (6.6 GB)', help: 'Download a larger offline AI for better answers.', value: null, label: 'Download' }])
      ]
    },
    {
      group: 'What he may notice',
      items: [['apps', 'Programs I open', 'Which programs, and at what time of day. Never what is inside them.'], ['asks', 'What I ask him', 'Which things I ask for often.'], ['music', 'Music I play', 'The artist shown by Spotify.'], ['calendar', 'My calendar routines', 'Events that come back on the same day.'], ['work', 'How I work', 'When I start and finish, and the program I use most.'], ['mood', 'My mood', 'Only a word such as tired, with the day and time. Never what I said.', 1], ['style', 'Me and my answers', 'What I say about myself, and whether I like answers short, simple or long.', 1], ['tasks', 'How I get jobs done', 'When jobs get finished, and which kinds wait.', 1]].map(([k, name, help, own]) => ({ id: 'notice-' + k, kind: 'switch', name, help: `${help} ${own ? 'He tells you what he learned, and you can say: forget that.' : 'He asks before he remembers anything.'}`, value: !!s.notice?.[k] }))
    },
    {
      group: 'What he does by himself',
      items: [['tidy', 'Tidy my lists', 'Takes away jobs that stand there twice. You can say: undo.'], ['prepare', 'Prepare my day', 'Looks at tomorrow, sets a reminder for an event that has none, and tells you when two things overlap. He never changes the calendar.'], ['care', 'Look after himself', 'Restarts himself after some days, only while you are away.'], ['learn', 'Learn while I am away', 'The AI team builds one thing a day that he could not do. It uses some of your AI limit. He asks before it goes in.'], ['character', 'Small remarks', 'Now and then a remark of his own, at most two a day.']].map(([k, name, help]) => ({ id: 'self-' + k, kind: 'switch', name, help, value: !!s.self?.[k] })).concat([{ id: 'walk', kind: 'choice', name: 'Walks around', help: 'He floats to another place by himself, never where you work. He is smaller on his walk. Call him, and he floats back to the middle.', value: s.walk || 'off', options: [['off', 'Never'], ['5', '5 min'], ['10', '10 min'], ['30', '30 min'], ['60', '1 hour']] }, { id: 'float', kind: 'choice', name: 'How he floats', help: 'Click one to see it.', value: s.float || 'deep', options: [['deep', 'Far and near'], ['plain', 'Calm'], ['comet', 'Comet'], ['breeze', 'Breeze'], ['bubble', 'Bubble'], ['firefly', 'Firefly'], ['loop', 'Loop'], ['mix', 'Surprise me']] }, { id: 'study', kind: 'switch', name: 'Learn on his walks', help: 'He thinks about sentences he got wrong, our talks, Korean words, himself and new ideas. All offline. He asks before he keeps something about you.', value: s.study !== false }, { id: 'away', kind: 'choice', name: 'Disappear when not used', help: 'The circle goes away by itself. Hold right Ctrl, or say: come back.', value: String(s.away ?? 5), options: [['0', 'Never'], ['2', '2 min'], ['5', '5 min'], ['15', '15 min'], ['60', '1 hour']] }, { id: 'journal', kind: 'switch', name: 'Remember our talks', help: 'Keeps our talks for 90 days, on this PC only, and writes a short summary of each day. You can say: what did we talk about yesterday, or: delete our conversations.', value: s.journal !== false }])
    },
    {
      group: 'This PC',
      items: [
        { id: 'login', kind: 'switch', name: 'Start with Windows', help: 'Start Alfred automatically when you sign in to Windows.', value: !!s.login },
        { id: 'autoUpdate', kind: 'switch', name: 'Check GitHub for updates', help: 'Checks GitHub Releases for newer signed versions of Alfred and asks before opening the download. Off by default.', value: !!s.autoUpdate },
        { id: 'checkUpdate', kind: 'button', name: 'Check for updates now', help: 'Check GitHub Releases once for a newer version of Alfred without installing anything automatically.', value: null, label: 'Check' },
        { id: 'setupWizard', kind: 'button', name: 'Run setup wizard', help: 'Open the 5-stage setup wizard to configure AI, voice, Thunderbird email, calendar, and privacy.', value: null, label: 'Open' },
        { id: 'checkPC', kind: 'button', name: 'Check this PC', help: 'Check your hardware and time your local AIs without changing anything.', value: null, label: 'Check' },
        { id: 'devMode', kind: 'switch', name: 'Developer mode', help: 'Unlock builder tools, stress tests, and self-development options on this PC. Off by default for regular users.', value: devOn }
      ]
    }
  ];

  if (devOn) {
    groups.push({
      group: 'For the builders',
      items: [
        { id: 'orders', kind: 'switch', name: 'Let the builders start tests', help: 'Allow the builders to start safe tests from the notes folder.', value: s.orders !== false },
        { id: 'learning', kind: 'switch', name: 'Tell the builders what went wrong', help: 'Writes down what he did not understand, without names, numbers or private subjects.', value: s.learning !== false },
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
