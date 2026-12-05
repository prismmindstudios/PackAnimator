import { tearMaterial } from './materials.js';

/** Create independent polygon and polyline snapshots in material coordinates. */
export function computeFoilGeometry({
  torn,
  jag,
  left,
  right,
  seam,
  seamPath,
  flexibility,
  roughness,
}) {
  const count = torn.length;
  if (!count || jag.length !== count + 1) {
    throw new RangeError('Foil geometry requires a jag value for every seam vertex');
  }
  if (seamPath !== undefined && seamPath.length !== count + 1)
    throw new RangeError('seamPath must contain one sample per vertex');
  const profile = seamPath === undefined ? null : resolveFreeformPath(seamPath, seam);
  const top = [];
  const bottom = [];
  const curl = [];
  const edges = [];
  const folds = [];

  for (let i = 0; i <= count; i++) {
    const x = left + ((right - left) * i) / count;
    const cut = (i > 0 && torn[i - 1]) || (i < count && torn[i]);
    let neighbors = 0;
    for (let j = Math.max(0, i - 4); j < Math.min(count, i + 4); j++) {
      if (torn[j]) neighbors++;
    }
    const lift = cut ? (6 + neighbors * 2.7) * flexibility : 0;
    const y = (profile?.[i] ?? seam) + (cut ? jag[i] * roughness : 0);
    top.push([x, y - lift]);
    bottom.push([x, y + (cut ? 3 : 0)]);
    curl.push([x, y - lift - (cut ? (5 + neighbors * 0.8) * flexibility : 0)]);
  }

  // Each disconnected tear produces its own edge and closed underside polygon.
  for (let i = 0; i < count; ) {
    if (!torn[i]) {
      i++;
      continue;
    }
    let j = i;
    while (j < count && torn[j]) j++;
    edges.push(top.slice(i, j + 1));
    folds.push([...curl.slice(i, j + 1), ...top.slice(i, j + 1).reverse()]);
    i = j;
  }

  return {
    progress: torn.filter(Boolean).length / count,
    upper: [[left, 60], [right, 60], ...top.reverse()],
    lower: [...bottom, [right, 350], [left, 350]],
    edges,
    folds,
  };
}

/** The drawable strip leaves room for the existing foil curl and folded edge. */
export const freeformTearBounds = Object.freeze({ minY: 140, maxY: 275 });

/** Fill uncut gaps by interpolation; never alter recorded tear vertices. */
export function resolveFreeformPath(path, seam) {
  if (!Number.isFinite(seam) || path.some((y) => y !== null && !Number.isFinite(y))) {
    throw new TypeError('Freeform path requires finite coordinates or null samples');
  }
  const result = Array(path.length).fill(seam);
  let previous = -1;
  for (let i = 0; i < path.length; i++) {
    if (path[i] === null) continue;
    if (previous < 0) {
      result.fill(path[i], 0, i + 1);
    } else {
      for (let j = previous + 1; j <= i; j++) {
        const fraction = (j - previous) / (i - previous);
        result[j] = path[previous] + (path[i] - path[previous]) * fraction;
      }
    }
    previous = i;
  }
  if (previous >= 0) result.fill(path[previous], previous + 1);
  return result;
}

/** Clip one pointer segment to the material rectangle, in parameter space. */
function clipFreeformSegment(from, to, left, right) {
  const { minY, maxY } = freeformTearBounds;
  let start = 0;
  let end = 1;
  for (const [origin, delta, min, max] of [
    [from.x, to.x - from.x, left, right],
    [from.y, to.y - from.y, minY, maxY],
  ]) {
    if (delta === 0) {
      if (origin < min || origin > max) return null;
      continue;
    }
    const a = (min - origin) / delta;
    const b = (max - origin) / delta;
    start = Math.max(start, Math.min(a, b));
    end = Math.min(end, Math.max(a, b));
    if (end <= start) return null;
  }
  const point = (t) => ({
    x: from.x + (to.x - from.x) * t,
    y: from.y + (to.y - from.y) * t,
  });
  return [point(start), point(end)];
}

/**
 * Advance a bounded, single-valued tear profile. Horizontal coverage and resistance
 * retain the seam simulation's semantics. The first cut locks each shared vertex.
 */
export function traceFreeformTear({
  torn,
  effort,
  path,
  from,
  to,
  left,
  right,
  resistance = 1,
  bidirectional = true,
}) {
  if (
    !torn.length ||
    effort.length !== torn.length ||
    path.length !== torn.length + 1 ||
    ![from.x, from.y, to.x, to.y, left, right, resistance].every(Number.isFinite) ||
    right <= left ||
    resistance < 1
  ) {
    throw new RangeError('Invalid freeform tear input');
  }
  const empty = { newSegments: 0, distance: 0 };
  if (Math.abs(to.x - from.x) < 1e-8 || (!bidirectional && to.x < from.x)) return empty;
  const clipped = clipFreeformSegment(from, to, left, right);
  if (!clipped) return empty;
  const [a, b] = clipped;
  if (Math.abs(b.x - a.x) < 1e-8) return empty;
  const before = torn.slice();
  const newSegments = tearMaterial(torn, effort, a.x, b.x, left, right, resistance);
  const { minY, maxY } = freeformTearBounds;
  const width = (right - left) / torn.length;
  const sample = (i) => {
    const x = left + i * width;
    const y = a.y + ((x - a.x) / (b.x - a.x)) * (b.y - a.y);
    return Math.max(minY, Math.min(maxY, y));
  };
  for (let i = 0; i < torn.length; i++) {
    if (!before[i] && torn[i]) {
      if (path[i] === null) path[i] = sample(i);
      if (path[i + 1] === null) path[i + 1] = sample(i + 1);
    }
  }
  return { newSegments, distance: Math.hypot(b.x - a.x, b.y - a.y) };
}
