import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  HoverEffect,
  GlowEffect,
  TiltEffect,
  HolographicEffect,
  ParticleEffect,
} from '../src/effects.js';
const context = { dt: 1 / 60, elapsed: 0.5, pointer: { x: 1, y: 0 }, reduced: false };
const frame = () => ({ x: 0, y: 0, rx: 0, ry: 0, particles: [] });
test('hover shares oscillator and respects reduced motion', () => {
  const h = new HoverEffect({ amplitude: 6, frequency: 0.5, direction: 'horizontal' }),
    f = frame();
  h.update(context, f);
  assert.equal(f.x, 6);
  assert.equal(f.y, 0);
  const r = frame();
  h.update({ ...context, reduced: true }, r);
  assert.equal(r.x, 0);
});
test('glow and holographic compose independent channels', () => {
  const f = frame();
  new GlowEffect({ color: '#123456', intensity: 0.5, pulse: false }).update(context, f);
  new HolographicEffect({ intensity: 0.6 }).update(context, f);
  assert.equal(f.glow, 0.5);
  assert.equal(f.glowColor, '#123456');
  assert.equal(f.shine, 0.6);
  assert.equal(f.hx, 100);
  assert.equal(f.hy, 0);
});
test('spring settles toward target and resets', () => {
  const tilt = new TiltEffect();
  let f;
  for (let i = 0; i < 180; i++) {
    f = frame();
    tilt.update(context, f);
  }
  assert.ok(Math.abs(f.rx - 10) < 0.001);
  assert.ok(Math.abs(f.ry - 12) < 0.001);
  tilt.reset();
  assert.equal(tilt.x.value, 0);
});
test('particles bounded and suppressed by reduced motion', () => {
  const p = new ParticleEffect({ count: 100 });
  const f = frame();
  p.update(context, f);
  assert.equal(f.particles.length, 40);
  assert.ok(f.particles.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y)));
  const r = frame();
  p.update({ ...context, reduced: true }, r);
  assert.equal(r.particles.length, 0);
});
