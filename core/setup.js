'use strict';

const STAGES = [
  { id: 0, short: '1. Welcome', title: 'Welcome to Alfred' },
  { id: 1, short: '2. AI & Voice', title: 'PC Check, Local AI & Voice' },
  { id: 2, short: '3. Email & Cal', title: 'Connect Email & Calendar' },
  { id: 3, short: '4. Extras', title: 'Optional Connections & Privacy' },
  { id: 4, short: '5. Ready', title: 'All Set — Ready to Launch' }
];

const THUNDERBIRD_URL = 'https://www.thunderbird.net/';

function detectEnvironment(opts = {}) {
  const specs = opts.pcSpecs || {};
  const gpus = Array.isArray(specs.gpus) ? specs.gpus : [];
  const gpu = gpus[0] || null;
  const ramGb = Number(specs.ram) || 0;
  const gpuGb = Number(gpu?.gb) || 0;
  const models = Array.isArray(opts.models) ? opts.models.filter(Boolean) : [];
  const hasSmart = models.some(m => /9b|8b|14b|12b|smart/i.test(m));
  const smartFit = gpuGb >= 8 || ramGb >= 16;
  const set = opts.set || {};
  const sir = typeof set.sir === 'string' ? set.sir : 'sir';
  const addressMode = !sir ? 'none' : sir.toLowerCase() === 'sir' ? 'sir' : 'name';

  return {
    gpuName: gpu?.name || '',
    gpuGb,
    ramGb,
    smartFit,
    hasSmart,
    models,
    tbFound: !!opts.mailThere,
    detectedAIs: Array.isArray(opts.detectedAIs) ? opts.detectedAIs.filter(Boolean) : [],
    defaults: {
      addressMode,
      userName: addressMode === 'name' ? sir : '',
      login: !!set.login,
      aiChoice: set.model === 'off' ? 'off' : hasSmart ? 'keep' : (smartFit ? 'smart' : 'off'),
      aloud: ['asked', 'always', 'never'].includes(set.aloud) ? set.aloud : 'asked',
      connectTb: !!opts.mailThere,
      calDir: typeof set.calDir === 'string' ? set.calDir : '',
      onlineMode: set.online === false ? 'none' : 'auto',
      musicAt: set.musicAt === 'youtube' ? 'youtube' : 'spotify',
      privateFolders: Array.isArray(set.private) ? [...set.private] : [],
      autoUpdate: !!set.autoUpdate
    }
  };
}

function cleanShort(s, max = 30) {
  return String(s || '').replace(/[\x00-\x1F\x7F<>]/g, '').trim().slice(0, max);
}

function sanitizeChoices(raw = {}) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const addressMode = ['sir', 'name', 'none'].includes(r.addressMode) ? r.addressMode : 'sir';
  const userName = cleanShort(r.userName, 30);
  const sir = addressMode === 'none' ? '' : addressMode === 'name' ? (userName || '') : 'sir';
  const aiChoice = ['smart', 'keep', 'off'].includes(r.aiChoice) ? r.aiChoice : 'keep';
  const aloud = ['asked', 'always', 'never'].includes(r.aloud) ? r.aloud : 'asked';
  const onlineMode = ['none', 'auto', 'custom'].includes(r.onlineMode) ? r.onlineMode : 'none';
  const musicAt = r.musicAt === 'youtube' ? 'youtube' : 'spotify';
  const calDir = typeof r.calDir === 'string' && r.calDir.trim() && r.calDir.length <= 260 ? r.calDir.trim() : '';
  const privateFolders = Array.isArray(r.privateFolders)
    ? [...new Set(r.privateFolders.filter(p => typeof p === 'string' && p.trim() && p.length <= 260).map(p => p.trim()))].slice(0, 20)
    : [];

  return {
    addressMode,
    userName,
    sir,
    login: !!r.login,
    aiChoice,
    aloud,
    connectTb: r.connectTb !== false,
    calDir,
    onlineMode,
    online: onlineMode !== 'none',
    musicAt,
    privateFolders,
    autoUpdate: !!r.autoUpdate
  };
}

function applyChoices(currentSet = {}, raw = {}, opts = {}) {
  const c = sanitizeChoices(raw);
  const nextSet = {
    ...currentSet,
    sir: c.sir,
    login: c.login,
    aloud: c.aloud,
    online: c.online,
    musicAt: c.musicAt,
    private: c.privateFolders,
    autoUpdate: c.autoUpdate,
    setupDone: true
  };
  if (c.calDir) nextSet.calDir = c.calDir;
  if (c.aiChoice === 'off') nextSet.model = 'off';
  else if (nextSet.model === 'off') nextSet.model = null;

  const hasSmart = !!opts.hasSmart;
  return {
    choices: c,
    nextSet,
    wantSmartDownload: c.aiChoice === 'smart' && !hasSmart
  };
}

module.exports = { STAGES, THUNDERBIRD_URL, detectEnvironment, sanitizeChoices, applyChoices };
