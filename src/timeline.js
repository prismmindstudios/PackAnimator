import { getFrameScheduler } from './scheduler.js';
/** Renderer-independent timeline. All times are milliseconds. Tracks should be pure render callbacks. */
export const Easing = Object.freeze({
  linear: (t) => t,
  easeInQuad: (t) => t * t,
  easeOutQuad: (t) => t * (2 - t),
  easeInOutCubic: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  easeOutCubic: (t) => 1 - Math.pow(1 - t, 3),
});
export class Timeline {
  constructor({ reducedMotion = false, clock } = {}) {
    this.reducedMotion = reducedMotion;
    this.clock = clock ?? getFrameScheduler();
    this.tracks = [];
    this.duration = 0;
    this.elapsed = 0;
    this.state = 'idle';
    this.frame = null;
    this.run = null;
  }
  add(update, { at = this.duration, duration = 0, easing = 'linear' } = {}) {
    if (this.run) throw Error('Cannot edit an active timeline');
    if (
      typeof update !== 'function' ||
      ![at, duration, at + duration].every((v) => Number.isFinite(v) && v >= 0)
    )
      throw new TypeError('Invalid timeline track');
    const ease = typeof easing === 'function' ? easing : Easing[easing];
    if (typeof ease !== 'function') throw new TypeError('Unknown easing');
    this.tracks.push({ update, at, duration, ease, order: this.tracks.length });
    this.duration = Math.max(this.duration, at + duration);
    return this;
  }
  cue(callback, { at = this.duration } = {}) {
    return this.add(() => callback(), { at });
  }
  play() {
    if (this.run) return this.run.promise;
    const run = {
      finished: new Set(),
      tracks: [...this.tracks].sort((a, b) => a.at - b.at || a.order - b.order),
    };
    run.promise = new Promise((resolve, reject) => Object.assign(run, { resolve, reject }));
    this.run = run;
    this.state = 'playing';
    this.elapsed = 0;
    this.anchor = this.clock.now();
    this._render(run, this.reducedMotion ? this.duration : 0);
    if (this.run === run && this.state === 'playing') this._schedule(run);
    return run.promise;
  }
  _schedule(run) {
    this.frame = this.clock.request((now) => {
      this.frame = null;
      if (this.run !== run || this.state !== 'playing') return;
      this._render(run, Math.min(this.duration, Math.max(this.elapsed, now - this.anchor)));
      if (this.run === run && this.state === 'playing') this._schedule(run);
    });
  }
  _render(run, time) {
    this.elapsed = time;
    try {
      for (const track of run.tracks) {
        if (this.run !== run || this.state !== 'playing') return;
        if (time < track.at || run.finished.has(track)) continue;
        const progress = track.duration === 0 ? 1 : Math.min(1, (time - track.at) / track.duration);
        if (progress === 1) run.finished.add(track);
        track.update(track.ease(progress), { progress, elapsed: time, duration: track.duration });
      }
      if (this.run === run && this.state === 'playing' && time >= this.duration)
        this._finish('completed');
    } catch (error) {
      if (this.run === run) this._finish('failed', error);
    }
  }
  pause() {
    if (this.state !== 'playing') return false;
    this.state = 'paused';
    if (this.frame !== null) this.clock.cancel(this.frame);
    this.frame = null;
    return true;
  }
  resume() {
    if (this.state !== 'paused') return false;
    this.state = 'playing';
    this.anchor = this.clock.now() - this.elapsed;
    this._schedule(this.run);
    return true;
  }
  cancel() {
    if (!this.run) return false;
    this._finish('cancelled');
    return true;
  }
  _finish(status, error) {
    const run = this.run;
    this.run = null;
    if (this.frame !== null) this.clock.cancel(this.frame);
    this.frame = null;
    this.state = status;
    if (error) run.reject(error);
    else run.resolve({ status, elapsed: this.elapsed });
  }
}
