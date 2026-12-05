import { integrateBody, Spring, Oscillator, FrameLoop } from './physics.js';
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
export class HoverEffect {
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
export class GlowEffect {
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
export class TiltEffect {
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
export class HolographicEffect {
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
export class ParticleEffect {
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
export class EffectManager {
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
