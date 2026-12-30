'use strict';
// Pure parser for builder warning orders in alfred-do.txt ("bigupdate" or "warn:<message>").
// Sanitizes text strictly to single-line plain text bounded to 220 characters.

const DEFAULT_WARN = 'A big update and stress test are coming, {sir}. Expect high CPU and GPU usage for a short while.';

function sanitize(text) {
  return String(text || '')
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 220);
}

/**
 * Parses raw contents of alfred-do.txt against a map of known one-word orders.
 * Returns `{ kind: 'order', name }`, `{ kind: 'warn', text }`, or `{ kind: 'unknown' }`.
 */
function parseOrder(raw, knownOrders = {}) {
  const s = String(raw || '').slice(0, 260).trim();
  if (!s) return { kind: 'unknown' };
  const low = s.toLowerCase();
  if (low === 'bigupdate') return { kind: 'warn', text: DEFAULT_WARN };
  const wm = s.match(/^warn\s*:\s*([\s\S]*)$/i);
  if (wm) {
    const clean = sanitize(wm[1]);
    return { kind: 'warn', text: clean || DEFAULT_WARN };
  }
  const word = s.slice(0, 40).trim().toLowerCase();
  if (Object.hasOwn(knownOrders, word)) return { kind: 'order', name: word };
  return { kind: 'unknown' };
}

module.exports = { parseOrder, sanitize, DEFAULT_WARN };
