'use strict';
// Connected AIs configuration helpers for Settings ("Bring Your Own AI").
// Pure validation & status formatting; never executes binaries or reads secrets.
const path = require('path');

const PROVIDERS = ['claude', 'gemini', 'chatgpt', 'copilot'];
const LABELS = { claude: 'Claude', gemini: 'Gemini', chatgpt: 'ChatGPT (Codex)', copilot: 'Copilot' };

// Only allow recognized AI CLI executable basenames when the user picks a custom path.
const ALLOWED_BIN = {
  claude: /^claude(?:\.(?:exe|cmd|bat))?$/i,
  gemini: /^(?:agy|gemini)(?:\.(?:exe|cmd|bat))?$/i,
  chatgpt: /^codex(?:\.(?:exe|cmd|bat))?$/i,
  copilot: /^copilot(?:\.(?:exe|cmd|bat))?$/i
};

/** Maps a picked executable path to its provider key ('claude'|'gemini'|'chatgpt'|'copilot'), or null if unrecognized. */
function detectKind(filePath) {
  if (!filePath || typeof filePath !== 'string') return null;
  const base = path.basename(filePath.trim());
  if (!base) return null;
  for (const k of PROVIDERS) {
    if (ALLOWED_BIN[k].test(base)) return k;
  }
  return null;
}

/** Cleans a saved custom-paths object, keeping only recognized provider keys and valid string paths. */
function cleanCustom(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const k of PROVIDERS) {
    const v = raw[k];
    if (typeof v === 'string' && v.trim() && detectKind(v) === k) out[k] = v.trim();
  }
  return out;
}

/** Cleans per-provider enabled map (default true for every provider unless explicitly false). */
function cleanEnabled(raw) {
  const out = {};
  for (const k of PROVIDERS) out[k] = raw && typeof raw === 'object' ? raw[k] !== false : true;
  return out;
}

/** Cleans preferred-first AI choice ('auto' or a valid provider key). */
function cleanPreferred(v) {
  return PROVIDERS.includes(v) ? v : 'auto';
}

/** Builds Settings view data for Connected AIs. */
function status({ found = [], custom = {}, enabled = {}, preferred = 'auto' } = {}) {
  const c = cleanCustom(custom);
  const en = cleanEnabled(enabled);
  const pref = cleanPreferred(preferred);
  const installed = PROVIDERS.filter(k => found.includes(k) || !!c[k]);
  const active = installed.filter(k => en[k]);
  const summary = active.length
    ? `Ready: ${active.map(k => LABELS[k]).join(', ')}.`
    : installed.length
      ? 'Installed AIs are switched off. Alfred works offline with your local AI.'
      : 'None connected yet. Alfred works offline, or click Connect to add Claude, Gemini, Codex, or Copilot.';
  return { installed, active, custom: c, enabled: en, preferred: pref, hasCustom: Object.keys(c).length > 0, summary };
}

module.exports = { PROVIDERS, LABELS, detectKind, cleanCustom, cleanEnabled, cleanPreferred, status };
