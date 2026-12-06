/*
MIT License

Copyright (c) 2026 Sherif Ramadan

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
/** One native frame request for all queued library callbacks. Logical time excludes document-hidden time. */
class FrameScheduler {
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
function getFrameScheduler() {
  return (sharedFrames ??= new FrameScheduler());
}

/** Renderer-independent physics, in seconds and arbitrary spatial units. */
function integrateBody(body, dt, gravity = 0) {
  body.vy += gravity * dt;
  body.x += body.vx * dt;
  body.y += body.vy * dt;
  body.angle = (body.angle ?? 0) + (body.spin ?? 0) * dt;
  return body;
}
class Spring {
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
class Oscillator {
  constructor({ amplitude = 5, frequency = 0.6, phase = 0 } = {}) {
    Object.assign(this, { amplitude, frequency, phase });
  }
  sample(seconds) {
    return this.amplitude * Math.sin(2 * Math.PI * this.frequency * seconds + this.phase);
  }
}
class FrameLoop {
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

const fxClamp = (v, min, max) => Math.max(min, Math.min(max, v));
const fxNumber = (v, f, min, max) => fxClamp(Number.isFinite(v) ? v : f, min, max);
const fxColor = (v, f = '#a78bfa') => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : f);
const blankFrame = () => ({
  x: 0,
  y: 0,
  rx: 0,
  ry: 0,
  glow: 0,
  glowColor: '#a78bfa',
  shine: 0,
  hx: 50,
  hy: 50,
  particles: [],
});
/** Effects contribute to a fresh frame; only the renderer writes to the DOM. */
class HoverEffect {
  name = 'hover';
  constructor({ amplitude = 4, frequency = 0.55, direction = 'vertical' } = {}) {
    this.wave = new Oscillator({
      amplitude: fxNumber(amplitude, 4, 0, 40),
      frequency: fxNumber(frequency, 0.55, 0, 3),
    });
    this.direction = direction === 'horizontal' ? 'horizontal' : 'vertical';
  }
  update({ elapsed, reduced }, frame) {
    if (!reduced) frame[this.direction === 'horizontal' ? 'x' : 'y'] += this.wave.sample(elapsed);
  }
}
class GlowEffect {
  name = 'glow';
  constructor({ color = '#a78bfa', intensity = 0.65, pulse = true, frequency = 0.35 } = {}) {
    this.color = fxColor(color);
    this.intensity = fxNumber(intensity, 0.65, 0, 1);
    this.pulse = !!pulse;
    this.wave = new Oscillator({ amplitude: 0.2, frequency: fxNumber(frequency, 0.35, 0, 3) });
  }
  update({ elapsed, reduced }, frame) {
    frame.glowColor = this.color;
    frame.glow = this.intensity * (this.pulse && !reduced ? 0.8 + this.wave.sample(elapsed) : 1);
  }
}
class TiltEffect {
  name = 'tilt';
  constructor({ stiffness = 120, damping = 18, maxX = 10, maxY = 12 } = {}) {
    const options = {
      stiffness: fxNumber(stiffness, 120, 1, 400),
      damping: fxNumber(damping, 18, 1, 60),
    };
    this.x = new Spring(0, options);
    this.y = new Spring(0, options);
    this.maxX = fxNumber(maxX, 10, 0, 45);
    this.maxY = fxNumber(maxY, 12, 0, 45);
  }
  update({ dt, pointer, reduced }, frame) {
    if (reduced) return;
    this.x.target = (0.5 - pointer.y) * 2 * this.maxX;
    this.y.target = (pointer.x - 0.5) * 2 * this.maxY;
    frame.rx += this.x.step(dt);
    frame.ry += this.y.step(dt);
  }
  reset() {
    this.x.reset();
    this.y.reset();
  }
}
class HolographicEffect {
  name = 'holographic';
  constructor({ intensity = 0.8 } = {}) {
    this.intensity = fxNumber(intensity, 0.8, 0, 1);
  }
  update({ pointer, reduced }, frame) {
    frame.shine = this.intensity;
    frame.hx = reduced ? 50 : pointer.x * 100;
    frame.hy = reduced ? 50 : pointer.y * 100;
  }
}
class ParticleEffect {
  name = 'particles';
  constructor({ count = 14, color = '#a78bfa', speed = 0.35, radius = 1 } = {}) {
    this.count = Math.round(fxNumber(count, 14, 0, 40));
    this.color = fxColor(color);
    this.speed = fxNumber(speed, 0.35, 0, 2);
    this.radius = fxNumber(radius, 1, 0.5, 1.5);
    this.reset();
  }
  reset() {
    this.bodies = Array.from({ length: this.count }, (_, i) => {
      const a = (i * 2 * Math.PI) / this.count;
      return {
        x: Math.cos(a) * 55 * this.radius,
        y: Math.sin(a) * 65 * this.radius,
        vx: 0,
        vy: 0,
        phase: a,
      };
    });
  }
  update({ dt, elapsed, reduced }, frame) {
    if (reduced) return;
    for (const p of this.bodies) {
      const a = p.phase + elapsed * this.speed;
      const tx = Math.cos(a) * 55 * this.radius,
        ty = Math.sin(a) * 65 * this.radius;
      for (let rem = dt; rem > 0; ) {
        const h = Math.min(rem, 1 / 120);
        p.vx += (45 * (tx - p.x) - 12 * p.vx) * h;
        p.vy += (45 * (ty - p.y) - 12 * p.vy) * h;
        integrateBody(p, h);
        rem -= h;
      }
      frame.particles.push({
        x: 50 + p.x,
        y: 50 + p.y,
        color: this.color,
        opacity: 0.35 + 0.55 * (0.5 + 0.5 * Math.sin(elapsed * 2 + p.phase)),
      });
    }
  }
}
/** Generic DOM renderer; pack mode preserves its existing flip/tilt layers. */
function createFXRenderer(element, pack = false) {
  const style = element.style,
    saved = new Map();
  const set = (key, val) => {
    if (!saved.has(key))
      saved.set(key, [style.getPropertyValue(key), style.getPropertyPriority(key)]);
    style.setProperty(key, val);
  };
  const base = style.transform;
  let layer = null,
    glow = null,
    holo = null,
    dots = [];
  function ensure() {
    if (layer) return;
    const doc = element.ownerDocument;
    layer = doc.createElement('div');
    layer.setAttribute('aria-hidden', 'true');
    layer.dataset.paEffects = '';
    Object.assign(layer.style, {
      position: 'absolute',
      inset: '0',
      pointerEvents: 'none',
      borderRadius: 'inherit',
      zIndex: '4',
    });
    if (getComputedStyle(element).position === 'static') set('position', 'relative');
    glow = doc.createElement('div');
    holo = doc.createElement('div');
    for (const child of [glow, holo]) {
      Object.assign(child.style, {
        position: 'absolute',
        inset: '0',
        borderRadius: 'inherit',
        pointerEvents: 'none',
      });
      layer.append(child);
    }
    element.append(layer);
  }
  return {
    render(f) {
      if (pack) {
        set('--float', `${f.y}px`);
        set('--pa-x', `${f.x}px`);
        set('--rx', `${f.rx}deg`);
        set('--ry', `${f.ry}deg`);
        set('--hx', `${f.hx}%`);
        set('--hy', `${f.hy}%`);
        set('--pa-shine', String(f.shine));
      } else {
        set(
          'transform',
          `${base && base !== 'none' ? base + ' ' : ''}translate(${f.x}px,${f.y}px) perspective(800px) rotateX(${f.rx}deg) rotateY(${f.ry}deg)`
        );
      }
      if (f.glow || (!pack && f.shine) || f.particles.length || layer) {
        ensure();
        glow.style.boxShadow = f.glow
          ? `0 0 ${12 + f.glow * 30}px ${f.glowColor}${Math.round(f.glow * 210)
              .toString(16)
              .padStart(2, '0')}`
          : 'none';
        glow.style.borderRadius = '12px';
        holo.style.background = pack
          ? 'none'
          : `radial-gradient(circle at ${f.hx}% ${f.hy}%,#fff9,transparent 45%),conic-gradient(from 35deg at ${f.hx}% ${f.hy}%,#d6a1fb33,#80d3e94a,#ffdc8133,#e8a5e844,#d6a1fb33)`;
        holo.style.mixBlendMode = 'screen';
        holo.style.opacity = pack ? '0' : String(f.shine);
        while (dots.length < f.particles.length) {
          const dot = element.ownerDocument.createElement('span');
          Object.assign(dot.style, {
            position: 'absolute',
            width: '4px',
            height: '4px',
            borderRadius: '50%',
            transform: 'translate(-50%,-50%)',
          });
          layer.append(dot);
          dots.push(dot);
        }
        while (dots.length > f.particles.length) dots.pop().remove();
        f.particles.forEach((p, i) =>
          Object.assign(dots[i].style, {
            left: `${p.x}%`,
            top: `${p.y}%`,
            background: p.color,
            boxShadow: `0 0 7px ${p.color}`,
            opacity: String(p.opacity),
          })
        );
      }
    },
    clear() {
      layer?.remove();
      layer = glow = holo = null;
      dots = [];
      for (const [key, [value, priority]] of saved) {
        if (value) style.setProperty(key, value, priority);
        else style.removeProperty(key);
      }
      saved.clear();
    },
  };
}
/** One logical loop per manager, multiplexed by the shared frame scheduler. */
class EffectManager {
  constructor(
    element,
    { reducedMotion = 'auto', pack = false, autoPointer = true, pauseOffscreen = true } = {}
  ) {
    if (!element?.style) throw new TypeError('EffectManager requires an HTML element');
    this.element = element;
    this.effects = new Map();
    this.pointer = { x: 0.5, y: 0.5 };
    this.active = false;
    this.destroyed = false;
    this.visible = true;
    this.renderer = createFXRenderer(element, pack);
    this.media =
      typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
    this.reducedMotion = reducedMotion;
    this.loop = new FrameLoop((dt, t) => this.render(dt, t));
    this.listeners = new AbortController();
    const signal = this.listeners.signal;
    if (autoPointer) {
      element.addEventListener('pointermove', (e) => this.point(e), { signal });
      element.addEventListener(
        'pointerdown',
        (e) => {
          if (e.button === 0) {
            element.setPointerCapture?.(e.pointerId);
            this.point(e);
          }
        },
        { signal }
      );
      for (const name of ['pointerleave', 'pointerup', 'pointercancel', 'lostpointercapture'])
        element.addEventListener(name, () => this.center(), { signal });
    }
    if (reducedMotion === 'auto')
      this.media?.addEventListener('change', () => this.sync(), { signal });
    if (pauseOffscreen && typeof IntersectionObserver === 'function') {
      this.observer = new IntersectionObserver((entries) => {
        if (this.destroyed) return;
        this.visible = entries.at(-1).isIntersecting;
        this.sync();
      });
      this.observer.observe(element);
    }
  }
  get reduced() {
    return this.reducedMotion === 'auto' ? !!this.media?.matches : !!this.reducedMotion;
  }
  get names() {
    return [...this.effects.keys()];
  }
  use(effect) {
    if (this.destroyed) throw new Error('EffectManager destroyed');
    if (
      !effect ||
      typeof effect.name !== 'string' ||
      !effect.name ||
      typeof effect.update !== 'function'
    )
      throw new TypeError('Effect requires name and update');
    const old = this.effects.get(effect.name);
    if (old === effect) return this;
    old?.destroy?.();
    this.effects.set(effect.name, effect);
    effect.reset?.();
    this.sync();
    return this;
  }
  remove(name) {
    const effect = this.effects.get(name);
    if (effect) {
      this.effects.delete(name);
      effect.destroy?.();
      this.sync();
    }
    return this;
  }
  setPointer(x, y) {
    this.pointer = { x: fxNumber(x, 0.5, 0, 1), y: fxNumber(y, 0.5, 0, 1) };
    if (this.active && this.visible && !this.loop.running) this.render(0, 0);
  }
  point(e) {
    const b = this.element.getBoundingClientRect();
    if (b.width && b.height)
      this.setPointer((e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height);
  }
  center() {
    this.setPointer(0.5, 0.5);
  }
  render(dt, elapsed) {
    const frame = blankFrame(),
      context = { dt, elapsed, pointer: { ...this.pointer }, reduced: this.reduced };
    for (const effect of this.effects.values()) effect.update(context, frame);
    this.renderer.render(frame);
    return frame;
  }
  sync() {
    if (!this.active || this.destroyed) return;
    if (!this.effects.size) {
      this.loop.stop();
      this.renderer.clear();
      return;
    }
    if (this.reduced) {
      this.loop.stop();
      this.render(0, 0);
    } else if (!this.visible) {
      this.loop.pause();
    } else if (!this.loop.running) {
      this.render(0, 0);
      this.loop.start();
    } else {
      this.loop.resume();
      this.render(0, this.loop.stats.elapsed);
    }
  }
  start() {
    if (this.destroyed) return this;
    this.active = true;
    this.sync();
    return this;
  }
  stop() {
    this.active = false;
    this.loop.stop();
    this.renderer.clear();
    return this;
  }
  reset() {
    this.stop();
    this.pointer = { x: 0.5, y: 0.5 };
    for (const effect of this.effects.values()) effect.reset?.();
    return this;
  }
  destroy() {
    if (this.destroyed) return;
    this.stop();
    this.observer?.disconnect();
    this.listeners.abort();
    for (const effect of this.effects.values()) effect.destroy?.();
    this.effects.clear();
    this.destroyed = true;
  }
}

/** Renderer-independent optical and cut-edge appearance. Never changes tear topology. */
const finishPresets = Object.freeze({
  foil: Object.freeze({ curl: 0.85, crease: 0.8, holographic: 0.7 }),
  paper: Object.freeze({ curl: 0.5, crease: 0.75, holographic: 0 }),
  plastic: Object.freeze({ curl: 0.95, crease: 0.35, holographic: 0.12 }),
  cardboard: Object.freeze({ curl: 0.2, crease: 0.5, holographic: 0 }),
});

function surfaceUnit(value, name) {
  if (!Number.isFinite(value) || value < 0 || value > 1)
    throw new RangeError(`${name} must be between 0 and 1`);
  return value;
}

function resolveSurfaceAppearance(material) {
  const overrides = material.appearance;
  if (overrides === false) {
    return { enabled: false, curl: 0, crease: 0, holographic: 0, reflectivity: 0, roughness: 0 };
  }
  if (
    overrides !== undefined &&
    (!overrides || typeof overrides !== 'object' || Array.isArray(overrides))
  )
    throw new TypeError('appearance must be false or an object');
  const base = finishPresets[material.preset] ?? finishPresets.foil;
  const result = { ...base, ...overrides };
  for (const key of ['curl', 'crease', 'holographic']) surfaceUnit(result[key], key);
  return {
    enabled: true,
    curl: result.curl * Math.min(1, material.flexibility / 1.5),
    crease: result.crease,
    holographic: result.holographic,
    reflectivity: material.reflectivity,
    roughness: material.roughness,
  };
}

/** Compute a pointer-dependent spectral band in the material's coordinate space. */
function computeSurfaceLighting(bounds, appearance, pointer = null) {
  const cx = (bounds.left + bounds.right) / 2;
  const cy = (bounds.top + bounds.bottom) / 2;
  const halfWidth = (bounds.right - bounds.left) / 2;
  const halfHeight = (bounds.bottom - bounds.top) / 2;
  const clamp = (value) => Math.max(-1, Math.min(1, value));
  const nx = pointer && Number.isFinite(pointer.x) ? clamp((pointer.x - cx) / halfWidth) : 0;
  const ny = pointer && Number.isFinite(pointer.y) ? clamp((pointer.y - cy) / halfHeight) : 0;
  const angle = Math.PI / 4 + nx * 0.9 - ny * 0.45;
  const radius = Math.hypot(halfWidth, halfHeight) * 0.95;
  const x = cx + nx * halfWidth * 0.48;
  const y = cy + ny * halfHeight * 0.48;
  const dx = Math.cos(angle) * radius;
  const dy = Math.sin(angle) * radius;
  const spectralOpacity = appearance.enabled
    ? appearance.holographic * appearance.reflectivity * 0.36
    : 0;
  return { x1: x - dx, y1: y - dy, x2: x + dx, y2: y + dy, spectralOpacity };
}

/** Deterministic two-sided fold strips and crease ridges alongside existing mesh edges. */
function computeCutDeformation(edges, appearance) {
  const folds = [];
  const shadows = [];
  const creases = [];
  if (!appearance.enabled) return { folds, shadows, creases };
  for (const edge of edges) {
    for (let i = 1; i < edge.length; i++) {
      let a = edge[i - 1];
      let b = edge[i];
      // Canonicalize the orientation so reverse traversal produces identical shading.
      if (a[0] > b[0] || (a[0] === b[0] && a[1] > b[1])) [a, b] = [b, a];
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const length = Math.hypot(dx, dy);
      if (!(length > 0)) continue;
      const nx = -dy / length;
      const ny = dx / length;
      const variance = 0.8 + 0.2 * Math.sin(a[0] * 0.37 + a[1] * 0.21);
      const width = 2 + appearance.curl * (5 + appearance.roughness * 2) * variance;
      const offset = (point, distance) => [point[0] + nx * distance, point[1] + ny * distance];
      if (appearance.curl > 0) {
        folds.push([[...a], [...b], offset(b, width), offset(a, width)]);
        shadows.push([[...a], [...b], offset(b, -width * 1.15), offset(a, -width * 1.15)]);
      }
      if (appearance.crease > 0) {
        const ridge = width + 1.5 + appearance.roughness;
        creases.push([offset(a, ridge), offset(b, ridge * variance)]);
        creases.push([offset(a, -ridge * variance), offset(b, -ridge)]);
      }
    }
  }
  return { folds, shadows, creases };
}

/** Artistic material presets, not measured physical constants. */
const presets = {
  foil: {
    resistance: 1,
    flexibility: 1,
    reflectivity: 1,
    roughness: 1,
    audio: { highpass: 420, lowpass: 7500, brightness: 1800, texture: 0.55 },
  },
  paper: {
    resistance: 1.2,
    flexibility: 0.7,
    reflectivity: 0.12,
    roughness: 1.4,
    audio: { highpass: 220, lowpass: 3700, brightness: 1000, texture: 0.7 },
  },
  plastic: {
    resistance: 1.4,
    flexibility: 1.35,
    reflectivity: 0.65,
    roughness: 0.55,
    audio: { highpass: 600, lowpass: 8200, brightness: 2200, texture: 0.4 },
  },
  cardboard: {
    resistance: 1.8,
    flexibility: 0.35,
    reflectivity: 0.05,
    roughness: 1.7,
    audio: { highpass: 160, lowpass: 2500, brightness: 650, texture: 0.8 },
  },
};
const materialPresets = Object.freeze(
  Object.fromEntries(
    Object.entries(presets).map(([name, p]) => [
      name,
      Object.freeze({ ...p, audio: Object.freeze(p.audio) }),
    ])
  )
);
const bounded = (value, min, max, name) => {
  if (!Number.isFinite(value) || value < min || value > max)
    throw new RangeError(`${name} must be between ${min} and ${max}`);
  return value;
};
function resolveMaterial(input = 'foil') {
  const options = typeof input === 'string' ? { preset: input } : input;
  if (!options || typeof options !== 'object') throw new TypeError('Invalid material');
  const preset = options.preset ?? 'foil';
  if (!Object.hasOwn(materialPresets, preset)) throw new RangeError('Unknown material preset');
  const base = materialPresets[preset],
    p = { ...base, ...options, preset, audio: { ...base.audio, ...options.audio } };
  for (const [key, min, max] of [
    ['resistance', 1, 3],
    ['flexibility', 0, 1.5],
    ['reflectivity', 0, 1],
    ['roughness', 0, 2],
  ])
    bounded(p[key], min, max, key);
  for (const [key, min, max] of [
    ['highpass', 60, 1800],
    ['lowpass', 2000, 12000],
    ['brightness', 0, 4000],
    ['texture', 0, 1],
  ])
    bounded(p.audio[key], min, max, key);
  resolveSurfaceAppearance(p);
  if (p.appearance && typeof p.appearance === 'object') p.appearance = { ...p.appearance };
  return p;
}
/** Add normalized traversal distance; legacy foil tears immediately on contact. */
function tearMaterial(torn, effort, a, b, left, right, resistance = 1) {
  if (!torn.length || a === b) return 0;
  const width = (right - left) / torn.length,
    start = Math.max(left, Math.min(a, b)),
    end = Math.min(right, Math.max(a, b));
  if (end <= start) return 0;
  let count = 0;
  for (
    let i = Math.max(0, Math.floor((start - left) / width));
    i < Math.min(torn.length, Math.ceil((end - left) / width));
    i++
  ) {
    if (torn[i]) continue;
    const overlap = Math.max(
      0,
      Math.min(end, left + (i + 1) * width) - Math.max(start, left + i * width)
    );
    if (overlap <= 0) continue;
    effort[i] += overlap / width;
    if (resistance === 1 || effort[i] + 1e-8 >= resistance) {
      torn[i] = true;
      count++;
    }
  }
  return count;
}

/** Continuous, gesture-modulated noise. No DOM or runtime dependencies. */
const audioClamp = (v, min, max, fallback) =>
  Math.max(min, Math.min(max, Number.isFinite(v) ? v : fallback));
/** Smoothly saturating speed response with bounded spectral brightness and a coverage-dependent tail. */
function tearSoundParameters(
  { speed = 0, newSegments = 0, totalSegments = 48 } = {},
  options = {}
) {
  const rate = audioClamp(speed, 0, 1e6, 0),
    velocity = rate / (rate + 420);
  const coverage = audioClamp(newSegments / Math.max(1, totalSegments), 0, 1, 0);
  const level =
    audioClamp(options.volume, 0, 0.5, 0.14) *
    (0.22 + 0.63 * Math.sqrt(velocity) + 0.1 * Math.sqrt(coverage));
  const hold =
    audioClamp(options.hold, 0.008, 0.15, 0.045) + 0.055 * Math.sqrt(coverage) * velocity;
  const lowpass = audioClamp(options.lowpass, 2000, 12000, 7500),
    brightness = audioClamp(options.brightness, 0, 4000, 1800);
  return {
    level: newSegments > 0 ? level : 0,
    hold,
    cutoff: lowpass * (0.73 + 0.27 * velocity) + brightness * velocity,
  };
}
class TearAudio {
  constructor({
    enabled = false,
    volume = 0.14,
    hold = 0.045,
    attack = 0.003,
    release = 0.012,
    highpass = 420,
    lowpass = 7500,
    brightness = 1800,
    texture = 0.55,
  } = {}) {
    this.enabled = !!enabled;
    this.volume = audioClamp(volume, 0, 0.5, 0.14);
    this.hold = audioClamp(hold, 0.008, 0.15, 0.045);
    this.attack = audioClamp(attack, 0.001, 0.05, 0.003);
    this.release = audioClamp(release, 0.002, 0.1, 0.012);
    this.highpass = audioClamp(highpass, 60, 1800, 420);
    this.lowpass = audioClamp(lowpass, 2000, 12000, 7500);
    this.brightness = audioClamp(brightness, 0, 4000, 1800);
    this.texture = audioClamp(texture, 0, 1, 0.55);
    this.context = null;
    this.source = null;
    this.grains = 0;
    this.destroyed = false;
    this.lastParameters = null;
    this.lastError = null;
    this.unlockAttempt = 0;
  }
  /** The current context state, or a diagnostic state when no context is available. */
  get status() {
    if (this.destroyed) return 'destroyed';
    if (!this.enabled) return 'disabled';
    if (this.lastError) return 'error';
    if (!(globalThis.AudioContext || globalThis.webkitAudioContext)) return 'unsupported';
    return this.context?.state ?? 'idle';
  }
  /** Call from a trusted input event. Never reject or bypass autoplay restrictions. */
  unlock() {
    if (!this.enabled || this.destroyed) return Promise.resolve(false);
    const attempt = ++this.unlockAttempt;
    this.lastError = null;
    try {
      const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!Audio) return Promise.resolve(false);
      this.context ??= new Audio({ latencyHint: 'interactive' });
      const a = this.context;
      if (!this.source) {
        const buffer = a.createBuffer(1, Math.ceil(a.sampleRate * 3), a.sampleRate),
          d = buffer.getChannelData(0);
        let texture = 1,
          target = 1,
          next = 0;
        const smoothing = 1 - Math.exp(-1 / (a.sampleRate * 0.0015));
        for (let i = 0; i < d.length; i++) {
          if (i >= next) {
            target = 1 - this.texture * 0.65 * Math.random();
            next = i + Math.round(a.sampleRate * (0.002 + Math.random() * 0.01));
          }
          texture += (target - texture) * smoothing;
          d[i] = (Math.random() * 2 - 1) * texture * Math.min(1, i / 64, (d.length - 1 - i) / 64);
        }
        this.source = a.createBufferSource();
        this.source.buffer = buffer;
        this.source.loop = true;
        this.high = a.createBiquadFilter();
        this.high.type = 'highpass';
        this.high.frequency.value = this.highpass;
        this.high.Q.value = 0.4;
        this.low = a.createBiquadFilter();
        this.low.type = 'lowpass';
        this.low.frequency.value = Math.min(this.lowpass, a.sampleRate * 0.45);
        this.low.Q.value = 0.4;
        this.gain = a.createGain();
        this.gain.gain.value = 0;
        this.source.connect(this.high).connect(this.low).connect(this.gain).connect(a.destination);
        this.source.start();
      }
      if (a.state === 'running') return Promise.resolve(true);
      // Invoke resume synchronously in the gesture handler, before any await.
      return a.resume().then(
        () => this.context === a && !this.destroyed && this.enabled && a.state === 'running',
        (error) => {
          if (this.context === a && !this.destroyed && attempt === this.unlockAttempt)
            this.lastError = String(error);
          return false;
        }
      );
    } catch (error) {
      // A failed graph must not be reused. A later gesture can try again.
      this.lastError = String(error);
      this.disposeGraph();
      return Promise.resolve(false);
    }
  }
  disposeGraph() {
    const context = this.context;
    try {
      this.source?.stop();
    } catch {}
    for (const node of [this.source, this.high, this.low, this.gain]) {
      try {
        node?.disconnect();
      } catch {}
    }
    this.context = null;
    this.source = this.high = this.low = this.gain = null;
    try {
      context?.close().catch(() => {});
    } catch {}
  }
  holdParam(param, t) {
    if (typeof param.cancelAndHoldAtTime === 'function') param.cancelAndHoldAtTime(t);
    else {
      const value = param.value;
      param.cancelScheduledValues(t);
      param.setValueAtTime(value, t);
    }
  }
  update(input = {}) {
    if (!(input.newSegments > 0)) return false;
    return this.modulate(input);
  }
  modulate(input, overrideHold) {
    const a = this.context;
    if (!this.enabled || !this.source || !a || a.state !== 'running') return false;
    const p = tearSoundParameters(input, this);
    const t = a.currentTime,
      g = this.gain.gain;
    this.holdParam(g, t);
    g.setTargetAtTime(p.level, t, this.attack);
    g.setTargetAtTime(0, t + (overrideHold ?? p.hold), this.release);
    const cutoff = this.low.frequency;
    this.holdParam(cutoff, t);
    cutoff.setTargetAtTime(Math.min(a.sampleRate * 0.45, p.cutoff), t, 0.012);
    this.lastParameters = p;
    this.grains++;
    return true;
  }
  grain(speed = 120, segments = 1) {
    return this.modulate({ speed, newSegments: segments }, 0.12);
  }
  stop() {
    if (!this.gain || !this.context) return;
    const t = this.context.currentTime,
      g = this.gain.gain;
    this.holdParam(g, t);
    g.setTargetAtTime(0, t, this.release);
  }
  setEnabled(value) {
    this.enabled = !!value;
    if (!this.enabled) this.stop();
  }
  destroy() {
    if (this.destroyed) return;
    try {
      this.setEnabled(false);
    } catch (error) {
      this.lastError = String(error);
    } finally {
      this.destroyed = true;
      this.disposeGraph();
    }
  }
}

/** Renderer-independent timeline. All times are milliseconds. Tracks should be pure render callbacks. */
const Easing = Object.freeze({
  linear: (t) => t,
  easeInQuad: (t) => t * t,
  easeOutQuad: (t) => t * (2 - t),
  easeInOutCubic: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  easeOutCubic: (t) => 1 - Math.pow(1 - t, 3),
});
class Timeline {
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

/** Presentation strategies return normalized offsets and angles for thumbnail cards. */
const presentationLayouts = Object.freeze(['showcase', 'stack', 'fan', 'grid']);
function cardPositions(layout, count) {
  if (!presentationLayouts.includes(layout) || !Number.isInteger(count) || count < 0)
    throw new RangeError('Invalid card presentation');
  return Array.from({ length: count }, (_, i) => {
    const t = count === 1 ? 0 : (i / (count - 1) - 0.5) * 2;
    if (layout === 'fan') return { x: t * 104, y: Math.abs(t) * 16, angle: t * 24 };
    if (layout === 'stack') return { x: t * 90, y: t * 8, angle: t * 3 };
    return { x: 0, y: 0, angle: 0 };
  });
}
/** All layouts are secondary selectors; the active card stays in the main inspection stage. */
class CardPresentation {
  constructor(root, cards, onSelect, { layout = 'showcase', reducedMotion = false } = {}) {
    this.root = root;
    this.cards = cards;
    this.onSelect = onSelect;
    this.reducedMotion = reducedMotion;
    this.index = 0;
    this.visible = false;
    this.buttons = [];
    this.listener = (e) => {
      const button = e.target.closest('button[data-card-index]');
      if (button && root.contains(button)) onSelect(Number(button.dataset.cardIndex));
    };
    root.addEventListener('click', this.listener);
    this.setLayout(layout);
  }
  setLayout(layout) {
    if (!presentationLayouts.includes(layout)) throw new RangeError('Unknown presentation layout');
    this.layout = layout;
    this.render();
    return this;
  }
  render() {
    this.root.replaceChildren();
    this.buttons = [];
    this.root.dataset.layout = this.layout;
    this.root.hidden = !this.visible || this.layout === 'showcase' || this.cards.length < 2;
    if (this.root.hidden) return;
    // Large packs use a grid instead of unreadably overlapping cards.
    const effective = this.cards.length > 7 ? 'grid' : this.layout;
    this.root.dataset.layout = effective;
    for (const [i, position] of cardPositions(effective, this.cards.length).entries()) {
      const card = this.cards[i],
        button = document.createElement('button');
      button.type = 'button';
      button.className = 'pa-layout-card';
      button.dataset.cardIndex = String(i);
      button.setAttribute('aria-label', card.name);
      button.title = card.name;
      button.style.setProperty('--layout-x', position.x + 'px');
      button.style.setProperty('--layout-y', position.y + 'px');
      button.style.setProperty('--layout-angle', position.angle + 'deg');
      button.style.zIndex = String(i + 1);
      if (card.image) {
        const img = document.createElement('img');
        img.src = card.image;
        img.alt = '';
        button.append(img);
      } else {
        const symbol = document.createElement('span');
        symbol.textContent = card.symbol ?? '✦';
        button.append(symbol);
      }
      const label = document.createElement('span');
      label.className = 'pa-layout-label';
      label.textContent = card.name;
      button.append(label);
      this.root.append(button);
      this.buttons.push(button);
    }
    this.select(this.index);
  }
  select(index) {
    this.index = index;
    this.buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(i === index)));
  }
  show(index = 0) {
    this.visible = true;
    this.index = index;
    this.render();
    if (!this.reducedMotion)
      for (const [i, b] of this.buttons.entries())
        b.animate([{ opacity: 0 }, { opacity: 1 }], {
          duration: 220,
          delay: this.layout === 'grid' ? 0 : i * 55,
          fill: 'backwards',
        });
  }
  hide() {
    this.visible = false;
    this.render();
  }
  destroy() {
    this.root.removeEventListener('click', this.listener);
    this.hide();
  }
}

/** Create independent polygon and polyline snapshots in material coordinates. */
function computeFoilGeometry({
  torn,
  jag,
  left,
  right,
  seam,
  seamPath,
  flexibility,
  roughness,
}) {
  const count = torn.length;
  if (!count || jag.length !== count + 1) {
    throw new RangeError('Foil geometry requires a jag value for every seam vertex');
  }
  if (seamPath !== undefined && seamPath.length !== count + 1)
    throw new RangeError('seamPath must contain one sample per vertex');
  const profile = seamPath === undefined ? null : resolveFreeformPath(seamPath, seam);
  const top = [];
  const bottom = [];
  const curl = [];
  const edges = [];
  const folds = [];

  for (let i = 0; i <= count; i++) {
    const x = left + ((right - left) * i) / count;
    const cut = (i > 0 && torn[i - 1]) || (i < count && torn[i]);
    let neighbors = 0;
    for (let j = Math.max(0, i - 4); j < Math.min(count, i + 4); j++) {
      if (torn[j]) neighbors++;
    }
    const lift = cut ? (6 + neighbors * 2.7) * flexibility : 0;
    const y = (profile?.[i] ?? seam) + (cut ? jag[i] * roughness : 0);
    top.push([x, y - lift]);
    bottom.push([x, y + (cut ? 3 : 0)]);
    curl.push([x, y - lift - (cut ? (5 + neighbors * 0.8) * flexibility : 0)]);
  }

  // Each disconnected tear produces its own edge and closed underside polygon.
  for (let i = 0; i < count; ) {
    if (!torn[i]) {
      i++;
      continue;
    }
    let j = i;
    while (j < count && torn[j]) j++;
    edges.push(top.slice(i, j + 1));
    folds.push([...curl.slice(i, j + 1), ...top.slice(i, j + 1).reverse()]);
    i = j;
  }

  return {
    progress: torn.filter(Boolean).length / count,
    upper: [[left, 60], [right, 60], ...top.reverse()],
    lower: [...bottom, [right, 350], [left, 350]],
    edges,
    folds,
  };
}

/** The drawable strip leaves room for the existing foil curl and folded edge. */
const freeformTearBounds = Object.freeze({ minY: 140, maxY: 275 });

/** Fill uncut gaps by interpolation; never alter recorded tear vertices. */
function resolveFreeformPath(path, seam) {
  if (!Number.isFinite(seam) || path.some((y) => y !== null && !Number.isFinite(y))) {
    throw new TypeError('Freeform path requires finite coordinates or null samples');
  }
  const result = Array(path.length).fill(seam);
  let previous = -1;
  for (let i = 0; i < path.length; i++) {
    if (path[i] === null) continue;
    if (previous < 0) {
      result.fill(path[i], 0, i + 1);
    } else {
      for (let j = previous + 1; j <= i; j++) {
        const fraction = (j - previous) / (i - previous);
        result[j] = path[previous] + (path[i] - path[previous]) * fraction;
      }
    }
    previous = i;
  }
  if (previous >= 0) result.fill(path[previous], previous + 1);
  return result;
}

/** Clip one pointer segment to the material rectangle, in parameter space. */
function clipFreeformSegment(from, to, left, right) {
  const { minY, maxY } = freeformTearBounds;
  let start = 0;
  let end = 1;
  for (const [origin, delta, min, max] of [
    [from.x, to.x - from.x, left, right],
    [from.y, to.y - from.y, minY, maxY],
  ]) {
    if (delta === 0) {
      if (origin < min || origin > max) return null;
      continue;
    }
    const a = (min - origin) / delta;
    const b = (max - origin) / delta;
    start = Math.max(start, Math.min(a, b));
    end = Math.min(end, Math.max(a, b));
    if (end <= start) return null;
  }
  const point = (t) => ({
    x: from.x + (to.x - from.x) * t,
    y: from.y + (to.y - from.y) * t,
  });
  return [point(start), point(end)];
}

/**
 * Advance a bounded, single-valued tear profile. Horizontal coverage and resistance
 * retain the seam simulation's semantics. The first cut locks each shared vertex.
 */
function traceFreeformTear({
  torn,
  effort,
  path,
  from,
  to,
  left,
  right,
  resistance = 1,
  bidirectional = true,
}) {
  if (
    !torn.length ||
    effort.length !== torn.length ||
    path.length !== torn.length + 1 ||
    ![from.x, from.y, to.x, to.y, left, right, resistance].every(Number.isFinite) ||
    right <= left ||
    resistance < 1
  ) {
    throw new RangeError('Invalid freeform tear input');
  }
  const empty = { newSegments: 0, distance: 0 };
  if (Math.abs(to.x - from.x) < 1e-8 || (!bidirectional && to.x < from.x)) return empty;
  const clipped = clipFreeformSegment(from, to, left, right);
  if (!clipped) return empty;
  const [a, b] = clipped;
  if (Math.abs(b.x - a.x) < 1e-8) return empty;
  const before = torn.slice();
  const newSegments = tearMaterial(torn, effort, a.x, b.x, left, right, resistance);
  const { minY, maxY } = freeformTearBounds;
  const width = (right - left) / torn.length;
  const sample = (i) => {
    const x = left + i * width;
    const y = a.y + ((x - a.x) / (b.x - a.x)) * (b.y - a.y);
    return Math.max(minY, Math.min(maxY, y));
  };
  for (let i = 0; i < torn.length; i++) {
    if (!before[i] && torn[i]) {
      if (path[i] === null) path[i] = sample(i);
      if (path[i + 1] === null) path[i + 1] = sample(i + 1);
    }
  }
  return { newSegments, distance: Math.hypot(b.x - a.x, b.y - a.y) };
}

/** A bounded grid of material cells. A cut removes adjacency across a grid edge. */
const surfaceTearBounds = Object.freeze({ left: 88, right: 292, top: 60, bottom: 350 });

function surfaceClip(from, to, bounds) {
  let start = 0;
  let end = 1;
  for (const [origin, delta, min, max] of [
    [from.x, to.x - from.x, bounds.left, bounds.right],
    [from.y, to.y - from.y, bounds.top, bounds.bottom],
  ]) {
    if (!delta) {
      if (origin < min || origin > max) return null;
      continue;
    }
    const a = (min - origin) / delta;
    const b = (max - origin) / delta;
    start = Math.max(start, Math.min(a, b));
    end = Math.min(end, Math.max(a, b));
    if (end <= start) return null;
  }
  const at = (t) => ({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t });
  return [at(start), at(end)];
}

class SurfaceTear {
  constructor({ segments = 48, resistance = 1 } = {}) {
    if (!Number.isInteger(segments) || segments < 8 || segments > 200)
      throw new RangeError('Surface segments must be 8–200');
    if (!Number.isFinite(resistance) || resistance < 1 || resistance > 3)
      throw new RangeError('Surface resistance must be 1–3');
    this.bounds = surfaceTearBounds;
    // Bound work and memory even for configurations with very high seam resolution.
    this.columns = Math.min(segments, 96);
    this.rows = Math.round((this.columns * 290) / 204);
    this.dx = 204 / this.columns;
    this.dy = 290 / this.rows;
    this.resistance = resistance;
    this.reset();
  }

