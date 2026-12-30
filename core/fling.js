'use strict';
// Drag and flick physics for Alfred's floating circle across one or more monitors.

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const centerOf = d => ({ x: d.workArea.x + d.workArea.width / 2, y: d.workArea.y + d.workArea.height / 2 });
const contains = (d, x, y) => x >= d.workArea.x && x <= d.workArea.x + d.workArea.width && y >= d.workArea.y && y <= d.workArea.y + d.workArea.height;

/** Clamps circle center (x, y) safely inside display d's workArea. */
function clampToDisplay(x, y, d, R = 96) {
  const wa = d.workArea;
  const mx = Math.min(Math.max(0, wa.width / 2 - 4), Math.round(R * 1.35));
  const my = Math.min(Math.max(0, wa.height / 2 - 4), Math.round(R * 1.35));
  return {
    id: d.id,
    x: Math.round(clamp(x, wa.x + mx, wa.x + wa.width - mx)),
    y: Math.round(clamp(y, wa.y + my, wa.y + wa.height - my))
  };
}

/** Finds the display containing (x, y), or the nearest display by distance to its workArea. */
function nearestDisplay(displays, x, y) {
  const hit = displays.find(d => contains(d, x, y));
  if (hit) return hit;
  let best = displays[0], bestD = Infinity;
  for (const d of displays) {
    const wa = d.workArea;
    const cx = clamp(x, wa.x, wa.x + wa.width), cy = clamp(y, wa.y, wa.y + wa.height);
    const dist = Math.hypot(x - cx, y - cy);
    if (dist < bestD) { bestD = dist; best = d; }
  }
  return best;
}

/** Computes release velocity (px/s) from recent cursor samples, ignoring stagnant pauses before release. */
function velocity(samples) {
  if (!Array.isArray(samples) || samples.length < 2) return { vx: 0, vy: 0, speed: 0 };
  const last = samples[samples.length - 1];
  // If pointer stayed nearly still right before release, treat as a calm drop.
  let movedAt = last.t;
  for (let i = samples.length - 2; i >= 0; i--) {
    if (Math.hypot(last.x - samples[i].x, last.y - samples[i].y) >= 4) { movedAt = samples[i + 1].t; break; }
    movedAt = samples[i].t;
  }
  if (last.t - movedAt > 85) return { vx: 0, vy: 0, speed: 0 };

  const cutoff = last.t - 110;
  let first = samples[samples.length - 2];
  for (let i = samples.length - 2; i >= 0; i--) {
    first = samples[i];
    if (samples[i].t <= cutoff) break;
  }
  const dt = (last.t - first.t) / 1000;
  if (dt <= 0.004) return { vx: 0, vy: 0, speed: 0 };
  const vx = (last.x - first.x) / dt, vy = (last.y - first.y) / dt;
  return { vx, vy, speed: Math.hypot(vx, vy) };
}

/** Other displays lying along direction (ux, uy) from cur, sorted nearest-first. */
function displaysInDir(cur, displays, ux, uy) {
  const c0 = centerOf(cur);
  return displays
    .filter(d => d.id !== cur.id)
    .map(d => {
      const c = centerOf(d), dx = c.x - c0.x, dy = c.y - c0.y, dist = Math.hypot(dx, dy) || 1;
      const dot = (dx * ux + dy * uy) / dist;
      return { d, dot, proj: dx * ux + dy * uy, dist };
    })
    .filter(x => x.dot >= 0.45 && x.proj > 0)
    .sort((a, b) => a.proj - b.proj)
    .map(x => x.d);
}

/** Projects a ray from (x, y) along (ux, uy) to the clamped boundary of display d. */
function edgePoint(x, y, ux, uy, d, R) {
  const wa = d.workArea;
  const mx = Math.min(Math.max(0, wa.width / 2 - 4), Math.round(R * 1.35));
  const my = Math.min(Math.max(0, wa.height / 2 - 4), Math.round(R * 1.35));
  const minX = wa.x + mx, maxX = wa.x + wa.width - mx;
  const minY = wa.y + my, maxY = wa.y + wa.height - my;
  const ts = [];
  if (ux > 1e-4) ts.push((maxX - x) / ux);
  else if (ux < -1e-4) ts.push((minX - x) / ux);
  if (uy > 1e-4) ts.push((maxY - y) / uy);
  else if (uy < -1e-4) ts.push((minY - y) / uy);
  const t = Math.max(0, Math.min(...ts.filter(Number.isFinite)));
  return clampToDisplay(x + ux * t, y + uy * t, d, R);
}

