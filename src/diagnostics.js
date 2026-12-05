/** Bounded frame-interval statistics; missed slots are estimates, not compositor measurements. */
export class FrameDiagnostics {
  constructor({ capacity = 600, refreshHz = 60 } = {}) {
    if (
      !Number.isInteger(capacity) ||
      capacity < 2 ||
      !Number.isFinite(refreshHz) ||
      refreshHz <= 0
    )
      throw new RangeError('Invalid diagnostics configuration');
    this.capacity = capacity;
    this.refreshHz = refreshHz;
    this.reset();
  }
  reset() {
    this.samples = [];
    this.gestures = [];
    this.last = null;
  }
  discontinuity() {
    this.last = null;
  }
  append(list, value) {
    if (!Number.isFinite(value) || value < 0) return;
    list.push(value);
    if (list.length > this.capacity) list.shift();
  }
  frame(timestamp) {
    if (!Number.isFinite(timestamp)) return;
    if (this.last !== null && timestamp > this.last)
      this.append(this.samples, timestamp - this.last);
    this.last = timestamp;
  }
  gesture(ms) {
    this.append(this.gestures, ms);
  }
  snapshot() {
    const intervals = this.samples,
      sorted = [...intervals].sort((a, b) => a - b),
      g = [...this.gestures].sort((a, b) => a - b),
      budget = 1000 / this.refreshHz;
    const q = (values, p) =>
      values.length ? values[Math.max(0, Math.ceil(p * values.length) - 1)] : null;
    const mean = intervals.length ? intervals.reduce((a, b) => a + b, 0) / intervals.length : null;
    const bins = [0, 0, 0, 0, 0];
    let missed = 0;
    for (const v of intervals) {
      const ratio = v / budget;
      bins[ratio <= 1.25 ? 0 : ratio <= 2.25 ? 1 : ratio <= 3.25 ? 2 : ratio <= 4.25 ? 3 : 4]++;
      missed += Math.max(0, Math.round(ratio) - 1);
    }
    return {
      count: intervals.length,
      meanMs: mean,
      fps: mean ? 1000 / mean : null,
      p50Ms: q(sorted, 0.5),
      p95Ms: q(sorted, 0.95),
      maxMs: sorted.at(-1) ?? null,
      estimatedMissed: missed,
      histogram: bins,
      gestureCount: g.length,
      gestureP95Ms: q(g, 0.95),
    };
  }
}