  reset() {
    this.cuts = new Map();
    this.effort = new Map();
    this.length = 0;
    this.detachedFraction = 0;
    this.regions = this.partition();
  }

  get hasEffort() {
    return this.effort.size > 0 || this.cuts.size > 0;
  }

  get separated() {
    return this.detachedFraction >= 0.05;
  }

  get progress() {
    return this.separated ? 1 : Math.min(0.95, (this.length / 204) * 0.9);
  }

  // A horizontal edge H(x,y) joins (x,y) to (x+1,y). V joins (x,y) to (x,y+1).
  key(x, y, axis) {
    return `${axis}:${x}:${y}`;
  }

  point(x, y) {
    return [this.bounds.left + x * this.dx, this.bounds.top + y * this.dy];
  }

  addEdge(x, y, nx, ny) {
    const axis = x === nx ? 'v' : 'h';
    const a = Math.min(x, nx);
    const b = Math.min(y, ny);
    // The perimeter is already a free edge, not something that can be torn.
    if (axis === 'h' ? b === 0 || b === this.rows : a === 0 || a === this.columns) return 0;
    const key = this.key(a, b, axis);
    if (this.cuts.has(key)) return 0;
    const effort = (this.effort.get(key) ?? 0) + 1;
    if (effort < this.resistance) {
      this.effort.set(key, effort);
      return 0;
    }
    this.effort.delete(key);
    this.cuts.set(key, [
      this.point(a, b),
      this.point(a + (axis === 'h' ? 1 : 0), b + (axis === 'v' ? 1 : 0)),
    ]);
    this.length += axis === 'h' ? this.dx : this.dy;
    return 1;
  }

