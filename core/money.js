'use strict';
// Money is always whole pence. No decimals are ever added up, so nothing is lost by rounding.
const { digits } = require('./words');
function parseMoney(input) {
  const s = digits(input).replace(/(\d),(?=\d{3}(?!\d))/g, '$1');
  let m;
  if ((m = s.match(/£\s*(\d+)(?:\.(\d{1,2}))?(?![\d.]*\d)/))) return +m[1] * 100 + cents(m[2]);
  if ((m = s.match(/(?<![\d.])(\d+)\.(\d{1,2})\s*(?:pounds?|quid|gbp)\b/i))) return +m[1] * 100 + cents(m[2]);
  if ((m = s.match(/(?<![\d.])(\d+)\s*(?:pounds?|quid|gbp)\b(?:\s*(?:and\s*)?(\d{1,2})(?:\s*(?:p|pence))?(?![\d:/%]))?/i))) return +m[1] * 100 + (m[2] ? +m[2] : 0);
  if ((m = s.match(/(?<![\d.])(\d+)\s*(?:p|pence|pennies)\b/i))) return +m[1];
  return null;
}
const cents = x => x ? +x.padEnd(2, '0') : 0;
function format(p) {
  if (!Number.isSafeInteger(p)) throw new TypeError('Money must be whole pence');
  const a = Math.abs(p), whole = Math.floor(a / 100).toString().replace(/\B(?=(\d{3})+$)/g, ',');
  return `${p < 0 ? '-' : ''}£${whole}.${String(a % 100).padStart(2, '0')}`;
}
const sum = list => list.reduce((t, p) => { if (!Number.isSafeInteger(p)) throw new TypeError('Money must be whole pence'); return t + p; }, 0);
module.exports = { parseMoney, format, sum };
