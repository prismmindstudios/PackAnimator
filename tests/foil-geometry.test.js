import test from 'node:test';
import assert from 'node:assert/strict';
import { computeFoilGeometry } from 'packanimator/geometry';

const base = {
  left: 88,
  right: 292,
  seam: 126,
  flexibility: 1,
  roughness: 1,
};

function geometry(torn, overrides = {}) {
  return computeFoilGeometry({ ...base, torn, jag: Array(torn.length + 1).fill(0), ...overrides });
}

test('intact foil produces closed upper and lower polygon boundaries', () => {
  const frame = geometry([false, false]);
  assert.equal(frame.progress, 0);
  assert.deepEqual(frame.upper, [
    [88, 60],
    [292, 60],
    [292, 126],
    [190, 126],
    [88, 126],
  ]);
  assert.deepEqual(frame.lower, [
    [88, 126],
    [190, 126],
    [292, 126],
    [292, 350],
    [88, 350],
  ]);
  assert.deepEqual(frame.edges, []);
  assert.deepEqual(frame.folds, []);
});

test('disconnected tears preserve independent edges and underside polygons', () => {
  const frame = geometry([true, false, false, true]);
  assert.equal(frame.progress, 0.5);
  assert.equal(frame.edges.length, 2);
  assert.equal(frame.folds.length, 2);
  assert.deepEqual(
    frame.edges.map((edge) => edge.map(([x]) => x)),
    [
      [88, 139],
      [241, 292],
    ]
  );
  assert.equal(frame.folds[0].length, 4);
  assert.equal(frame.folds[1].length, 4);
});

test('material flexibility and roughness retain the original deformation formula', () => {
  const frame = geometry([true, false], { flexibility: 2, roughness: 3, jag: [2, 1, 4] });
  assert.deepEqual(frame.edges[0][0], [88, 132 - (6 + 2.7) * 2]);
  assert.deepEqual(frame.lower[0], [88, 135]);
  assert.deepEqual(frame.lower[2], [292, 126]);
  assert.deepEqual(frame.folds[0][0], [88, 132 - (6 + 2.7) * 2 - (5 + 0.8) * 2]);
});

test('snapshots do not mutate or retain references to simulation inputs', () => {
  const torn = [true, false];
  const jag = [0, 1, 2];
  const first = geometry(torn, { jag });
  const second = geometry(torn, { jag });
  first.upper[0][0] = -1000;
  first.edges[0][0][1] = -1000;
  assert.deepEqual(second, geometry(torn, { jag }));
  assert.deepEqual(torn, [true, false]);
  assert.deepEqual(jag, [0, 1, 2]);
  assert.throws(() => geometry(torn, { jag: [] }), RangeError);
});