  trace(from, to) {
    if (![from.x, from.y, to.x, to.y].every(Number.isFinite))
      throw new TypeError('Surface points must be finite');
    const clipped = surfaceClip(from, to, this.bounds);
    if (!clipped) return { newSegments: 0, distance: 0 };
    const [a, b] = clipped;
    const ax = (a.x - this.bounds.left) / this.dx;
    const ay = (a.y - this.bounds.top) / this.dy;
    const bx = (b.x - this.bounds.left) / this.dx;
    const by = (b.y - this.bounds.top) / this.dy;
    const snap = (n, max) => Math.max(0, Math.min(max, Math.round(n)));
    let x = snap(ax, this.columns);
    let y = snap(ay, this.rows);
    const ex = snap(bx, this.columns);
    const ey = snap(by, this.rows);
    const sx = Math.sign(ex - x);
    const sy = Math.sign(ey - y);
    let newSegments = 0;
    // Traverse nearest-vertex cells at actual parametric crossing times. Resolve
    // exact corner ties consistently in both travel directions.
    while (x !== ex || y !== ey) {
      const tx = x === ex ? Infinity : (x + sx * 0.5 - ax) / (bx - ax);
      const ty = y === ey ? Infinity : (y + sy * 0.5 - ay) / (by - ay);
      const stepX = tx < ty - 1e-10 || (Math.abs(tx - ty) <= 1e-10 && sx > 0);
      const nx = x + (stepX ? sx : 0);
      const ny = y + (stepX ? 0 : sy);
      newSegments += this.addEdge(x, y, nx, ny);
      x = nx;
      y = ny;
    }
    if (newSegments) {
      this.regions = this.partition();
      const largest = Math.max(...this.regions.map((region) => region.cells));
      this.detachedFraction = 1 - largest / (this.columns * this.rows);
    }
    return { newSegments, distance: Math.hypot(b.x - a.x, b.y - a.y) };
  }

