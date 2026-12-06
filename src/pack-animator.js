import { getFrameScheduler } from './scheduler.js';
import { Timeline } from './timeline.js';
import { CardPresentation, presentationLayouts } from './presentation.js';
import { integrateBody } from './physics.js';
import {
  EffectManager,
  HoverEffect,
  GlowEffect,
  TiltEffect,
  HolographicEffect,
  ParticleEffect,
} from './effects.js';
import { TearAudio } from './tear-audio.js';
import { resolveMaterial, tearMaterial } from './materials.js';
import { computeFoilGeometry, traceFreeformTear, freeformTearBounds } from './foil-geometry.js';
import { createFoilRenderer } from './foil-renderer.js';
import { SurfaceTear, surfaceTearBounds } from './surface-tear.js';
/* PackAnimator 0.1.0-alpha.3.1 — framework-independent animation controller. */
let instanceCount = 0;
export class PackAnimator extends EventTarget {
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
