/** Renderer-independent optical and cut-edge appearance. Never changes tear topology. */
const finishPresets = Object.freeze({
  foil: Object.freeze({ curl: 0.85, crease: 0.8, holographic: 0.7 }),
  paper: Object.freeze({ curl: 0.5, crease: 0.75, holographic: 0 }),
  plastic: Object.freeze({ curl: 0.95, crease: 0.35, holographic: 0.12 }),
  cardboard: Object.freeze({ curl: 0.2, crease: 0.5, holographic: 0 }),
});

function surfaceUnit(value, name) {
  if (!Number.isFinite(value) || value < 0 || value > 1)
    throw new RangeError(`${name} must be between 0 and 1`);
  return value;
}

export function resolveSurfaceAppearance(material) {
  const overrides = material.appearance;
  if (overrides === false) {
    return { enabled: false, curl: 0, crease: 0, holographic: 0, reflectivity: 0, roughness: 0 };
  }
  if (
    overrides !== undefined &&
    (!overrides || typeof overrides !== 'object' || Array.isArray(overrides))
  )
    throw new TypeError('appearance must be false or an object');
  const base = finishPresets[material.preset] ?? finishPresets.foil;
  const result = { ...base, ...overrides };
  for (const key of ['curl', 'crease', 'holographic']) surfaceUnit(result[key], key);
  return {
    enabled: true,
    curl: result.curl * Math.min(1, material.flexibility / 1.5),
    crease: result.crease,
    holographic: result.holographic,
    reflectivity: material.reflectivity,
    roughness: material.roughness,
  };
}

/** Compute a pointer-dependent spectral band in the material's coordinate space. */
export function computeSurfaceLighting(bounds, appearance, pointer = null) {
  const cx = (bounds.left + bounds.right) / 2;
  const cy = (bounds.top + bounds.bottom) / 2;
  const halfWidth = (bounds.right - bounds.left) / 2;
  const halfHeight = (bounds.bottom - bounds.top) / 2;
  const clamp = (value) => Math.max(-1, Math.min(1, value));
  const nx = pointer && Number.isFinite(pointer.x) ? clamp((pointer.x - cx) / halfWidth) : 0;
  const ny = pointer && Number.isFinite(pointer.y) ? clamp((pointer.y - cy) / halfHeight) : 0;
  const angle = Math.PI / 4 + nx * 0.9 - ny * 0.45;
  const radius = Math.hypot(halfWidth, halfHeight) * 0.95;
  const x = cx + nx * halfWidth * 0.48;
  const y = cy + ny * halfHeight * 0.48;
  const dx = Math.cos(angle) * radius;
  const dy = Math.sin(angle) * radius;
  const spectralOpacity = appearance.enabled
    ? appearance.holographic * appearance.reflectivity * 0.36
    : 0;
  return { x1: x - dx, y1: y - dy, x2: x + dx, y2: y + dy, spectralOpacity };
}

/** Deterministic two-sided fold strips and crease ridges alongside existing mesh edges. */
export function computeCutDeformation(edges, appearance) {
  const folds = [];
  const shadows = [];
  const creases = [];
  if (!appearance.enabled) return { folds, shadows, creases };
  for (const edge of edges) {
    for (let i = 1; i < edge.length; i++) {
      let a = edge[i - 1];
      let b = edge[i];
      // Canonicalize the orientation so reverse traversal produces identical shading.
      if (a[0] > b[0] || (a[0] === b[0] && a[1] > b[1])) [a, b] = [b, a];
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const length = Math.hypot(dx, dy);
      if (!(length > 0)) continue;
      const nx = -dy / length;
      const ny = dx / length;
      const variance = 0.8 + 0.2 * Math.sin(a[0] * 0.37 + a[1] * 0.21);
      const width = 2 + appearance.curl * (5 + appearance.roughness * 2) * variance;
      const offset = (point, distance) => [point[0] + nx * distance, point[1] + ny * distance];
      if (appearance.curl > 0) {
        folds.push([[...a], [...b], offset(b, width), offset(a, width)]);
        shadows.push([[...a], [...b], offset(b, -width * 1.15), offset(a, -width * 1.15)]);
      }
      if (appearance.crease > 0) {
        const ridge = width + 1.5 + appearance.roughness;
        creases.push([offset(a, ridge), offset(b, ridge * variance)]);
        creases.push([offset(a, -ridge * variance), offset(b, -ridge)]);
      }
    }
  }
  return { folds, shadows, creases };
}