  // Flood-fill the remaining cell graph. Consecutive cells in each row become
  // rectangular polygons; the union is the exact region of this discrete mesh.
  partition() {
    const { columns: cols, rows } = this;
    const labels = new Int32Array(cols * rows).fill(-1);
    const regions = [];
    const queue = new Int32Array(labels.length);
    for (let seed = 0; seed < labels.length; seed++) {
      if (labels[seed] !== -1) continue;
      const id = regions.length;
      labels[seed] = id;
      queue[0] = seed;
      let head = 0;
      let tail = 1;
      let sumX = 0;
      let sumY = 0;
      const visit = (n, key) => {
        if (labels[n] !== -1 || this.cuts.has(key)) return;
        labels[n] = id;
        queue[tail++] = n;
      };
      while (head < tail) {
        const cell = queue[head++];
        const x = cell % cols;
        const y = Math.floor(cell / cols);
        sumX += x + 0.5;
        sumY += y + 0.5;
        if (x > 0) visit(cell - 1, this.key(x, y, 'v'));
        if (x + 1 < cols) visit(cell + 1, this.key(x + 1, y, 'v'));
        if (y > 0) visit(cell - cols, this.key(x, y, 'h'));
        if (y + 1 < rows) visit(cell + cols, this.key(x, y + 1, 'h'));
      }
      regions.push({ cells: tail, centroid: this.point(sumX / tail, sumY / tail), polygons: [] });
    }
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; ) {
        const id = labels[y * cols + x];
        let end = x + 1;
        while (end < cols && labels[y * cols + end] === id) end++;
        regions[id].polygons.push([
          this.point(x, y),
          this.point(end, y),
          this.point(end, y + 1),
          this.point(x, y + 1),
        ]);
        x = end;
      }
    }
    return regions;
  }

  snapshot() {
    return {
      bounds: { ...this.bounds },
      progress: this.progress,
      detachedFraction: this.detachedFraction,
      separated: this.separated,
      edges: Array.from(this.cuts.values(), (edge) => edge.map((p) => [...p])),
      regions: this.regions.map(({ cells, centroid, polygons }) => ({
        cells,
        centroid: [...centroid],
        polygons: polygons.map((polygon) => polygon.map((p) => [...p])),
      })),
    };
  }
}

const surfaceSVGNamespace = 'http://www.w3.org/2000/svg';

function surfaceNode(doc, name, attrs = {}) {
  const node = doc.createElementNS(surfaceSVGNamespace, name);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  return node;
}

function surfacePath(points, close = false) {
  return `M${points.map((point) => point.join(',')).join(' L')}${close ? ' Z' : ''}`;
}

/** Internal SVG implementation. The simulation itself has no DOM dependency. */
class SVGSurfaceLayer {
  constructor(renderer, wireframe = false) {
    const { svg } = renderer;
    this.svg = svg;
    this.doc = svg.ownerDocument;
    this.wireframe = wireframe;
    this.appearance = resolveSurfaceAppearance(renderer.surfaceMaterial);
    this.advanced = !wireframe && this.appearance.enabled;
    this.bounds = { left: 88, right: 292, top: 60, bottom: 350 };
    this.gap = 1.5 + 1.5 * (renderer.surfaceMaterial?.flexibility ?? 1);
    const upper = renderer.part('upper');
    const lower = renderer.part('lower');
    this.original = [upper, lower].map((node) => [node, node.style.display]);
    this.art = wireframe
      ? []
      : [...lower.children, upper.querySelector('g > rect:nth-of-type(2)')]
          .filter(Boolean)
          .map((node) => node.cloneNode(true));
    for (const [node] of this.original) node.style.display = 'none';
    this.prefix = `${renderer.part('top-path').parentNode.id}-surface`;
    this.defs = surfaceNode(this.doc, 'defs');
    svg.append(this.defs);
    this.mask = surfaceNode(this.doc, 'mask', {
      id: `${this.prefix}-mask`,
      maskUnits: 'userSpaceOnUse',
      maskContentUnits: 'userSpaceOnUse',
      x: 88,
      y: 60,
      width: 204,
      height: 290,
    });
    this.mask.append(
      surfaceNode(this.doc, 'rect', { x: 88, y: 60, width: 204, height: 290, fill: 'white' })
    );
    this.maskCut = surfaceNode(this.doc, 'path', {
      fill: 'none',
      stroke: 'black',
      'stroke-width': this.gap,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    });
    this.mask.append(this.maskCut);
    this.defs.append(this.mask);
    if (this.advanced) this.createLighting();
    this.layer = surfaceNode(this.doc, 'g', { 'data-surface-layer': '', 'pointer-events': 'none' });
    svg.insertBefore(this.layer, renderer.part('guide') ?? renderer.part('hit'));
    this.clips = [];
    this.pieces = [];
    this.animations = [];
    this.opening = false;
  }

  createLighting() {
    this.spectrum = surfaceNode(this.doc, 'linearGradient', {
      id: `${this.prefix}-spectrum`,
      gradientUnits: 'userSpaceOnUse',
    });
    for (const [offset, color, opacity] of [
      [0, '#80eaff', 0],
      [0.28, '#6764ff', 0.12],
      [0.42, '#82eafa', 0.7],
      [0.49, '#caffb2', 1],
      [0.55, '#ffe5aa', 0.85],
      [0.63, '#fda2ee', 0.7],
      [0.8, '#8d8dff', 0.12],
      [1, '#80eaff', 0],
    ]) {
      this.spectrum.append(
        surfaceNode(this.doc, 'stop', {
          offset,
          'stop-color': color,
          'stop-opacity': opacity,
        })
      );
    }
    this.defs.append(this.spectrum);
  }

  setPointer(pointer) {
    if (!this.advanced) return;
    // Retain the last direction on release, but reset explicitly on controller reset.
    if (pointer) this.pointer = { x: pointer.x, y: pointer.y };
    this.lighting = computeSurfaceLighting(this.bounds, this.appearance, this.pointer);
    for (const key of ['x1', 'y1', 'x2', 'y2']) {
      this.spectrum.setAttribute(key, this.lighting[key]);
    }
  }

  addAppearance(masked) {
    const overlay = surfaceNode(this.doc, 'rect', {
      x: 88,
      y: 60,
      width: 204,
      height: 290,
      fill: `url(#${this.prefix}-spectrum)`,
      opacity: this.lighting?.spectralOpacity ?? 0,
      'data-surface-spectrum': '',
    });
    const shadow = surfaceNode(this.doc, 'path', {
      fill: '#170e24',
      opacity: 0.28 + this.appearance.curl * 0.25,
      'data-surface-shadow': '',
    });
    const fold = surfaceNode(this.doc, 'path', {
      fill: '#f4e8ff',
      opacity: 0.13 + this.appearance.reflectivity * 0.37,
      'data-surface-fold': '',
    });
    const crease = surfaceNode(this.doc, 'path', {
      fill: 'none',
      stroke: '#221530',
      'stroke-width': 1.2,
      'stroke-opacity': this.appearance.crease * 0.54,
      'stroke-linecap': 'round',
      'data-surface-crease': '',
    });
    masked.append(overlay, shadow, fold, crease);
    return { shadow, fold, crease };
  }

  clearPieces() {
    for (const animation of this.animations) animation.cancel();
    this.animations = [];
    for (const clip of this.clips) clip.remove();
    this.clips = [];
    this.pieces = [];
    this.layer.replaceChildren();
  }

  addPiece(region, index, opening) {
    const outer = surfaceNode(this.doc, 'g', { 'data-surface-piece': index });
    const masked = surfaceNode(this.doc, 'g', { mask: `url(#${this.prefix}-mask)` });
    if (opening) {
      const id = `${this.prefix}-piece-${index}`;
      const clip = surfaceNode(this.doc, 'clipPath', { id, clipPathUnits: 'userSpaceOnUse' });
      clip.append(
        surfaceNode(this.doc, 'path', {
          d: region.polygons.map((polygon) => surfacePath(polygon, true)).join(' '),
        })
      );
      this.defs.append(clip);
      this.clips.push(clip);
      masked.setAttribute('clip-path', `url(#${id})`);
    }
    if (this.wireframe) {
      masked.append(
        surfaceNode(this.doc, 'rect', {
          x: 88,
          y: 60,
          width: 204,
          height: 290,
          fill: '#123b4b',
          stroke: '#67e8f9',
        })
      );
    } else {
      for (const node of this.art) masked.append(node.cloneNode(true));
    }
    const deformation = this.advanced ? this.addAppearance(masked) : null;
    const edge = surfaceNode(this.doc, 'path', {
      fill: 'none',
      stroke: this.wireframe ? '#fbbf24' : '#f2dcff',
      'stroke-width': this.gap + 2,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    });
    masked.append(edge);
    outer.append(masked);
    this.layer.append(outer);
    this.pieces.push({ outer, edge, deformation, centroid: region.centroid });
  }

  render(geometry, opening) {
    const cuts = geometry.edges.map((edge) => surfacePath(edge)).join(' ');
    this.maskCut.setAttribute('d', cuts);
    if (!this.pieces.length || opening !== this.opening) {
      this.clearPieces();
      this.opening = opening;
      // While drawing, one masked sheet suffices. When opening, independently
      // animate the actual disconnected regions (including holes and branches).
      if (opening) {
        const sorted = [...geometry.regions].sort((a, b) => b.cells - a.cells);
        // Bound DOM cost: group exceptionally numerous tiny scraps into one piece.
        const pieces = sorted.slice(0, 31);
        if (sorted.length > 31) {
          const rest = sorted.slice(31);
          const cells = rest.reduce((sum, region) => sum + region.cells, 0);
          pieces.push({
            cells,
            centroid: [0, 1].map(
              (axis) =>
                rest.reduce((sum, region) => sum + region.centroid[axis] * region.cells, 0) / cells
            ),
            polygons: rest.flatMap((region) => region.polygons),
          });
        }
        pieces.forEach((region, index) => this.addPiece(region, index, true));
      } else {
        this.addPiece({ centroid: [190, 205] }, 0, false);
      }
    }
    const deformation = this.advanced
      ? computeCutDeformation(geometry.edges, this.appearance)
      : null;
    const paths = deformation && {
      fold: deformation.folds.map((points) => surfacePath(points, true)).join(' '),
      shadow: deformation.shadows.map((points) => surfacePath(points, true)).join(' '),
      crease: deformation.creases.map((points) => surfacePath(points)).join(' '),
    };
    for (const piece of this.pieces) {
      piece.edge.setAttribute('d', cuts);
      if (paths) {
        for (const key of ['fold', 'shadow', 'crease']) {
          piece.deformation[key].setAttribute('d', paths[key]);
        }
      }
    }
  }