/**
 * Resolves where Alfred should land after a drag/flick release.
 * - Calm drop (<180 px/s): stays where dropped.
 * - Gentle/medium flick (180..950 px/s): glides proportionally in throw direction (crosses border if reached).
 * - Sharp swing (>=950 px/s): jumps to next monitor in throw direction (or farthest monitor at >=2100 px/s),
 *   or to the far edge of the current monitor if no monitor lies that way.
 */
function target(from, samples, displays, R = 96) {
  if (!Array.isArray(displays) || !displays.length) return { mode: 'drop', id: from.id, x: Math.round(from.x), y: Math.round(from.y), speed: 0, duration: 0 };
  const cur = displays.find(d => d.id === from.id) || nearestDisplay(displays, from.x, from.y);
  const { vx, vy, speed } = velocity(samples);

  if (speed < 180) {
    return { mode: 'drop', ...clampToDisplay(from.x, from.y, cur, R), speed: Math.round(speed), duration: 0 };
  }

  const ux = vx / speed, uy = vy / speed;

  if (speed < 950) {
    const dist = Math.min(520, (speed - 140) * 0.42 + 40);
    const tx = from.x + ux * dist, ty = from.y + uy * dist;
    const dst = nearestDisplay(displays, tx, ty);
    const landed = clampToDisplay(tx, ty, dst, R);
    const realDist = Math.hypot(landed.x - from.x, landed.y - from.y);
    return {
      mode: 'glide',
      ...landed,
      speed: Math.round(speed),
      duration: Math.round(clamp((realDist / Math.max(speed, 450)) * 1850, 170, 440))
    };
  }

  const ahead = displaysInDir(cur, displays, ux, uy);
  if (ahead.length > 0) {
    const bigSwing = speed >= 2100;
    const dst = bigSwing && ahead.length >= 2 ? ahead[ahead.length - 1] : ahead[0];
    const relX = clamp((from.x - cur.workArea.x) / Math.max(1, cur.workArea.width), 0.15, 0.85);
    const relY = clamp((from.y - cur.workArea.y) / Math.max(1, cur.workArea.height), 0.15, 0.85);
    const rx = ux < -0.35 ? (bigSwing ? 0.24 : 0.42) : ux > 0.35 ? (bigSwing ? 0.76 : 0.58) : clamp(relX + ux * 0.25, 0.2, 0.8);
    const ry = uy < -0.35 ? (bigSwing ? 0.24 : 0.4) : uy > 0.35 ? (bigSwing ? 0.76 : 0.6) : clamp(relY + uy * 0.25, 0.2, 0.8);
    const landed = clampToDisplay(dst.workArea.x + dst.workArea.width * rx, dst.workArea.y + dst.workArea.height * ry, dst, R);
    const realDist = Math.hypot(landed.x - from.x, landed.y - from.y);
    return {
      mode: 'fling',
      ...landed,
      speed: Math.round(speed),
      duration: Math.round(clamp((realDist / Math.max(speed, 800)) * 1750, 220, 560))
    };
  }

  const landed = edgePoint(from.x, from.y, ux, uy, cur, R);
  const realDist = Math.hypot(landed.x - from.x, landed.y - from.y);
  return {
    mode: 'fling',
    ...landed,
    speed: Math.round(speed),
    duration: Math.round(clamp((realDist / Math.max(speed, 700)) * 1750, 190, 480))
  };
}

/** Smooth cubic ease-out position along a direct ring fling (0ms launch delay). */
function step(from, to, elapsed, duration) {
  const q = duration <= 0 ? 1 : clamp(elapsed / duration, 0, 1);
  const e = 1 - (1 - q) ** 3;
  return {
    x: Math.round(from.x + (to.x - from.x) * e),
    y: Math.round(from.y + (to.y - from.y) * e),
    done: q >= 1
  };
}

module.exports = { velocity, clampToDisplay, nearestDisplay, displaysInDir, target, step };
