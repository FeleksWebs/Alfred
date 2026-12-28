'use strict';
// Chat panel sizing, corner handle placement, and screen-safe bounds. Pure math, no side effects.
const DEF = { w: 400, h: 440 };
const MIN = { w: 320, h: 260 };
const MAX = { w: 720, h: 820 };
const PRESETS = {
  compact: { w: 340, h: 320 },
  medium: { w: 420, h: 450 },
  wide: { w: 560, h: 540 },
};

const num = (v, fallback) => (Number.isFinite(+v) ? Math.round(+v) : fallback);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function limits(workArea) {
  const aw = workArea && Number.isFinite(workArea.width) ? workArea.width : 1920;
  const ah = workArea && Number.isFinite(workArea.height) ? workArea.height : 1080;
  return {
    minW: Math.min(MIN.w, Math.max(240, aw - 16)),
    maxW: Math.max(MIN.w, Math.min(MAX.w, aw - 20)),
    minH: Math.min(MIN.h, Math.max(180, ah - 16)),
    maxH: Math.max(MIN.h, Math.min(MAX.h, ah - 20)),
  };
}

/** Clamps saved/requested expanded chat dimensions to the current monitor workArea. */
function clampSize(size, workArea) {
  const lim = limits(workArea);
  const w = clamp(num(size?.w, DEF.w), lim.minW, lim.maxW);
  const h = clamp(num(size?.h, DEF.h), lim.minH, lim.maxH);
  return { w, h, maxW: lim.maxW, maxH: lim.maxH };
}

/** Outer free corner for the resize handle, opposite the anchor corner. */
function cornerFor(right, bottom) {
  if (right && bottom) return 'tl';
  if (!right && bottom) return 'tr';
  if (right && !bottom) return 'bl';
  return 'br';
}

/** Converts screen-space pointer delta (dx, dy) into width/height growth for a given corner. */
function dragDelta(corner, dx, dy) {
  return {
    dw: corner === 'tl' || corner === 'bl' ? -dx : dx,
    dh: corner === 'tl' || corner === 'tr' ? -dy : dy,
  };
}

/** Computes Electron window bounds and spot offsets for the chat window at any width & height. */
function chatBounds({ a, x, y, w, h }) {
  const lim = limits(a);
  const width = clamp(num(w, DEF.w), lim.minW, lim.maxW);
  const height = clamp(num(h, 90), 60, Math.max(60, (a?.height || 1080) - 8));
  const right = x > a.x + a.width / 2;
  const bottom = y > a.y + a.height / 2;
  const X = Math.round(clamp(right ? x + 34 - width : x - 34, a.x, a.x + a.width - width));
  const Y = Math.round(clamp(bottom ? y + 38 - height : y - 38, a.y, a.y + a.height - height));
  return {
    x: X,
    y: Y,
    width,
    height,
    right,
    bottom,
    corner: cornerFor(right, bottom),
    spotX: right ? X + width - x : x - X,
    spotY: bottom ? Y + height - y : y - Y,
    maxW: lim.maxW,
    maxH: lim.maxH,
  };
}

module.exports = { DEF, MIN, MAX, PRESETS, limits, clampSize, cornerFor, dragDelta, chatBounds };
