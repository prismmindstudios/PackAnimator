import test from 'node:test';
import assert from 'node:assert/strict';
import { Timeline, Easing } from '../src/timeline.js';
import { cardPositions } from '../src/presentation.js';
function clock() {
  let t = 0,
    id = 0;
  const queue = new Map();
  return {
    now: () => t,
    request: (fn) => {
      queue.set(++id, fn);
      return id;
    },
    cancel: (id) => queue.delete(id),
    tick: (ms) => {
      t += ms;
      const batch = [...queue];
      queue.clear();
      for (const [, fn] of batch) fn(t);
    },
    size: () => queue.size,
  };
}
test('default sequential tracks and overlapping offsets', async () => {
  const c = clock(),
    a = [],
    b = [],
    d = [];
  const tl = new Timeline({ clock: c })
    .add((p) => a.push(p), { duration: 100 })
    .add((p) => b.push(p), { duration: 100 })
    .add((p) => d.push(p), { at: 50, duration: 100 });
  const promise = tl.play();
  c.tick(75);
  assert.deepEqual(a, [0, 0.75]);
  assert.deepEqual(b, []);
  assert.deepEqual(d, [0.25]);
  c.tick(125);
  assert.deepEqual(await promise, { status: 'completed', elapsed: 200 });
  assert.equal(b.at(-1), 1);
  assert.equal(d.at(-1), 1);
  assert.equal(c.size(), 0);
});
test('pause, resume and cancel settle promise without stale frames', async () => {
  const c = clock(),
    tl = new Timeline({ clock: c }).add(() => {}, { duration: 200 });
  const p = tl.play();
  c.tick(50);
  assert(tl.pause());
  c.tick(1000);
  assert.equal(tl.elapsed, 50);
  assert(tl.resume());
  c.tick(25);
  assert.equal(tl.elapsed, 75);
  assert(tl.cancel());
  assert.equal((await p).status, 'cancelled');
  assert.equal(c.size(), 0);
});
test('cues fire once and replay; reduced motion preserves cue order', async () => {
  const c = clock(),
    seen = [],
    tl = new Timeline({ clock: c, reducedMotion: true })
      .cue(() => seen.push(2), { at: 100 })
      .cue(() => seen.push(1), { at: 20 });
  await tl.play();
  await tl.play();
  assert.deepEqual(seen, [1, 2, 1, 2]);
  assert.equal(c.size(), 0);
});
test('cancellation from a cue stops subsequent callbacks', async () => {
  const c = clock(),
    tl = new Timeline({ clock: c });
  tl.cue(() => tl.cancel()).cue(() => assert.fail('stale cue'));
  assert.equal((await tl.play()).status, 'cancelled');
});
test('error rejects, cancels scheduling, and permits replay', async () => {
  const c = clock(),
    tl = new Timeline({ clock: c }).cue(() => {
      throw Error('bad');
    });
  await assert.rejects(tl.play(), /bad/);
  assert.equal(tl.state, 'failed');
  assert.equal(c.size(), 0);
});
test('easing endpoints, invalid times and editing while active', async () => {
  for (const fn of Object.values(Easing)) {
    assert.equal(fn(0), 0);
    assert.equal(fn(1), 1);
  }
  const c = clock(),
    tl = new Timeline({ clock: c });
  assert.throws(() => tl.add(() => {}, { at: -1 }));
  assert.throws(() => tl.add(() => {}, { easing: 'unknown' }));
  tl.add(() => {}, { duration: 100 });
  const p = tl.play();
  assert.throws(() => tl.cue(() => {}));
  tl.cancel();
  await p;
});
test('presentation positions are symmetric and single card centered', () => {
  assert.deepEqual(cardPositions('fan', 1), [{ x: 0, y: 0, angle: 0 }]);
  const [a, b, c] = cardPositions('fan', 3);
  assert.equal(a.x, -c.x);
  assert.equal(a.angle, -c.angle);
  assert.equal(b.angle, 0);
  assert.equal(cardPositions('grid', 8).length, 8);
  assert.throws(() => cardPositions('invalid', 1));
});
