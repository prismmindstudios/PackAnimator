import test from 'node:test';
import assert from 'node:assert/strict';
import { SurfaceTear, surfaceTearBounds } from '../src/surface-tear.js';

const point = (x, y) => ({ x, y });
const cut = (surface, x1, y1, x2, y2) => surface.trace(point(x1, y1), point(x2, y2));
const edgeKeys = (surface) =>
  surface
    .snapshot()
    .edges.map((edge) => JSON.stringify(edge))
    .sort();
const assertConservation = (surface) => {
  const snapshot = surface.snapshot();
  assert.equal(
    snapshot.regions.reduce((sum, r) => sum + r.cells, 0),
    surface.columns * surface.rows
  );
  const area = snapshot.regions
    .flatMap((r) => r.polygons)
    .reduce((sum, polygon) => {
      return sum + (polygon[1][0] - polygon[0][0]) * (polygon[2][1] - polygon[1][1]);
    }, 0);
  assert.ok(Math.abs(area - 204 * 290) < 1e-6);
};

test('vertical edge-to-edge cuts partition the entire foil without a horizontal swipe', () => {
  const surface = new SurfaceTear();
  assert.equal(cut(surface, 190, 60, 190, 350).newSegments, surface.rows);
  const frame = surface.snapshot();
  assert.equal(frame.regions.length, 2);
  assert.equal(frame.detachedFraction, 0.5);
  assert.equal(frame.progress, 1);
  assert.ok(frame.separated);
  assertConservation(surface);
});

test('horizontal cuts near both ends of the wrapper are no longer confined to a strip', () => {
  for (const y of [80, 330]) {
    const surface = new SurfaceTear();
    assert.equal(cut(surface, 88, y, 292, y).newSegments, surface.columns);
    assert.equal(surface.snapshot().regions.length, 2);
    assert.ok(surface.separated);
    assertConservation(surface);
  }
});

test('disconnected cuts at the same horizontal coordinates stay independent', () => {
  const surface = new SurfaceTear();
  cut(surface, 115, 90, 270, 90);
  const first = edgeKeys(surface);
  cut(surface, 115, 320, 270, 320);
  assert.ok(edgeKeys(surface).length > first.length);
  assert.ok(first.every((edge) => edgeKeys(surface).includes(edge)));
  assert.equal(surface.snapshot().regions.length, 1);
  assert.ok(surface.progress < 1);
  assert.equal(surface.separated, false);
});

test('joining independent strokes can detach two material regions', () => {
  const surface = new SurfaceTear();
  cut(surface, 190, 60, 190, 160);
  cut(surface, 190, 350, 190, 250);
  assert.equal(surface.snapshot().regions.length, 1);
  assert.equal(surface.separated, false);
  cut(surface, 190, 160, 190, 250);
  assert.equal(surface.snapshot().regions.length, 2);
  assert.equal(surface.separated, true);
  assertConservation(surface);
});

test('an interior closed loop detaches a region and polygon unions conserve area', () => {
  const surface = new SurfaceTear();
  const points = [
    [120, 120],
    [240, 120],
    [240, 260],
    [120, 260],
    [120, 120],
  ];
  for (let i = 1; i < points.length; i++) cut(surface, ...points[i - 1], ...points[i]);
  assert.equal(surface.snapshot().regions.length, 2);
  assert.ok(surface.detachedFraction > 0.2);
  assert.ok(surface.separated);
  assertConservation(surface);
});

test('diagonal gestures have the same discrete edges when subdivided or reversed', () => {
  const whole = new SurfaceTear();
  const split = new SurfaceTear();
  cut(whole, 88, 90, 292, 310);
  for (let i = 0; i < 20; i++) {
    const at = (t) => point(88 + 204 * t, 90 + 220 * t);
    split.trace(at(i / 20), at((i + 1) / 20));
  }
  assert.deepEqual(edgeKeys(whole), edgeKeys(split));
  assert.equal(cut(whole, 292, 310, 88, 90).newSegments, 0);
  assert.equal(whole.separated, true);
});

test('clipping rejects out-of-material, stationary and perimeter-only movement', () => {
  const surface = new SurfaceTear();
  assert.equal(cut(surface, 1, 1, 500, 1).distance, 0);
  assert.equal(cut(surface, 88, 60, 292, 60).newSegments, 0);
  assert.equal(cut(surface, 190, 180, 190, 180).newSegments, 0);
  assert.equal(surface.progress, 0);
  const result = cut(surface, 190, 0, 190, 500);
  assert.equal(result.distance, 290);
  assert.equal(surface.separated, true);
  for (const edge of surface.snapshot().edges)
    for (const [x, y] of edge) {
      assert.ok(x >= surfaceTearBounds.left && x <= surfaceTearBounds.right);
      assert.ok(y >= surfaceTearBounds.top && y <= surfaceTearBounds.bottom);
    }
});

test('resistant surfaces require repeated edge traversals and already cut edges stay silent', () => {
  const surface = new SurfaceTear({ resistance: 1.5 });
  assert.equal(cut(surface, 190, 60, 190, 350).newSegments, 0);
  assert.ok(surface.hasEffort);
  assert.equal(surface.progress, 0);
  assert.equal(cut(surface, 190, 350, 190, 60).newSegments, surface.rows);
  assert.equal(surface.separated, true);
  assert.equal(cut(surface, 190, 60, 190, 350).newSegments, 0);
});

test('tiny detached scraps do not reveal the pack, even after long disconnected cuts', () => {
  const surface = new SurfaceTear();
  cut(surface, 88, 80, 108, 80);
  cut(surface, 108, 80, 108, 60);
  assert.equal(surface.snapshot().regions.length, 2);
  assert.ok(surface.detachedFraction < 0.05);
  for (const y of [120, 160, 200, 240, 280, 320]) cut(surface, 120, y, 260, y);
  assert.equal(surface.separated, false);
  assert.ok(surface.progress < 1);
});

test('snapshots are independent, reset clears topology, and maximum resolution is bounded', () => {
  const surface = new SurfaceTear({ segments: 200 });
  assert.equal(surface.columns, 96);
  cut(surface, 190, 60, 190, 350);
  const snapshot = surface.snapshot();
  snapshot.edges[0][0][0] = -1;
  snapshot.regions[0].polygons[0][0][0] = -1;
  snapshot.regions[0].centroid[0] = -1;
  snapshot.bounds.left = -1;
  const fresh = surface.snapshot();
  assert.notEqual(fresh.edges[0][0][0], -1);
  assert.notEqual(fresh.regions[0].polygons[0][0][0], -1);
  assert.notEqual(fresh.regions[0].centroid[0], -1);
  assert.equal(fresh.bounds.left, 88);
  surface.reset();
  assert.equal(surface.progress, 0);
  assert.equal(surface.snapshot().regions.length, 1);
  assert.equal(surface.snapshot().edges.length, 0);
  assert.equal(surface.hasEffort, false);
  assert.throws(() => new SurfaceTear({ segments: 0 }), RangeError);
  assert.throws(() => new SurfaceTear({ resistance: 4 }), RangeError);
  assert.throws(() => cut(surface, NaN, 100, 190, 150), TypeError);
});
