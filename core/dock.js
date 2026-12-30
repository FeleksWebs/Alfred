'use strict';
// Sticky edge/corner snapping and resize/move push-away for Alfred's floating windows
// (Calendar, Emails, Online team). Pure geometry, deterministic, zero OS calls.

const DEF = { margin: 8, gap: 8, threshold: 24 };

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const roundRect = r => ({ x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height) });

function inside(r, a, margin = 0) {
  const maxW = Math.max(120, a.width - margin * 2);
  const maxH = Math.max(120, a.height - margin * 2);
  const width = Math.min(r.width, maxW);
  const height = Math.min(r.height, maxH);
  const x = clamp(r.x, a.x + margin, a.x + a.width - margin - width);
  const y = clamp(r.y, a.y + margin, a.y + a.height - margin - height);
  return roundRect({ x, y, width, height });
}

function collides(a, b, gap = DEF.gap) {
  return a.x < b.x + b.width + gap && a.x + a.width + gap > b.x &&
         a.y < b.y + b.height + gap && a.y + a.height + gap > b.y;
}

/**
 * Magnetically snaps `rect` to monitor edges (left/right/top/bottom — including corners where
 * both X and Y snap simultaneously) and to neighboring Alfred windows.
 * Returns `{ x, y, width, height, snapped }`.
 */
function snap(rect, area, others = [], opt = {}) {
  const margin = opt.margin ?? DEF.margin;
  const gap = opt.gap ?? DEF.gap;
  const thr = opt.threshold ?? DEF.threshold;
  const a = area || { x: 0, y: 0, width: 1920, height: 1040 };
  let { x, y, width, height } = roundRect(rect);
  width = Math.min(width, a.width);
  height = Math.min(height, a.height);

  let sx = false, sy = false;

  // 1. Monitor edges (X and Y independently so corners stick to both edges at once)
  const leftEdge = a.x + margin;
  const rightEdge = a.x + a.width - margin - width;
  const topEdge = a.y + margin;
  const bottomEdge = a.y + a.height - margin - height;

  if (Math.abs(x - leftEdge) <= thr || Math.abs(x - a.x) <= thr) { x = leftEdge; sx = true; }
  else if (Math.abs(x - rightEdge) <= thr || Math.abs((x + width) - (a.x + a.width)) <= thr) { x = rightEdge; sx = true; }

  if (Math.abs(y - topEdge) <= thr || Math.abs(y - a.y) <= thr) { y = topEdge; sy = true; }
  else if (Math.abs(y - bottomEdge) <= thr || Math.abs((y + height) - (a.y + a.height)) <= thr) { y = bottomEdge; sy = true; }

  // 2. Neighbor edges & alignment (only on axes not already stuck to a monitor edge)
  let bestDx = thr + 1, bestX = x;
  let bestDy = thr + 1, bestY = y;
  for (const o of others || []) {
    if (!o) continue;
    const overlapY = y < o.y + o.height + gap && y + height + gap > o.y;
    const overlapX = x < o.x + o.width + gap && x + width + gap > o.x;
    if (!sx && overlapY) {
      for (const cand of [o.x + o.width + gap, o.x - gap - width, o.x, o.x + o.width - width]) {
        const d = Math.abs(x - cand);
        if (d < bestDx) { bestDx = d; bestX = cand; }
      }
    }
    if (!sy && overlapX) {
      for (const cand of [o.y + o.height + gap, o.y - gap - height, o.y, o.y + o.height - height]) {
        const d = Math.abs(y - cand);
        if (d < bestDy) { bestDy = d; bestY = cand; }
      }
    }
  }
  if (!sx && bestDx <= thr) { x = bestX; sx = true; }
  if (!sy && bestDy <= thr) { y = bestY; sy = true; }

  const out = inside({ x, y, width, height }, a, 0);
  const snapped = sx || sy || out.x !== Math.round(rect.x) || out.y !== Math.round(rect.y);
  return { ...out, snapped };
}

/**
 * When `mover = { id, rect }` is resized or moved, pushes overlapping neighboring windows
 * (`others = [{ id, rect, minW?, minH? }]`) away along the natural axis, cascading cleanly
 * across 2-3 stacked or side-by-side windows while keeping every window inside `area`.
 * Returns array of `{ id, rect }` for windows whose bounds changed.
 */