  beginReveal({ duration, reducedMotion }) {
    if (reducedMotion) return;
    for (const { outer, centroid } of this.pieces) {
      let dx = centroid[0] - 190;
      let dy = centroid[1] - 205;
      const length = Math.hypot(dx, dy);
      if (length < 1) {
        dx = 0;
        dy = -1;
      }
      const scale = 180 / Math.max(1, Math.hypot(dx, dy));
      outer.style.transformOrigin = `${centroid[0]}px ${centroid[1]}px`;
      const direction = dx < 0 ? -1 : 1;
      const curl = this.advanced ? this.appearance.curl : 0;
      const fold = curl
        ? ` skewX(${direction * 16 * curl}deg) scale(${1 - 0.12 * curl}, ${1 - 0.22 * curl})`
        : '';
      const frames = [{ transform: 'translate(0px, 0px)', opacity: 1 }];
      if (curl) {
        frames.push({
          transform: `translate(${dx * scale * 0.24}px, ${dy * scale * 0.24}px) rotate(${direction * 8}deg)${fold}`,
          opacity: 1,
          offset: 0.38,
        });
      }
      frames.push({
        transform: `translate(${dx * scale}px, ${dy * scale}px) rotate(${direction * 18}deg)${fold}`,
        opacity: 0,
      });
      this.animations.push(
        outer.animate(frames, { duration, easing: 'ease-in', fill: 'forwards' })
      );
    }
  }

  destroy() {
    this.clearPieces();
    this.defs.remove();
    this.layer.remove();
    for (const [node, display] of this.original) node.style.display = display;
  }
}

const foilSVGNamespace = 'http://www.w3.org/2000/svg';
const foilRendererMethods = [
  'configure',
  'render',
  'setPointer',
  'setVisible',
  'renderParticles',
  'destroy',
];

/** Resolve a fresh renderer for each controller instance. No DOM work on import. */
function createFoilRenderer(context, factory = (host) => new SVGFoilRenderer(host)) {
  if (typeof factory !== 'function') throw new TypeError('renderer must be a factory function');
  const renderer = factory(context);
  for (const method of foilRendererMethods) {
    if (typeof renderer?.[method] !== 'function') {
      if (typeof renderer?.destroy === 'function') renderer.destroy();
      throw new TypeError(`Foil renderer must implement ${method}()`);
    }
  }
  if (renderer.beginReveal !== undefined && typeof renderer.beginReveal !== 'function') {
    renderer.destroy();
    throw new TypeError('Foil renderer beginReveal must be a function');
  }
  if (renderer.renderSurface !== undefined && typeof renderer.renderSurface !== 'function') {
    renderer.destroy();
    throw new TypeError('Foil renderer renderSurface must be a function');
  }
  return renderer;
}

function foilPath(points, close = false) {
  return `M${points.map((point) => point.join(',')).join(' L')}${close ? ' Z' : ''}`;
}

/** Default adapter for the existing DOM/SVG host. Geometry remains renderer-independent. */
class SVGFoilRenderer {
  constructor({ root, svg }) {
    this.root = root;
    this.svg = svg;
    this.part = (name) => root.querySelector(`[data-part="${name}"]`);
    this.nodes = [];
  }

  configure({ theme, material }) {
    this.surfaceMaterial = material;
    this.svg.classList.toggle('custom-art', !!theme.wrapperImage);
    for (const image of this.svg.querySelectorAll('[data-part="wrapper-art"]')) {
      if (theme.wrapperImage) {
        image.setAttribute('href', theme.wrapperImage);
        image.removeAttribute('hidden');
      } else {
        image.removeAttribute('href');
        image.setAttribute('hidden', '');
      }
    }
    const stops = this.svg.querySelectorAll('linearGradient:first-of-type stop');
    if (stops[1]) stops[1].setAttribute('stop-color', theme.foilColor);
    this.part('reflection')
      .querySelectorAll('stop')
      .forEach((stop, i) => {
        stop.setAttribute('stop-opacity', [0.55, 0.17, 0][i] * material.reflectivity);
      });
  }

  render(geometry) {
    this.part('top-path').setAttribute('d', foilPath(geometry.upper, true));
    this.part('bottom-path').setAttribute('d', foilPath(geometry.lower, true));
    this.part('curl').setAttribute(
      'd',
      geometry.folds.map((points) => foilPath(points, true)).join(' ')
    );
    this.part('edge').setAttribute('d', geometry.edges.map((points) => foilPath(points)).join(' '));
  }

  renderSurface(geometry, opening, wireframe = false) {
    if (!this.surfaceLayer) {
      this.surfaceLayer = new SVGSurfaceLayer(this, wireframe);
      this.surfaceLayer.setPointer(this.surfacePointer ?? null);
    }
    this.surfaceLayer.render(geometry, opening);
  }

  beginReveal(options) {
    this.surfaceLayer?.beginReveal(options);
  }

  setPointer(pointer) {
    this.surfacePointer = pointer;
    this.surfaceLayer?.setPointer(pointer);
    const glow = this.part('glow');
    glow.setAttribute('opacity', pointer?.glow ? '1' : '0');
    if (!pointer) return;
    glow.setAttribute('cx', pointer.x);
    glow.setAttribute('cy', pointer.y);
    this.part('reflection').setAttribute('cx', pointer.x);
    this.part('reflection').setAttribute('cy', pointer.y);
  }

  setVisible(visible) {
    this.svg.style.visibility = visible ? '' : 'hidden';
  }

  renderParticles(particles, opacity) {
    const layer = this.part('debris');
    while (this.nodes.length > particles.length) this.nodes.pop().remove();
    particles.forEach((particle, index) => {
      let node = this.nodes[index];
      if (!node) {
        node = layer.ownerDocument.createElementNS(foilSVGNamespace, 'path');
        this.nodes.push(node);
        layer.append(node);
      }
      const { x, y, angle } = particle;
      const { size, color } = particle;
      const path = `M0 0 L${size} -2 L${size * 0.6} ${size} Z`;
      if (node.getAttribute('d') !== path) node.setAttribute('d', path);
      if (node.getAttribute('fill') !== color) node.setAttribute('fill', color);
      node.setAttribute('transform', `translate(${x} ${y}) rotate(${angle})`);
      node.setAttribute('opacity', opacity);
    });
  }

  destroy() {
    this.surfaceLayer?.destroy();
    this.surfaceLayer = null;
    this.renderParticles([], 0);
  }
}

