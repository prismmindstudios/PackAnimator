import test from 'node:test';
import assert from 'node:assert/strict';
import { integrateBody, Spring, Oscillator } from '../src/physics.js';
test('body integrates gravity, rotation and position', () => {
  const p = { x: 0, y: 0, vx: 10, vy: 0, spin: 20 };
  integrateBody(p, 0.1, 100);
  assert.deepEqual(p, { x: 1, y: 1, vx: 10, vy: 10, spin: 20, angle: 2 });
});
test('spring converges and resets', () => {
  const s = new Spring();
  s.target = 10;
  for (let i = 0; i < 180; i++) s.step(1 / 60);
  assert.ok(Math.abs(s.value - 10) < 0.001);
  s.reset();
  assert.equal(s.velocity, 0);
  assert.equal(s.value, 0);
});
test('oscillator is periodic', () => {
  const o = new Oscillator({ amplitude: 4, frequency: 1 });
  assert.ok(Math.abs(o.sample(0.25) - 4) < 1e-8);
  assert.ok(Math.abs(o.sample(1)) < 1e-8);
});
