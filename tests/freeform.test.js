import test from 'node:test';
import assert from 'node:assert/strict';
import { computeFoilGeometry, resolveFreeformPath, traceFreeformTear } from '../src/index.js';

function setup(count = 8) {
  return {
    torn: Array(count).fill(false),
    effort: Array(count).fill(0),
    path: Array(count + 1).fill(null),
    left: 88,
    right: 292,
  };
}

function trace(state, x1, y1, x2, y2, options = {}) {
  return traceFreeformTear({
    ...state,
    from: { x: x1, y: y1 },
    to: { x: x2, y: y2 },
    ...options,
  });
}

test('a diagonal sweep records a sloped material path', () => {
  const state = setup();
  const result = trace(state, 88, 155, 292, 255);
  assert.equal(result.newSegments, 8);
  assert.ok(result.distance > 204);
  assert.deepEqual(state.path, [155, 167.5, 180, 192.5, 205, 217.5, 230, 242.5, 255]);
});

test('reversing over existing cuts does not replace the recorded path', () => {
  const state = setup();
  trace(state, 88, 150, 190, 190);
  const original = state.path.slice();
  assert.equal(trace(state, 190, 250, 88, 250).newSegments, 0);
  assert.deepEqual(state.path, original);
  assert.equal(trace(state, 190, 190, 292, 240).newSegments, 4);
  assert.equal(state.path[4], original[4]);
});

test('clipping rejects vertical, out-of-strip and forbidden reverse motion', () => {
  const state = setup();
  assert.equal(trace(state, 180, 150, 180, 260).newSegments, 0);
  assert.equal(trace(state, 88, 80, 292, 80).newSegments, 0);
  assert.equal(trace(state, 292, 200, 88, 200, { bidirectional: false }).newSegments, 0);
  assert.equal(trace(state, 30, 200, 350, 200).newSegments, 8);
  assert.ok(state.path.every((y) => y === 200));
});

test('a gesture crossing the strip is clipped to its valid portion', () => {
  const state = setup();
  trace(state, 88, 80, 292, 200);
  assert.deepEqual(state.torn, [false, false, false, false, true, true, true, true]);
  assert.equal(state.path[4], 140);
  assert.equal(state.path[8], 200);
});

test('straight-line results survive pointer event subdivision', () => {
  const whole = setup();
  const split = setup();
  trace(whole, 88, 155, 292, 255);
  trace(split, 88, 155, 139, 180);
  trace(split, 139, 180, 215.5, 217.5);
  trace(split, 215.5, 217.5, 292, 255);
  assert.deepEqual(split.torn, whole.torn);
  assert.deepEqual(split.path, whole.path);
});

test('resistant material accumulates effort before locking the path', () => {
  const state = setup();
  assert.equal(trace(state, 88, 180, 292, 200, { resistance: 1.5 }).newSegments, 0);
  assert.ok(state.path.every((y) => y === null));
  assert.equal(trace(state, 292, 200, 88, 180, { resistance: 1.5 }).newSegments, 8);
  assert.ok(state.path.every(Number.isFinite));
});

test('geometry interpolates intact gaps without mutating the path', () => {
  const path = [null, 150, null, 210, null];
  assert.deepEqual(resolveFreeformPath(path, 126), [150, 150, 180, 210, 210]);
  const frame = computeFoilGeometry({
    torn: [true, false, false, true],
    jag: [0, 0, 0, 0, 0],
    left: 88,
    right: 292,
    seam: 126,
    seamPath: path,
    flexibility: 0,
    roughness: 0,
  });
  assert.equal(frame.edges.length, 2);
  assert.equal(frame.edges[0][0][1], 150);
  assert.equal(frame.edges[1][0][1], 210);
  assert.deepEqual(path, [null, 150, null, 210, null]);
  assert.throws(() => resolveFreeformPath([NaN], 126), TypeError);
});
