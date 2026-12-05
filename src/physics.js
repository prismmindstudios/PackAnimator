import { getFrameScheduler } from './scheduler.js';
/** Renderer-independent physics, in seconds and arbitrary spatial units. */
export function integrateBody(body, dt, gravity = 0) {
  body.vy += gravity * dt;
  body.x += body.vx * dt;
  body.y += body.vy * dt;
  body.angle = (body.angle ?? 0) + (body.spin ?? 0) * dt;
  return body;
}
export class Spring {
  constructor(value = 0, { stiffness = 120, damping = 18 } = {}) {
    Object.assign(this, { value, velocity: 0, target: value, stiffness, damping });
  }
  step(dt) {
    for (let remaining = Math.min(Math.max(dt, 0), 0.25); remaining > 0; ) {
      const h = Math.min(remaining, 1 / 120);
      this.velocity +=
        (this.stiffness * (this.target - this.value) - this.damping * this.velocity) * h;
      this.value += this.velocity * h;
      remaining -= h;
    }
    return this.value;
  }
  reset(value = 0) {
    this.value = this.target = value;
    this.velocity = 0;
  }
}
export class Oscillator {
  constructor({ amplitude = 5, frequency = 0.6, phase = 0 } = {}) {
    Object.assign(this, { amplitude, frequency, phase });
  }
  sample(seconds) {
    return this.amplitude * Math.sin(2 * Math.PI * this.frequency * seconds + this.phase);
  }
}
export class FrameLoop {
  constructor(update, { scheduler = getFrameScheduler() } = {}) {
    this.update = update;
    this.scheduler = scheduler;
    this.frame = null;
    this.running = false;
    this.paused = false;
    this.stats = this.fresh();
  }
  fresh() {
    return { frames: 0, elapsed: 0, fps: 0, averageUpdateMs: 0 };
  }
  start() {
    if (this.running) return;
    this.running = true;
    this.paused = false;
    this.stats = this.fresh();
    this.last = this.scheduler.now();
    this.schedule();
  }
  schedule() {
    if (!this.running || this.paused || this.frame !== null) return;
    this.frame = this.scheduler.request((now) => {
      this.frame = null;
      if (!this.running || this.paused) return;
      const raw = Math.max(0, (now - this.last) / 1000);
      this.last = now;
      const stats = this.stats;
      const begin = performance.now();
      stats.elapsed += raw;
      this.update(Math.min(0.05, raw), stats.elapsed);
      if (this.stats !== stats) return;
      stats.frames++;
      stats.fps = stats.elapsed > 0 ? stats.frames / stats.elapsed : 0;
      stats.averageUpdateMs += (performance.now() - begin - stats.averageUpdateMs) / stats.frames;
      this.schedule();
    });
  }
  pause() {
    if (!this.running || this.paused) return;
    this.paused = true;
    if (this.frame !== null) this.scheduler.cancel(this.frame);
    this.frame = null;
  }
  resume() {
    if (!this.running || !this.paused) return;
    this.paused = false;
    this.last = this.scheduler.now();
    this.schedule();
  }
  stop() {
    this.running = false;
    this.paused = false;
    if (this.frame !== null) this.scheduler.cancel(this.frame);
    this.frame = null;
  }
}