function pushAway(mover, others = [], area, opt = {}) {
  const margin = opt.margin ?? DEF.margin;
  const gap = opt.gap ?? DEF.gap;
  const a = area || { x: 0, y: 0, width: 1920, height: 1040 };
  if (!mover?.rect || !others.length) return [];

  const minX = a.x + margin, maxX = a.x + a.width - margin;
  const minY = a.y + margin, maxY = a.y + a.height - margin;

  const nodes = [
    { id: mover.id, rect: roundRect(mover.rect), orig: roundRect(mover.rect), fixed: true, minW: 200, minH: 150 },
    ...others.map(o => ({
      id: o.id,
      rect: roundRect(o.rect),
      orig: roundRect(o.rect),
      fixed: false,
      minW: Math.min(o.minW || 320, Math.max(160, a.width - margin * 2)),
      minH: Math.min(o.minH || 200, Math.max(140, a.height - margin * 2))
    }))
  ];

  // Try resolving collision of movable `b` against anchor `fixed`
  function resolvePair(anchor, b) {
    const ar = anchor.rect, br = b.rect;
    if (!collides(ar, br, gap)) return false;

    const aCx = ar.x + ar.width / 2, aCy = ar.y + ar.height / 2;
    const bCx = br.x + br.width / 2, bCy = br.y + br.height / 2;

    const pushDown = (ar.y + ar.height + gap) - br.y;
    const pushUp = (br.y + br.height) - (ar.y - gap);
    const pushRight = (ar.x + ar.width + gap) - br.x;
    const pushLeft = (br.x + br.width) - (ar.x - gap);

    const penY = Math.min(pushDown, pushUp);
    const penX = Math.min(pushRight, pushLeft);

    // Order candidate pushes: smallest-penetration axis first, matching center direction first
    const vOrder = bCy >= aCy ? ['down', 'up'] : ['up', 'down'];
    const hOrder = bCx >= aCx ? ['right', 'left'] : ['left', 'right'];
    const order = penY <= penX ? [...vOrder, ...hOrder] : [...hOrder, ...vOrder];

    const tryMove = (dir, allowShrink) => {
      const r = { ...br };
      if (dir === 'down') {
        r.y = ar.y + ar.height + gap;
        const avail = maxY - r.y;
        if (avail >= r.height) return r;
        if (allowShrink && avail >= b.minH) { r.height = avail; return r; }
        return null;
      }
      if (dir === 'up') {
        const bottom = ar.y - gap;
        const avail = bottom - minY;
        if (avail >= r.height) { r.y = bottom - r.height; return r; }
        if (allowShrink && avail >= b.minH) { r.y = minY; r.height = avail; return r; }
        return null;
      }
      if (dir === 'right') {
        r.x = ar.x + ar.width + gap;
        const avail = maxX - r.x;
        if (avail >= r.width) return r;
        if (allowShrink && avail >= b.minW) { r.width = avail; return r; }
        return null;
      }
      if (dir === 'left') {
        const right = ar.x - gap;
        const avail = right - minX;
        if (avail >= r.width) { r.x = right - r.width; return r; }
        if (allowShrink && avail >= b.minW) { r.x = minX; r.width = avail; return r; }
        return null;
      }
      return null;
    };

    const okSpot = r => !!r && (anchor.fixed || !collides(r, nodes[0].rect, gap));

    // Pass 1: move cleanly in the outward direction without shrinking
    const p1 = tryMove(order[0], false);
    if (okSpot(p1)) { b.rect = roundRect(p1); return true; }
    // Pass 2: shrink smoothly in the outward direction before reversing order or jumping sideways
    const p2 = tryMove(order[0], true);
    if (okSpot(p2)) { b.rect = roundRect(p2); return true; }
    // Pass 3: try remaining directions (no-shrink first, then shrink), never colliding with fixed mover
    for (const allowShrink of [false, true]) {
      for (const dir of order.slice(1)) {
        const r = tryMove(dir, allowShrink);
        if (okSpot(r)) { b.rect = roundRect(r); return true; }
      }
    }
    return false;
  }

  // Cascade relaxation: mover pushes immediate neighbors, pushed neighbors push next ones
  for (let pass = 0; pass < 6; pass++) {
    let movedAny = false;
    for (let i = 0; i < nodes.length; i++) {
      for (let j = 1; j < nodes.length; j++) {
        if (i === j) continue;
        // Let fixed mover always win; between two movables, push the one farther from mover
        if (!nodes[i].fixed) {
          const di = Math.hypot((nodes[i].rect.x - nodes[0].rect.x), (nodes[i].rect.y - nodes[0].rect.y));
          const dj = Math.hypot((nodes[j].rect.x - nodes[0].rect.x), (nodes[j].rect.y - nodes[0].rect.y));
          if (dj < di) continue;
        }
        if (resolvePair(nodes[i], nodes[j])) movedAny = true;
      }
    }
    if (!movedAny) break;
  }

  const changed = [];
  for (let i = 1; i < nodes.length; i++) {
    const n = nodes[i], r = inside(n.rect, a, 0), o = n.orig;
    if (Math.abs(r.x - o.x) >= 1 || Math.abs(r.y - o.y) >= 1 || Math.abs(r.width - o.width) >= 1 || Math.abs(r.height - o.height) >= 1) {
      changed.push({ id: n.id, rect: r });
    }
  }
  return changed;
}

module.exports = { snap, pushAway, collides, DEF };
