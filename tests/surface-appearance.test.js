import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveMaterial } from '../src/materials.js';
import { SurfaceTear, surfaceTearBounds } from '../src/surface-tear.js';
import {
  computeCutDeformation,
  computeSurfaceLighting,
  resolveSurfaceAppearance,
} from '../src/surface-appearance.js';

const finish = (preset) => resolveSurfaceAppearance(resolveMaterial(preset));

test('metallic foil is iridescent while paper and cardboard are matte by default', () => {
  assert.ok(finish('foil').holographic > finish('plastic').holographic);
  assert.equal(finish('paper').holographic, 0);
  assert.equal(finish('cardboard').holographic, 0);
  assert.ok(finish('foil').curl > finish('cardboard').curl);
});

test('appearance overrides are independent and validated when resolving materials', () => {
  const options = { curl: 0.4, crease: 0, holographic: 1 };
  const material = resolveMaterial({ preset: 'foil', appearance: options });
  options.curl = 0;
  const resolved = resolveSurfaceAppearance(material);
  assert.equal(resolved.curl, 0.4 / 1.5);
  assert.equal(resolved.crease, 0);
  assert.equal(resolved.holographic, 1);
  for (const appearance of [
    null,
    true,
    [],
    { curl: -1 },
    { crease: Infinity },
    { holographic: 1.1 },
  ]) {
    assert.throws(() => resolveMaterial({ appearance }));
  }
});

test('disabled and matte finishes contribute no spectral opacity', () => {
  const disabled = resolveSurfaceAppearance(resolveMaterial({ appearance: false }));
  assert.equal(disabled.enabled, false);
  assert.equal(computeSurfaceLighting(surfaceTearBounds, disabled).spectralOpacity, 0);
  assert.equal(computeSurfaceLighting(surfaceTearBounds, finish('paper')).spectralOpacity, 0);
  assert.deepEqual(
    computeCutDeformation(
      [
        [
          [100, 100],
          [110, 100],
        ],
      ],
      disabled
    ),
    {
      folds: [],
      shadows: [],
      creases: [],
    }
  );
});

test('spectral lighting follows the pointer and remains bounded outside the material', () => {
  const a = finish('foil');
  const left = computeSurfaceLighting(surfaceTearBounds, a, { x: 88, y: 60 });
  const right = computeSurfaceLighting(surfaceTearBounds, a, { x: 292, y: 350 });
  assert.notDeepEqual(left, right);
  assert.ok(left.spectralOpacity > 0 && left.spectralOpacity <= 0.36);
  assert.deepEqual(left, computeSurfaceLighting(surfaceTearBounds, a, { x: -1000, y: -1000 }));
  assert.ok(Object.values(right).every(Number.isFinite));
});

test('cut-edge deformation is deterministic, orientation-independent and detached from inputs', () => {
  const edges = [
    [
      [100, 100],
      [110, 100],
    ],
    [
      [110, 100],
      [110, 120],
    ],
  ];
  const input = structuredClone(edges);
  const a = finish('foil');
  const result = computeCutDeformation(edges, a);
  assert.equal(result.folds.length, 2);
  assert.equal(result.shadows.length, 2);
  assert.equal(result.creases.length, 4);
  assert.deepEqual(
    result,
    computeCutDeformation(
      edges.map((edge) => edge.slice().reverse()),
      a
    )
  );
  assert.deepEqual(edges, input);
  result.folds[0][0][0] = 0;
  assert.deepEqual(edges, input);
});

test('zero curl and crease settings remove only the corresponding optical geometry', () => {
  const appearance = resolveSurfaceAppearance(
    resolveMaterial({ appearance: { curl: 0, crease: 0 } })
  );
  assert.deepEqual(
    computeCutDeformation(
      [
        [
          [100, 100],
          [100, 120],
        ],
      ],
      appearance
    ),
    {
      folds: [],
      shadows: [],
      creases: [],
    }
  );
  assert.ok(computeSurfaceLighting(surfaceTearBounds, appearance).spectralOpacity > 0);
});

test('rendering deformation cannot alter the tear graph or material separation', () => {
  const surface = new SurfaceTear();
  surface.trace({ x: 190, y: 60 }, { x: 190, y: 350 });
  const before = surface.snapshot();
  const appearance = finish('foil');
  const result = computeCutDeformation(before.edges, appearance);
  assert.ok(result.folds.length > 0);
  assert.equal(before.regions.length, 2);
  assert.deepEqual(surface.snapshot(), before);
});
