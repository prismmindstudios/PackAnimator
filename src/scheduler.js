/** One native frame request for all queued library callbacks. Logical time excludes document-hidden time. */
export class FrameScheduler {
  constructor({
    clock,
    document: doc = globalThis.document,
    onError = (error) => {
      queueMicrotask(() => {
        throw error;
      });
    },
  } = {}) {
    this.clock = clock ?? {
      now: () => performance.now(),
      request: (fn) => requestAnimationFrame(fn),
      cancel: (id) => cancelAnimationFrame(id),
    };
    this.doc = doc;
    this.onError = onError;
    this.queue = new Map();
    this.native = null;
    this.next = 0;
    this.offset = 0;
    this.hiddenAt = null;
    this.destroyed = false;
    this.metrics = { nativeFrames: 0, callbacks: 0 };
    this.visibility = () => this.setHidden(!!doc?.hidden);
    doc?.addEventListener('visibilitychange', this.visibility);
    this.visibility();
  }
  now() {
    return (this.hiddenAt ?? this.clock.now()) - this.offset;
  }
  get pending() {
    return this.queue.size;
  }
  request(fn) {
    if (this.destroyed) throw Error('FrameScheduler destroyed');
    if (typeof fn !== 'function') throw TypeError('Frame callback required');
    const id = ++this.next;
    this.queue.set(id, fn);
    this.schedule();
    return id;
  }
  cancel(id) {
    this.queue.delete(id);
    if (!this.queue.size && this.native !== null) {
      this.clock.cancel(this.native);
      this.native = null;
    }
  }
  schedule() {
    if (this.destroyed || this.native !== null || this.hiddenAt !== null || !this.queue.size)
      return;
    this.native = this.clock.request((now) => this.tick(now));
  }
  tick(now) {
    this.native = null;
    if (this.destroyed || this.hiddenAt !== null) return;
    this.metrics.nativeFrames++;
    const ids = [...this.queue.keys()];
    for (const id of ids) {
      const fn = this.queue.get(id);
      if (!fn) continue;
      this.queue.delete(id);
      this.metrics.callbacks++;
      try {
        fn(now - this.offset);
      } catch (error) {
        this.onError(error);
      }
    }
    this.schedule();
  }
  setHidden(hidden) {
    if (hidden && this.hiddenAt === null) {
      this.hiddenAt = this.clock.now();
      if (this.native !== null) this.clock.cancel(this.native);
      this.native = null;
    } else if (!hidden && this.hiddenAt !== null) {
      this.offset += this.clock.now() - this.hiddenAt;
      this.hiddenAt = null;
      this.schedule();
    }
  }
  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.doc?.removeEventListener('visibilitychange', this.visibility);
    if (this.native !== null) this.clock.cancel(this.native);
    this.native = null;
    this.queue.clear();
  }
}
let sharedFrames;
export function getFrameScheduler() {
  return (sharedFrames ??= new FrameScheduler());
}
