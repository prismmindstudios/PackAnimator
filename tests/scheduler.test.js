import test from 'node:test';
import assert from 'node:assert/strict';
import { FrameScheduler } from '../src/scheduler.js';
import { FrameLoop } from '../src/physics.js';
import { FrameDiagnostics } from '../src/diagnostics.js';
function rig() {
  let time = 0,
    next = 0;
  const pending = new Map();
  const clock = {
    now: () => time,
    request(fn) {
      pending.set(++next, fn);
      return next;
    },
    cancel(id) {
      pending.delete(id);
    },
  };
  const scheduler = new FrameScheduler({ clock });
  return {
    scheduler,
    pending,
    advance(ms) {
      time += ms;
      const tasks = [...pending.values()];
      pending.clear();
      tasks.forEach((fn) => fn(time));
    },
    elapse(ms) {
      time += ms;
    },
  };
}
test('scheduler multiplexes callbacks and defers newly queued work to next frame', () => {
  const r = rig(),
    seen = [];
  r.scheduler.request((t) => {
    seen.push(t);
    r.scheduler.request((t) => seen.push(t));
  });
  r.scheduler.request((t) => seen.push(t));
  assert.equal(r.pending.size, 1);
  r.advance(16);
  assert.deepEqual(seen, [16, 16]);
  assert.equal(r.pending.size, 1);
  r.advance(16);
  assert.deepEqual(seen, [16, 16, 32]);
  assert.equal(r.scheduler.metrics.nativeFrames, 2);
  assert.equal(r.pending.size, 0);
});
test('cancellation during dispatch skips later callback and idle cancels native frame', () => {
  const r = rig();
  let second;
  let calls = 0;
  r.scheduler.request(() => r.scheduler.cancel(second));
  second = r.scheduler.request(() => calls++);
  r.advance(16);
  assert.equal(calls, 0);
  const id = r.scheduler.request(() => calls++);
  r.scheduler.cancel(id);
  assert.equal(r.pending.size, 0);
});
test('hidden time is excluded from logical clock', () => {
  const r = rig();
  let seen;
  r.scheduler.request((t) => (seen = t));
  r.scheduler.setHidden(true);
  assert.equal(r.pending.size, 0);
  r.elapse(2000);
  assert.equal(r.scheduler.now(), 0);
  r.scheduler.setHidden(false);
  r.advance(16);
  assert.equal(seen, 16);
});
test('frame loops share one native request, pause preserves phase, stop cleans up', () => {
  const r = rig(),
    a = [],
    b = [];
  const one = new FrameLoop((dt, t) => a.push(t), { scheduler: r.scheduler }),
    two = new FrameLoop((dt, t) => b.push(t), { scheduler: r.scheduler });
  one.start();
  two.start();
  assert.equal(r.pending.size, 1);
  r.advance(20);
  one.pause();
  r.advance(100);
  one.resume();
  r.advance(20);
  assert.equal(a.length, 2);
  assert.ok(Math.abs(a[1] - 0.04) < 1e-8);
  assert.equal(b.length, 3);
  one.stop();
  two.stop();
  assert.equal(r.pending.size, 0);
});
test('diagnostics estimate missed slots, percentiles and bound samples', () => {
  const d = new FrameDiagnostics({ capacity: 3, refreshHz: 60 });
  [0, 16.7, 33.4, 66.8, 83.5].forEach((t) => d.frame(t));
  d.gesture(5);
  d.gesture(9);
  const s = d.snapshot();
  assert.equal(s.count, 3);
  assert.equal(s.estimatedMissed, 1);
  assert.equal(s.gestureP95Ms, 9);
  assert.equal(
    s.histogram.reduce((a, b) => a + b, 0),
    3
  );
  d.discontinuity();
  d.frame(5000);
  assert.equal(d.snapshot().count, 3);
  d.reset();
  assert.equal(d.snapshot().fps, null);
});
test('destroy removes queued work', () => {
  const r = rig();
  r.scheduler.request(() => assert.fail());
  r.scheduler.destroy();
  assert.equal(r.pending.size, 0);
  assert.equal(r.scheduler.pending, 0);
  assert.throws(() => r.scheduler.request(() => {}));
});
