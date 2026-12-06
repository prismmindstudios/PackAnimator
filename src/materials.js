import { resolveSurfaceAppearance } from './surface-appearance.js';

/** Artistic material presets, not measured physical constants. */
const presets = {
  foil: {
    resistance: 1,
    flexibility: 1,
    reflectivity: 1,
    roughness: 1,
    audio: { highpass: 420, lowpass: 7500, brightness: 1800, texture: 0.55 },
  },
  paper: {
    resistance: 1.2,
    flexibility: 0.7,
    reflectivity: 0.12,
    roughness: 1.4,
    audio: { highpass: 220, lowpass: 3700, brightness: 1000, texture: 0.7 },
  },
  plastic: {
    resistance: 1.4,
    flexibility: 1.35,
    reflectivity: 0.65,
    roughness: 0.55,
    audio: { highpass: 600, lowpass: 8200, brightness: 2200, texture: 0.4 },
  },
  cardboard: {
    resistance: 1.8,
    flexibility: 0.35,
    reflectivity: 0.05,
    roughness: 1.7,
    audio: { highpass: 160, lowpass: 2500, brightness: 650, texture: 0.8 },
  },
};
export const materialPresets = Object.freeze(
  Object.fromEntries(
    Object.entries(presets).map(([name, p]) => [
      name,
      Object.freeze({ ...p, audio: Object.freeze(p.audio) }),
    ])
  )
);
const bounded = (value, min, max, name) => {
  if (!Number.isFinite(value) || value < min || value > max)
    throw new RangeError(`${name} must be between ${min} and ${max}`);
  return value;
};
export function resolveMaterial(input = 'foil') {
  const options = typeof input === 'string' ? { preset: input } : input;
  if (!options || typeof options !== 'object') throw new TypeError('Invalid material');
  const preset = options.preset ?? 'foil';
  if (!Object.hasOwn(materialPresets, preset)) throw new RangeError('Unknown material preset');
  const base = materialPresets[preset],
    p = { ...base, ...options, preset, audio: { ...base.audio, ...options.audio } };
  for (const [key, min, max] of [
    ['resistance', 1, 3],
    ['flexibility', 0, 1.5],
    ['reflectivity', 0, 1],
    ['roughness', 0, 2],
  ])
    bounded(p[key], min, max, key);
  for (const [key, min, max] of [
    ['highpass', 60, 1800],
    ['lowpass', 2000, 12000],
    ['brightness', 0, 4000],
    ['texture', 0, 1],
  ])
    bounded(p.audio[key], min, max, key);
  resolveSurfaceAppearance(p);
  if (p.appearance && typeof p.appearance === 'object') p.appearance = { ...p.appearance };
  return p;
}
/** Add normalized traversal distance; legacy foil tears immediately on contact. */
export function tearMaterial(torn, effort, a, b, left, right, resistance = 1) {
  if (!torn.length || a === b) return 0;
  const width = (right - left) / torn.length,
    start = Math.max(left, Math.min(a, b)),
    end = Math.min(right, Math.max(a, b));
  if (end <= start) return 0;
  let count = 0;
  for (
    let i = Math.max(0, Math.floor((start - left) / width));
    i < Math.min(torn.length, Math.ceil((end - left) / width));
    i++
  ) {
    if (torn[i]) continue;
    const overlap = Math.max(
      0,
      Math.min(end, left + (i + 1) * width) - Math.max(start, left + i * width)
    );
    if (overlap <= 0) continue;
    effort[i] += overlap / width;
    if (resistance === 1 || effort[i] + 1e-8 >= resistance) {
      torn[i] = true;
      count++;
    }
  }
  return count;
}