/* PackAnimator 0.1.0-alpha.3.1 — framework-independent animation controller. */
let instanceCount = 0;
class PackAnimator extends EventTarget {
  constructor(root, options = {}) {
    super();
    this.root = typeof root === 'string' ? document.querySelector(root) : root;
    if (!this.root) throw new Error('PackAnimator: root not found');
    this.options = {
      tearThreshold: 0.93,
      tearSegments: 48,
      tearMode: 'seam',
      glowEnabled: true,
      persistentTearing: true,
      bidirectionalTearing: true,
      reducedMotion: 'auto',
      ...options,
    };
    if (
      !Number.isInteger(this.options.tearSegments) ||
      this.options.tearSegments < 8 ||
      this.options.tearSegments > 200
    )
      throw new RangeError('tearSegments must be 8–200');
    if (!['seam', 'profile', 'freeform'].includes(this.options.tearMode))
      throw new RangeError('tearMode must be seam, profile or freeform');
    if (!(this.options.tearThreshold > 0 && this.options.tearThreshold <= 1))
      throw new RangeError('tearThreshold must be in (0,1]');
    this.options.theme = {
      wrapperImage: null,
      cardBackImage: null,
      foilColor: '#8b5cf6',
      cardWidth: 180,
      cardHeight: 260,
      ...options.theme,
    };
    this.options.effects = {
      glow: this.options.glowEnabled,
      debris: true,
      holographic: true,
      sound: false,
      hover: true,
      ...options.effects,
    };
    this.cards = (options.cards ?? [{ id: 'RL-001', name: 'Phoenix Dragon', symbol: '🐉' }]).map(
      (card) => ({ ...card })
    );
    if (
      !this.cards.length ||
      this.cards.some((c) => typeof c.id !== 'string' || typeof c.name !== 'string')
    )
      throw new TypeError('cards must be a nonempty array of records with string id and name');
    const { cardWidth: w, cardHeight: h } = this.options.theme;
    if (![w, h].every((v) => Number.isFinite(v) && v > 0))
      throw new RangeError('Card dimensions must be positive numbers');
    // Namespaced SVG IDs permit several packs on the same page.
    const prefix = `pa-${++instanceCount}-`;
    const ids = new Map(
      [...this.root.querySelectorAll('svg [id]')].map((el) => [el.id, prefix + el.id])
    );
    for (const el of this.root.querySelectorAll('svg *')) {
      for (const attr of [...el.attributes]) {
        if (attr.name === 'id' && ids.has(attr.value)) el.id = ids.get(attr.value);
        else if (attr.value.includes('url(#'))
          el.setAttribute(
            attr.name,
            attr.value.replace(/url\(#([^)]*)\)/g, (_, id) => `url(#${ids.get(id) ?? id})`)
          );
      }
    }
    this.$ = (name) => this.root.querySelector(`[data-part="${name}"]`);
    this.stage = this.$('stage');
    this.svg = this.$('foil');
    this.hit = this.$('hit');
    this.card = this.$('card');
    this.status = this.$('status');
    this.bar = this.$('bar');
    this.openButton = this.$('open');
    this.resetButton = this.$('reset');
    this.L = 88;
    this.R = 292;
    this.Y = 126;
    this.N = this.options.tearSegments;
    this.material = resolveMaterial(options.material);
    this.presentationLayout = options.presentation ?? 'showcase';
    if (!presentationLayouts.includes(this.presentationLayout))
      throw new RangeError('Unknown presentation layout');
    this.renderer = createFoilRenderer(
      { root: this.root, svg: this.svg, stage: this.stage },
      options.renderer
    );
    this.surface =
      this.options.tearMode === 'freeform'
        ? new SurfaceTear({ segments: this.N, resistance: this.material.resistance })
        : null;
    if (this.surface && typeof this.renderer.renderSurface !== 'function') {
      this.renderer.destroy();
      throw new TypeError('Freeform mode requires a renderer with renderSurface()');
    }
    this.torn = Array(this.N).fill(false);
    this.effort = Array(this.N).fill(0);
    this.freeformPath = Array(this.N + 1).fill(null);
    if (this.surface || this.options.tearMode === 'profile') {
      const guide = this.$('guide');
      this.originalTearHost = [
        [this.hit, 'x', this.hit.getAttribute('x')],
        [this.hit, 'width', this.hit.getAttribute('width')],
        [this.hit, 'y', this.hit.getAttribute('y')],
        [this.hit, 'height', this.hit.getAttribute('height')],
      ];
      if (guide)
        this.originalTearHost.push([guide, 'visibility', guide.getAttribute('visibility')]);
      const top = this.surface ? surfaceTearBounds.top : freeformTearBounds.minY;
      const bottom = this.surface ? surfaceTearBounds.bottom : freeformTearBounds.maxY;
      this.hit.setAttribute('y', top);
      this.hit.setAttribute('height', bottom - top);
      if (this.surface) {
        // Capture from the entire stage, not just the material. The geometry
        // engine clips raw pointer segments to the physical foil bounds.
        const { x, y, width, height } = this.svg.viewBox.baseVal;
        this.hit.setAttribute('x', x);
        this.hit.setAttribute('y', y);
        this.hit.setAttribute('width', width);
        this.hit.setAttribute('height', height);
      }
      const instructions = this.root.querySelector('h1 + p');
      if (
        instructions &&
        !instructions.children.length &&
        /^\s*Swipe across the (glowing )?seam/.test(instructions.textContent)
      ) {
        this.originalInstructions = [instructions, instructions.textContent];
        instructions.textContent = this.surface
          ? 'Start on or near the wrapper, then swipe across the foil. Connect cuts to separate a piece, or use the open button.'
          : 'Draw a curved tear across the middle of the foil.';
      }
      guide?.setAttribute('visibility', 'hidden');
    }
    this.jag = Array.from(
      { length: this.N + 1 },
      (_, i) => 3.5 * Math.sin(i * 2.37) + 2 * Math.sin(i * 5.1)
    );
    this.scheduler = getFrameScheduler();
    this.listeners = new AbortController();
    this.epoch = 0;
    this.frame = 0;
    this.particles = [];
    this.index = 0;
    this.soundEnabled = !!this.options.effects.sound;
    this.tearAudio = new TearAudio({
      enabled: this.soundEnabled,
      ...this.material.audio,
      ...options.audio,
    });
    this.tearAudio.setEnabled(this.soundEnabled);
    this.effectManager = new EffectManager(this.card, {
      pack: true,
      autoPointer: false,
      reducedMotion: this.options.reducedMotion,
      pauseOffscreen: this.options.pauseOffscreen !== false,
    });
    this.hoverLoop = this.effectManager.loop; // compatible diagnostics alias
    const fx = options.visualEffects ?? {};
    if (this.options.effects.hover && fx.hover !== false) this.use(new HoverEffect(fx.hover));
    if (this.options.effects.holographic) {
      if (fx.tilt !== false) this.use(new TiltEffect(fx.tilt));
      if (fx.holographic !== false) this.use(new HolographicEffect(fx.holographic));
    }
    if (fx.glow) this.use(new GlowEffect(fx.glow));
    if (fx.particles) this.use(new ParticleEffect(fx.particles));
    const layoutRoot = this.$('presentation') ?? document.createElement('div');
    if (!layoutRoot.parentNode) {
      layoutRoot.className = 'pa-presentation';
      layoutRoot.dataset.part = 'presentation';
      this.$('gallery').after(layoutRoot);
    }
    this.presentation = new CardPresentation(layoutRoot, this.cards, (i) => this.showCard(i), {
      layout: this.presentationLayout,
      reducedMotion: this.reduced,
    });
    this.timeline = null;
    this.configure();
    this.bind();
    this.reset();
  }
  configure() {
    const t = this.options.theme,
      scale = Math.min(184 / t.cardWidth, 260 / t.cardHeight);
    this.card.style.setProperty('--card-w', `${((t.cardWidth * scale) / 380) * 100}%`);
    this.card.style.setProperty('--card-h', `${((t.cardHeight * scale) / 420) * 100}%`);
    this.root.classList.remove('no-holo');
    this.card.style.setProperty('--pa-shine', '0');
    this.root.classList.toggle('pa-reduced', this.reduced);
    this.renderer.configure({
      theme: { ...t },
      material: { ...this.material, audio: { ...this.material.audio } },
    });
    this.setImage(this.$('back-image'), t.cardBackImage, 'Collectible card back');
    this.$('sound').checked = this.soundEnabled;
  }
  setImage(el, source, alt) {
    if (source) {
      el.src = source;
      el.alt = alt;
      el.hidden = false;
    } else {
      el.removeAttribute('src');
      el.alt = '';
      el.hidden = true;
    }
  }
  displayCard() {
    const card = this.cards[this.index];
    this.$('card-name').textContent = card.name;
    this.$('card-symbol').textContent = card.symbol ?? '✦';
    this.setImage(this.$('front-image'), card.image, card.name);
    this.$('counter').textContent = `${this.index + 1} / ${this.cards.length}`;
    this.$('prev').disabled = this.index === 0;
    this.$('next').disabled = this.index === this.cards.length - 1;
    return card;
  }
  showCard(index) {
    if (
      this.state !== 'revealed' ||
      !Number.isInteger(index) ||
      index < 0 ||
      index >= this.cards.length ||
      index === this.index
    )
      return false;
    this.index = index;
    this.untilt();
    const card = this.displayCard();
    this.presentation.select(index);
    this.status.textContent = card.name;
    if (!this.reduced) this.card.animate([{ opacity: 0.25 }, { opacity: 1 }], { duration: 260 });
    this.emit('cardchange', { cardId: card.id, index, count: this.cards.length });
    return true;
  }
  setLayout(layout) {
    this.presentation.setLayout(layout);
    this.presentationLayout = layout;
    return this;
  }
  unlockAudio() {
    this.tearAudio.unlock();
  }
  on(type, callback) {
    this.addEventListener(type, callback);
    return () => this.removeEventListener(type, callback);
  }
  emit(type, detail = {}) {
    this.dispatchEvent(
      new CustomEvent(type, { detail: { state: this.state, progress: this.progress, ...detail } })
    );
  }
  get progress() {
    if (this.surface)
      return ['opening', 'revealed'].includes(this.state) ? 1 : this.surface.progress;
    return this.torn.filter(Boolean).length / this.N;
  }
  get reduced() {
    return this.options.reducedMotion === 'auto'
      ? matchMedia('(prefers-reduced-motion: reduce)').matches
      : !!this.options.reducedMotion;
  }
  clamp(x, a, b) {
    return Math.max(a, Math.min(b, x));
  }
  point(e) {
    const p = this.svg.createSVGPoint();
    p.x = e.clientX;
    p.y = e.clientY;
    return p.matrixTransform(this.svg.getScreenCTM().inverse());
  }
  bind() {
    const listen = (el, type, fn) =>
      el.addEventListener(type, fn, { signal: this.listeners.signal });
    listen(this.hit, 'pointerdown', (e) => this.start(e));
    listen(this.hit, 'pointermove', (e) => this.move(e));
    for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'])
      listen(this.hit, event, (e) => this.end(e));
    listen(this.openButton, 'click', () => {
      this.unlockAudio();
      this.buttonOpening = true;
      this.reveal();
    });
    listen(this.$('prev'), 'click', () => this.showCard(this.index - 1));
    listen(this.$('next'), 'click', () => this.showCard(this.index + 1));
    listen(this.$('sound'), 'change', (e) => {
      this.soundEnabled = e.target.checked;
      this.tearAudio.setEnabled(this.soundEnabled);
      if (this.soundEnabled) this.unlockAudio();
    });
    listen(this.resetButton, 'click', () => this.reset());
    listen(this.card, 'pointermove', (e) => this.tilt(e));
    for (const event of ['pointerleave', 'pointerup', 'pointercancel', 'lostpointercapture'])
      listen(this.card, event, (e) => {
        if (e.pointerType !== 'mouse' || event === 'pointerleave') this.untilt();
      });
    listen(this.card, 'pointerdown', (e) => {
      if (this.state === 'revealed') {
        this.card.setPointerCapture(e.pointerId);
        this.tilt(e);
      }
    });
    listen(this.stage, 'contextmenu', (e) => e.preventDefault());
  }
  start(e) {
    if (!['sealed', 'partial'].includes(this.state) || this.active !== null || e.button !== 0)
      return;
    e.preventDefault();
    this.unlockAudio();
    const p = this.point(e);
    this.active = e.pointerId;
    this.last = p;
    this.lastTime = e.timeStamp;
    this.state = 'tearing';
    this.hit.setPointerCapture(e.pointerId);
    this.root.classList.add('dragging');
    this.shine(p);
    this.status.textContent = this.surface
      ? 'Swipe into or across the foil'
      : this.options.tearMode === 'profile'
        ? 'Draw a tear across the foil'
        : 'Slide across the foil seam';
    this.emit('tearstart');
  }
  move(e) {
    if (e.pointerId !== this.active || this.state !== 'tearing') return;
    e.preventDefault();
    const p = this.point(e);
    this.shine(p);
    const dt = Math.max(0.008, (e.timeStamp - this.lastTime) / 1000);
    this.lastTime = e.timeStamp;
    if (this.surface) {
      this.moveSurface(p, dt);
      return;
    }
    if (this.options.tearMode === 'profile') {
      this.moveFreeform(p, dt);
      return;
    }
    // A broad vertical corridor tolerates diagonal gestures, but no tearing occurs far away.
    if (Math.abs(p.y - this.Y) > 100 || Math.abs(this.last.y - this.Y) > 100) {
      this.last = p;
      return;
    }
    const a = this.clamp(this.last.x, this.L, this.R),
      b = this.clamp(p.x, this.L, this.R);
    if ((this.options.bidirectionalTearing || b >= a) && Math.abs(b - a) > 0.05) {
      const newlyTorn = tearMaterial(
        this.torn,
        this.effort,
        a,
        b,
        this.L,
        this.R,
        this.material.resistance
      );
      this.tearAudio.update({
        newSegments: newlyTorn,
        speed: Math.abs(b - a) / dt,
        totalSegments: this.N,
      });
      this.last = p;
      if (newlyTorn) this.render();
      this.status.textContent = `Torn ${Math.round(this.progress * 100)}%`;
      this.emit('tearprogress', { newSegments: newlyTorn, speed: Math.abs(b - a) / dt });
      if (this.progress >= this.options.tearThreshold) this.reveal();
    } else if (Math.abs(b - a) > 0.05) this.last = p;
  }
  moveSurface(p, dt) {
    const from = this.last;
    this.last = p;
    const { newSegments, distance } = this.surface.trace(from, p);
    if (!distance) return;
    const speed = distance / dt;
    this.tearAudio.update({ newSegments, speed, totalSegments: this.N });
    if (newSegments) this.render();
    this.status.textContent = 'Connect cuts to separate a piece';
    this.emit('tearprogress', { newSegments, speed });
    if (this.state === 'tearing' && this.surface.separated) this.reveal();
  }
  moveFreeform(p, dt) {
    const from = this.last;
    this.last = p;
    const { newSegments, distance } = traceFreeformTear({
      torn: this.torn,
      effort: this.effort,
      path: this.freeformPath,
      from,
      to: p,
      left: this.L,
      right: this.R,
      resistance: this.material.resistance,
      bidirectional: this.options.bidirectionalTearing,
    });
    if (!distance) return;
    const speed = distance / dt;
    this.tearAudio.update({ newSegments, speed, totalSegments: this.N });
    if (newSegments) this.render();
    this.status.textContent = `Torn ${Math.round(this.progress * 100)}%`;
    this.emit('tearprogress', { newSegments, speed });
    if (this.progress >= this.options.tearThreshold) this.reveal();
  }
  release() {
    const id = this.active;
    this.active = null;
    if (id !== null && this.hit.hasPointerCapture(id)) this.hit.releasePointerCapture(id);
    this.root.classList.remove('dragging');
    this.renderer.setPointer(null);
  }
  end(e) {
    if (e.pointerId !== this.active) return;
    this.release();
    this.tearAudio.stop();
    if (!this.options.persistentTearing) {
      this.torn.fill(false);
      this.effort.fill(0);
      this.freeformPath.fill(null);
      this.surface?.reset();
    }
    this.state =
      this.progress || this.surface?.hasEffort || this.effort.some((v) => v > 0)
        ? 'partial'
        : 'sealed';
    this.render();
    this.status.textContent = this.surface
      ? this.state === 'partial'
        ? 'Continue or connect existing cuts'
        : 'Ready to tear anywhere'
      : this.state === 'partial'
        ? 'Continue from any intact section'
        : 'Ready to tear';
    this.emit('tearend');
  }
  shine(p) {
    if (
      this.surface &&
      (p.x < surfaceTearBounds.left ||
        p.x > surfaceTearBounds.right ||
        p.y < surfaceTearBounds.top ||
        p.y > surfaceTearBounds.bottom)
    ) {
      this.renderer.setPointer(null);
      return;
    }
    const x = this.clamp(p.x, this.L, this.R),
      y = this.surface
        ? this.clamp(p.y, surfaceTearBounds.top, surfaceTearBounds.bottom)
        : this.options.tearMode === 'profile'
          ? this.clamp(p.y, freeformTearBounds.minY, freeformTearBounds.maxY)
          : this.clamp(p.y, this.Y - 65, this.Y + 65);
    this.renderer.setPointer({ x, y, glow: !!this.options.effects.glow });
  }
  render() {
    if (this.surface) {
      this.renderer.renderSurface(
        { ...this.surface.snapshot(), progress: this.progress },
        ['opening', 'revealed'].includes(this.state)
      );
    } else {
      const geometry = computeFoilGeometry({
        torn: this.torn,
        jag: this.jag,
        left: this.L,
        right: this.R,
        seam: this.Y,
        seamPath: this.options.tearMode === 'profile' ? this.freeformPath : undefined,
        flexibility: this.material.flexibility,
        roughness: this.material.roughness,
      });
      this.renderer.render(geometry);
    }
    this.bar.style.width = `${Math.round(this.progress * 100)}%`;
    this.$('meter').setAttribute('aria-valuenow', Math.round(this.progress * 100));
  }
  async reveal() {
    if (['opening', 'revealed', 'destroyed'].includes(this.state)) return;
    this.state = 'opening';
    const token = ++this.epoch;
    this.release();
    this.torn.fill(true);
    this.render();
    this.openButton.disabled = this.resetButton.disabled = true;
    this.root.classList.add('opening');
    this.status.textContent = 'Removing foil…';
    this.emit('tearcomplete');
    if (token !== this.epoch || this.state !== 'opening') return;
    this.renderer.beginReveal?.({ duration: 700, reducedMotion: this.reduced });
    // Button-based opening is the accessible alternative; gesture audio is not replayed at completion.
    if (this.buttonOpening) {
      this.tearAudio.grain(350, 5);
      this.buttonOpening = false;
    }
    if (!this.reduced && this.options.effects.debris) this.spawn();
    if (token !== this.epoch || this.state !== 'opening') return;
    const timeline = new Timeline({ reducedMotion: this.reduced });
    this.timeline = timeline;
    timeline.cue(
      () => {
        if (token !== this.epoch) return;
        this.renderer.setVisible(false);
        this.root.classList.add('flipped');
        this.status.textContent = 'Turning the card…';
      },
      { at: 700 }
    );
    timeline.cue(
      () => {
        if (token !== this.epoch) return;
        this.state = 'revealed';
        this.root.classList.add('revealed');
        this.effectManager.start();
        this.resetButton.disabled = false;
        const card = this.displayCard();
        this.$('gallery').hidden = this.cards.length < 2;
        this.presentation.show(this.index);
        this.status.textContent = card.name + ' — move your finger over the card';
        this.emit('reveal', {
          cardId: card.id,
          cardIds: this.cards.map((c) => c.id),
          count: this.cards.length,
        });
      },
      { at: 1480 }
    );
    await timeline.play();
    if (this.timeline === timeline) this.timeline = null;
  }
  spawn() {
    this.particles = Array.from({ length: 12 }, (_, i) => ({
      size: 3 + Math.random() * 5,
      color: i % 2 ? '#d8c6f2' : '#7752b0',
      x: this.L + Math.random() * (this.R - this.L),
      y: this.Y,
      vx: (Math.random() - 0.5) * 240,
      vy: -60 - Math.random() * 160,
      angle: 0,
      spin: (Math.random() - 0.5) * 600,
    }));
    const edges = this.surface?.snapshot().edges ?? [];
    if (edges.length) {
      for (const particle of this.particles) {
        const [a, b] = edges[Math.floor(Math.random() * edges.length)];
        const t = Math.random();
        particle.x = a[0] + t * (b[0] - a[0]);
        particle.y = a[1] + t * (b[1] - a[1]);
      }
    }
    const start = this.scheduler.now();
    let last = start;
    const tick = (now) => {
      const t = (now - start) / 1000,
        dt = Math.min(0.04, (now - last) / 1000);
      last = now;
      for (const p of this.particles) integrateBody(p, dt, 420);
      this.renderer.renderParticles(
        this.particles.map(({ size, color, x, y, angle }) => ({
          size,
          color,
          x,
          y,
          angle,
        })),
        Math.max(0, 1 - t / 1.05)
      );
      if (t < 1.05) this.frame = this.scheduler.request(tick);
      else this.clearParticles();
    };
    this.frame = this.scheduler.request(tick);
  }
  clearParticles() {
    this.scheduler.cancel(this.frame);
    this.frame = 0;
    this.particles = [];
    this.renderer.renderParticles([], 0);
  }
  use(effect) {
    this.effectManager.use(effect);
    return this;
  }
  removeEffect(name) {
    this.effectManager.remove(name);
    return this;
  }
  tilt(e) {
    if (this.state === 'revealed') this.effectManager.point(e);
  }
  untilt() {
    this.effectManager.center();
  }
  reset() {
    if (this.state === 'destroyed') return;
    this.epoch++;
    this.timeline?.cancel();
    this.timeline = null;
    this.presentation.hide();
    this.release();
    this.tearAudio.stop();
    this.buttonOpening = false;
    this.effectManager.reset();
    this.clearParticles();
    this.state = 'sealed';
    this.index = 0;
    this.displayCard();
    this.$('gallery').hidden = true;
    this.torn.fill(false);
    this.effort.fill(0);
    this.freeformPath.fill(null);
    this.surface?.reset();
    this.root.classList.remove('opening', 'flipped', 'revealed');
    this.renderer.setVisible(true);
    this.untilt();
    this.renderer.setPointer({ x: 190, y: 155, glow: false });
    this.openButton.disabled = this.resetButton.disabled = false;
    this.status.textContent = this.surface ? 'Ready to tear anywhere' : 'Ready to tear';
    this.render();
    this.emit('reset');
  }
  destroy() {
    if (this.state === 'destroyed') return;
    this.reset();
    this.listeners.abort();
    this.effectManager.destroy();
    this.presentation.destroy();
    this.tearAudio.destroy();
    this.state = 'destroyed';
    this.renderer.destroy();
    if (this.originalInstructions) {
      const [element, content] = this.originalInstructions;
      element.textContent = content;
    }
    for (const [element, name, value] of this.originalTearHost ?? []) {
      if (value === null) element.removeAttribute(name);
      else element.setAttribute(name, value);
    }
  }
}

const markup="<main data-component-root>\n  <div class=\"eyebrow\">PACKANIMATOR / BETA.2</div>\n  <h1>Collectible pack</h1>\n  <p>\n    Swipe across the seam in either direction. Pause and resume whenever you like.\n  </p>\n  <div class=\"stage\" data-part=\"stage\">\n    <div class=\"card\" data-part=\"card\">\n      <div class=\"tilt\">\n        <div class=\"inner\">\n          <div class=\"face\">\n            <img data-part=\"back-image\" hidden alt=\"\" /><span\n              style=\"font-size: 42px; font-weight: 900\"\n              >RL</span\n            ><small>COLLECTOR SERIES</small>\n          </div>\n          <div class=\"face front\">\n            <img data-part=\"front-image\" hidden alt=\"\" /><small>RL · 001</small\n            ><span class=\"art\" data-part=\"card-symbol\">🐉</span\n            ><strong data-part=\"card-name\">Phoenix Dragon</strong\n            ><small>FICTIONAL COLLECTIBLE</small>\n          </div>\n        </div>\n      </div>\n    </div>\n    <svg class=\"foil\" data-part=\"foil\" viewBox=\"0 0 380 420\" aria-hidden=\"true\">\n      <defs>\n        <linearGradient id=\"foil-metal\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\".8\">\n          <stop stop-color=\"#362254\" />\n          <stop offset=\".23\" stop-color=\"#7252a8\" />\n          <stop offset=\".42\" stop-color=\"#d1b7f2\" />\n          <stop offset=\".50\" stop-color=\"#62418a\" />\n          <stop offset=\".73\" stop-color=\"#a481d2\" />\n          <stop offset=\"1\" stop-color=\"#31204e\" />\n        </linearGradient>\n        <linearGradient id=\"curl-metal\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\">\n          <stop stop-color=\"#3a2858\" />\n          <stop offset=\".45\" stop-color=\"#f2e9ff\" />\n          <stop offset=\"1\" stop-color=\"#85749c\" />\n        </linearGradient>\n        <radialGradient\n          id=\"foil-light\"\n          data-part=\"reflection\"\n          gradientUnits=\"userSpaceOnUse\"\n          cx=\"190\"\n          cy=\"155\"\n          r=\"105\"\n        >\n          <stop stop-color=\"#fff\" stop-opacity=\".55\" />\n          <stop offset=\".4\" stop-color=\"#e5d6ff\" stop-opacity=\".17\" />\n          <stop offset=\"1\" stop-color=\"#fff\" stop-opacity=\"0\" />\n        </radialGradient>\n        <radialGradient id=\"finger-light\">\n          <stop stop-color=\"#fff\" />\n          <stop offset=\".2\" stop-color=\"#e8d3ff\" stop-opacity=\".85\" />\n          <stop offset=\"1\" stop-color=\"#b59afc\" stop-opacity=\"0\" />\n        </radialGradient>\n        <pattern id=\"foil-crimp\" width=\"5\" height=\"14\" patternUnits=\"userSpaceOnUse\">\n          <path d=\"M1 0V14\" stroke=\"#fff\" opacity=\".35\" />\n        </pattern>\n        <clipPath id=\"clip-upper\"><path data-part=\"top-path\" /></clipPath>\n        <clipPath id=\"clip-lower\"><path data-part=\"bottom-path\" /></clipPath>\n      </defs>\n      <g data-part=\"upper\">\n        <g clip-path=\"url(#clip-upper)\">\n          <rect x=\"88\" y=\"60\" width=\"204\" height=\"290\" fill=\"url(#foil-metal)\" stroke=\"#d1b7f2\" />\n          <rect x=\"88\" y=\"60\" width=\"204\" height=\"16\" fill=\"url(#foil-crimp)\" />\n          <image\n            data-part=\"wrapper-art\"\n            x=\"88\"\n            y=\"60\"\n            width=\"204\"\n            height=\"290\"\n            preserveAspectRatio=\"none\"\n            hidden\n          />\n          <rect x=\"88\" y=\"60\" width=\"204\" height=\"290\" fill=\"url(#foil-light)\" />\n        </g>\n        <path data-part=\"curl\" fill=\"url(#curl-metal)\" stroke=\"#ddcbed\" stroke-width=\".7\" />\n        <path data-part=\"edge\" stroke=\"#f7ecff\" stroke-width=\"1.3\" fill=\"none\" />\n      </g>\n      <g data-part=\"lower\" clip-path=\"url(#clip-lower)\">\n        <rect x=\"88\" y=\"60\" width=\"204\" height=\"290\" fill=\"url(#foil-metal)\" stroke=\"#d1b7f2\" />\n        <rect x=\"88\" y=\"334\" width=\"204\" height=\"16\" fill=\"url(#foil-crimp)\" />\n        <image\n          data-part=\"wrapper-art\"\n          x=\"88\"\n          y=\"60\"\n          width=\"204\"\n          height=\"290\"\n          preserveAspectRatio=\"none\"\n          hidden\n        />\n        <rect x=\"88\" y=\"60\" width=\"204\" height=\"290\" fill=\"url(#foil-light)\" />\n        <g data-part=\"wrapper-brand\" fill=\"white\" text-anchor=\"middle\">\n          <path d=\"M190 153l24 24-24 24-24-24z\" stroke=\"#f2e7ff\" fill=\"none\" stroke-width=\"2\" />\n          <path d=\"M190 163l14 14-14 14-14-14z\" fill=\"#eee2ff\" />\n          <text x=\"190\" y=\"233\" font-size=\"29\" font-weight=\"900\" letter-spacing=\"3\">RIPLAB</text>\n          <text x=\"190\" y=\"253\" font-size=\"9\" letter-spacing=\"2\">COLLECTOR SERIES</text>\n          <text x=\"190\" y=\"312\" font-size=\"9\" letter-spacing=\"1\">ONE COLLECTIBLE CARD</text>\n        </g>\n      </g>\n      <path\n        data-part=\"guide\"\n        d=\"M88 126H292\"\n        stroke=\"#e8ddff\"\n        stroke-dasharray=\"4 5\"\n        opacity=\".65\"\n      />\n      <circle data-part=\"glow\" r=\"35\" fill=\"url(#finger-light)\" opacity=\"0\" />\n      <rect\n        class=\"hit\"\n        data-part=\"hit\"\n        x=\"48\"\n        y=\"60\"\n        width=\"284\"\n        height=\"155\"\n        fill=\"transparent\"\n      /></svg\n    ><svg class=\"debris\" viewBox=\"0 0 380 420\" aria-hidden=\"true\"><g data-part=\"debris\" /></svg>\n  </div>\n  <div class=\"status\" data-part=\"status\" role=\"status\">Ready to tear</div>\n  <div\n    class=\"meter\"\n    data-part=\"meter\"\n    role=\"progressbar\"\n    aria-label=\"Tear progress\"\n    aria-valuemin=\"0\"\n    aria-valuemax=\"100\"\n    aria-valuenow=\"0\"\n  >\n    <div data-part=\"bar\"></div>\n  </div>\n  <button data-part=\"open\">Open without dragging</button\n  ><button class=\"secondary\" data-part=\"reset\">Reset</button>\n  <div class=\"gallery\" data-part=\"gallery\" hidden>\n    <button class=\"secondary\" data-part=\"prev\">Previous</button\n    ><span class=\"card-counter\" data-part=\"counter\" aria-live=\"polite\"></span\n    ><button data-part=\"next\">Next card</button>\n  </div>\n  <div class=\"pa-presentation\" data-part=\"presentation\" aria-label=\"Card collection\" hidden></div>\n  <label class=\"settings\"\n    ><input type=\"checkbox\" data-part=\"sound\" /> Enable reactive tear sound</label\n  >\n  <div class=\"foot\">ORIGINAL VECTOR ART · NO PURCHASES · NO RUNTIME DEPENDENCIES</div>\n</main>\n";
const componentCSS="* {\n  box-sizing: border-box;\n}\n:host{\n  margin: 0;\n  background: #0e101c;\n  color: #eee;\n  font:\n    15px system-ui,\n    sans-serif;\n  overscroll-behavior-x: none;\n}\nmain {\n  max-width: 550px;\n  margin: auto;\n  padding: 22px 16px;\n  text-align: center;\n}\n.eyebrow {\n  color: #b4a2df;\n  letter-spacing: 3px;\n  font-size: 10px;\n  font-weight: 700;\n}\nh1 {\n  font-size: 26px;\n  line-height: 1.1;\n  margin: 10px 0;\n}\np {\n  color: #c0b9d2;\n  font-size: 13px;\n  line-height: 1.5;\n  margin: 10px 0;\n}\n.stage {\n  width: min(100%, 380px);\n  aspect-ratio: 380/420;\n  margin: auto;\n  position: relative;\n  isolation: isolate;\n  background: radial-gradient(ellipse, #2f2349 0%, #141525 61%, transparent 78%);\n  touch-action: none;\n  overscroll-behavior: contain;\n  user-select: none;\n  -webkit-user-select: none;\n  -webkit-touch-callout: none;\n}\n.stage svg {\n  position: absolute;\n  inset: 0;\n  width: 100%;\n  height: 100%;\n  overflow: hidden;\n  touch-action: none;\n}\n.foil {\n  z-index: 2;\n  pointer-events: none;\n}\n.hit {\n  pointer-events: all;\n  cursor: grab;\n  touch-action: none;\n}\n.dragging .hit {\n  cursor: grabbing;\n}\n.debris {\n  z-index: 3;\n  pointer-events: none;\n}\n.card {\n  position: absolute;\n  left: 26%;\n  top: 19%;\n  width: 48%;\n  height: 62%;\n  perspective: 800px;\n  pointer-events: none;\n  touch-action: none;\n  --rx: 0deg;\n  --ry: 0deg;\n  --hx: 50%;\n  --hy: 50%;\n}\n.tilt {\n  position: absolute;\n  inset: 0;\n  transform: rotateX(var(--rx)) rotateY(var(--ry));\n  transform-style: preserve-3d;\n  transition: none;\n}\n.inner {\n  position: absolute;\n  inset: 0;\n  transform-style: preserve-3d;\n  transition: transform 0.75s cubic-bezier(0.25, 0.8, 0.25, 1);\n}\n.face {\n  position: absolute;\n  inset: 0;\n  border: 3px solid #aaa1e3;\n  border-radius: 12px;\n  backface-visibility: hidden;\n  display: flex;\n  flex-direction: column;\n  align-items: center;\n  justify-content: center;\n  gap: 10px;\n  overflow: hidden;\n  background: repeating-linear-gradient(45deg, #24214e 0 12px, #333068 12px 24px);\n  box-shadow: 0 10px 24px #0007;\n}\n.front {\n  transform: rotateY(180deg);\n  border-color: #e0c183;\n  background: radial-gradient(ellipse at 50% 40%, #754cb1, #1c1838 75%);\n}\n.front:after {\n  content: '';\n  position: absolute;\n  inset: 0;\n  pointer-events: none;\n  background:\n    radial-gradient(circle at var(--hx) var(--hy), #fff8, transparent 44%),\n    conic-gradient(\n      from 35deg at var(--hx) var(--hy),\n      #d6a1fb33,\n      #80d3e94a,\n      #ffdc8133,\n      #e8a5e844,\n      #d6a1fb33\n    );\n  mix-blend-mode: screen;\n  opacity: 0.8;\n}\n.art {\n  font-size: clamp(40px, 13vw, 75px);\n  line-height: 1.05;\n}\n.front small {\n  font-size: 9px;\n  letter-spacing: 1.2px;\n  color: #e9d7a4;\n}\n.front strong {\n  font-size: clamp(12px, 3.4vw, 16px);\n}\n.flipped .inner {\n  transform: rotateY(180deg);\n}\n.revealed .card {\n  pointer-events: auto;\n  cursor: grab;\n}\n.opening [data-part='upper'] {\n  animation: fly 0.68s ease-in forwards;\n  transform-origin: 190px 95px;\n}\n.opening [data-part='lower'] {\n  animation: drop 0.68s ease-in forwards;\n  transform-origin: 190px 245px;\n}\n.opening [data-part='guide'],\n.opening [data-part='hit'],\n.opening [data-part='glow'] {\n  visibility: hidden;\n}\n.opening [data-part='hit'] {\n  pointer-events: none;\n}\n@keyframes fly {\n  0% {\n    transform: rotate(0);\n  }\n  40% {\n    transform: translate(20px, -30px) rotate(15deg) scaleY(0.8);\n  }\n  100% {\n    transform: translate(125px, -150px) rotate(70deg) scaleY(0.55);\n    opacity: 0;\n  }\n}\n@keyframes drop {\n  to {\n    transform: translate(-35px, 150px) rotate(-15deg);\n    opacity: 0;\n  }\n}\n.meter {\n  height: 6px;\n  width: min(240px, 85%);\n  background: #292a3d;\n  border-radius: 9px;\n  overflow: hidden;\n  margin: 12px auto 20px;\n}\n.meter div {\n  height: 100%;\n  background: #b5a1df;\n  width: 0;\n  transition: width 0.12s;\n}\n.status {\n  min-height: 24px;\n  font-size: 13px;\n  color: #d1c4ed;\n}\nbutton {\n  font: inherit;\n  font-size: 13px;\n  font-weight: 700;\n  border: 1px solid transparent;\n  border-radius: 8px;\n  padding: 12px 17px;\n  background: #b9a6e8;\n  color: #1b152b;\n  cursor: pointer;\n  margin: 4px;\n  min-height: 44px;\n}\nbutton.secondary {\n  background: #24263a;\n  border-color: #414258;\n  color: #e4e1ee;\n}\nbutton:disabled {\n  opacity: 0.4;\n  cursor: default;\n}\nbutton:focus-visible {\n  outline: 2px solid white;\n  outline-offset: 3px;\n}\n.foot {\n  margin-top: 18px;\n  font-size: 10px;\n  color: #9b96af;\n  letter-spacing: 1px;\n}\n@media (prefers-reduced-motion: reduce) {\n  *,\n  *::before,\n  *::after {\n    animation-duration: 1ms !important;\n    transition-duration: 1ms !important;\n  }\n}\n\n/* Artwork, gallery and accessible control additions. */\n.stage {\n  touch-action: none;\n}\n.card {\n  left: 50%;\n  top: 48%;\n  width: var(--card-w, 48%);\n  height: var(--card-h, 62%);\n  transform: translate(-50%, calc(-50% + var(--float, 0px)));\n}\n.face img {\n  position: absolute;\n  inset: 0;\n  width: 100%;\n  height: 100%;\n  object-fit: fill;\n  pointer-events: none;\n}\n.face img[hidden] {\n  display: none;\n}\n.no-holo .front:after {\n  display: none;\n}\n.gallery {\n  display: flex;\n  justify-content: center;\n  align-items: center;\n  gap: 8px;\n  flex-wrap: wrap;\n}\n.gallery[hidden] {\n  display: none;\n}\n.gallery button {\n  min-width: 95px;\n}\n.card-counter {\n  font-variant-numeric: tabular-nums;\n  color: #d1c4ed;\n  font-size: 13px;\n}\n.settings {\n  display: flex;\n  justify-content: center;\n  align-items: center;\n  gap: 8px;\n  margin: 12px auto;\n  font-size: 13px;\n  color: #d1c4ed;\n}\n.settings input {\n  width: 20px;\n  height: 20px;\n  accent-color: #b9a6e8;\n}\n.pa-reduced *,\n.pa-reduced *:before,\n.pa-reduced *:after {\n  animation-duration: 1ms !important;\n  transition-duration: 1ms !important;\n}\n.artwork-label {\n  color: #c0b9d2;\n  font-size: 12px;\n}\n.stage [data-part='wrapper-art'] {\n  pointer-events: none;\n}\n.stage [data-part='wrapper-art'][hidden] {\n  display: none;\n}\n.stage .custom-art [data-part='wrapper-brand'] {\n  display: none;\n}\n.stage .custom-art [data-part='wrapper-art'] {\n  display: block;\n}\n.stage .hit {\n  touch-action: none;\n}\n.stage .card {\n  touch-action: none;\n}\n@media (max-width: 350px) {\n  main {\n    padding: 16px 8px;\n  }\n  button {\n    padding: 10px 12px;\n  }\n}\n\n/* Composable revealed-card channels; wrapper glow is separate. */\n.card {\n  transform: translate(calc(-50% + var(--pa-x, 0px)), calc(-50% + var(--float, 0px)));\n}\n.front:after {\n  opacity: var(--pa-shine, 0);\n}\n\n/* Secondary card presentations retain a single full-size inspection card. */\n.pa-presentation {\n  position: relative;\n  margin: 14px auto;\n  width: min(100%, 310px);\n  min-height: 145px;\n  isolation: isolate;\n}\n.pa-presentation[hidden] {\n  display: none;\n}\n.pa-presentation .pa-layout-card {\n  position: absolute;\n  top: 6px;\n  left: 50%;\n  width: 76px;\n  height: 108px;\n  padding: 0;\n  margin: 0;\n  transform: translateX(-50%) translate(var(--layout-x), var(--layout-y))\n    rotate(var(--layout-angle));\n  border: 1px solid #b6a6df;\n  background: #292343;\n  color: #eee;\n  border-radius: 6px;\n  box-shadow: 0 5px 12px #0008;\n  overflow: hidden;\n}\n.pa-layout-card img {\n  width: 100%;\n  height: 100%;\n  object-fit: contain;\n  display: block;\n}\n.pa-layout-card[aria-pressed='true'] {\n  outline: 2px solid #e7c878;\n  outline-offset: 2px;\n}\n.pa-layout-card:focus-visible {\n  z-index: 100 !important;\n  outline: 3px solid white;\n}\n.pa-layout-label {\n  position: absolute;\n  bottom: 0;\n  left: 0;\n  right: 0;\n  font-size: 8px;\n  background: #151020da;\n  padding: 3px;\n  line-height: 1.2;\n}\n.pa-presentation[data-layout='grid'] {\n  display: flex;\n  flex-wrap: wrap;\n  justify-content: center;\n  gap: 8px;\n  min-height: 0;\n}\n.pa-presentation[data-layout='grid'][hidden] {\n  display: none;\n}\n.pa-presentation[data-layout='grid'] .pa-layout-card {\n  position: relative;\n  top: auto;\n  left: auto;\n  transform: none;\n}\n.pa-presentation[data-layout='stack'] .pa-layout-card {\n  width: 70px;\n  height: 102px;\n}\n@media (max-width: 340px) {\n  .pa-presentation:not([data-layout='grid']) {\n    transform: scale(0.82);\n    transform-origin: top center;\n    margin-bottom: -18px;\n  }\n}\n\n:host{display:block;border-radius:16px;overflow:hidden;color:#eee}";

const packEventNames = [
  'tearstart',
  'tearprogress',
  'tearend',
  'tearcomplete',
  'reveal',
  'cardchange',
  'reset',
];
class RipPack extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this._config = null;
    this.animator = null;
  }
  static get observedAttributes() {
    return ['wrapper', 'card-back', 'sound', 'heading', 'config'];
  }
  get config() {
    return this._config;
  }
  set config(value) {
    this._config = value;
    if (this.isConnected) this.mount();
  }
  connectedCallback() {
    if (!this.animator) this.mount();
  }
  disconnectedCallback() {
    this.unmount();
  }
  attributeChangedCallback(name, oldValue, newValue) {
    if (!this.isConnected || oldValue === newValue) return;
    if (name === 'heading' && this.animator) {
      this.shadowRoot.querySelector('h1').textContent = newValue || 'Collectible pack';
      return;
    }
    this.mount();
  }
  unmount() {
    for (const off of this._off ?? []) off();
    this._off = [];
    this.animator?.destroy();
    this.animator = null;
  }
  mount() {
    this.unmount();
    const attr = this.getAttribute('config');
    const supplied = this._config ?? (attr ? JSON.parse(attr) : {});
    const options = { ...supplied, theme: { ...supplied.theme }, effects: { ...supplied.effects } };
    if (this.hasAttribute('wrapper')) options.theme.wrapperImage = this.getAttribute('wrapper');
    if (this.hasAttribute('card-back'))
      options.theme.cardBackImage = this.getAttribute('card-back');
    if (this.hasAttribute('sound')) options.effects.sound = this.getAttribute('sound') !== 'false';
    this.shadowRoot.innerHTML = `<style>${componentCSS}</style>${markup}`;
    const root = this.shadowRoot.querySelector('[data-component-root]');
    root.querySelector('h1').textContent = this.getAttribute('heading') || 'Collectible pack';
    this.animator = new PackAnimator(root, options);
    this._off = packEventNames.map((type) =>
      this.animator.on(type, (e) =>
        this.dispatchEvent(
          new CustomEvent(type, { detail: e.detail, bubbles: true, composed: true })
        )
      )
    );
  }
  use(effect) {
    if (!this.animator) throw new Error('Pack is not connected');
    this.animator.use(effect);
    return this;
  }
  removeEffect(name) {
    this.animator?.removeEffect(name);
    return this;
  }
  reveal() {
    return this.animator?.reveal();
  }
  reset() {
    this.animator?.reset();
  }
  setLayout(layout) {
    this.animator?.setLayout(layout);
    return this;
  }
  showCard(index) {
    return this.animator?.showCard(index) ?? false;
  }
  get diagnostics() {
    return this.animator
      ? { ...this.animator.hoverLoop.stats, audioGrains: this.animator.tearAudio.grains }
      : null;
  }
  get state() {
    return this.animator?.state ?? 'disconnected';
  }
  get progress() {
    return this.animator?.progress ?? 0;
  }
}
function registerRipPack() {
  if (!customElements.get('rip-pack')) customElements.define('rip-pack', RipPack);
  return customElements.get('rip-pack');
}

registerRipPack();
/** Bounded frame-interval statistics; missed slots are estimates, not compositor measurements. */
class FrameDiagnostics {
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

export { PackAnimator, integrateBody, Spring, Oscillator, FrameLoop, TearAudio, tearSoundParameters, EffectManager,
  HoverEffect,
  GlowEffect,
  TiltEffect,
  HolographicEffect,
  ParticleEffect, Timeline, Easing, CardPresentation, cardPositions, presentationLayouts, materialPresets, resolveMaterial, tearMaterial, FrameScheduler, getFrameScheduler, FrameDiagnostics, computeFoilGeometry,
  traceFreeformTear,
  resolveFreeformPath,
  freeformTearBounds, SVGFoilRenderer, createFoilRenderer, SurfaceTear, surfaceTearBounds, resolveSurfaceAppearance,
  computeSurfaceLighting,
  computeCutDeformation, RipPack, registerRipPack };
