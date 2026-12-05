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
/* PackAnimator 0.1.0-alpha.1 — framework-independent animation controller. */
let instanceCount = 0;
export class PackAnimator extends EventTarget {
  constructor(root, options = {}) {
    super();
    this.root = typeof root === 'string' ? document.querySelector(root) : root;
    if (!this.root) throw new Error('PackAnimator: root not found');
    this.options = {
      tearThreshold: 0.93,
      tearSegments: 48,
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
    this.torn = Array(this.N).fill(false);
    this.effort = Array(this.N).fill(0);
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
    this.presentationLayout = options.presentation ?? 'showcase';
    if (!presentationLayouts.includes(this.presentationLayout))
      throw new RangeError('Unknown presentation layout');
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
    const foil = this.$('foil');
    foil.classList.toggle('custom-art', !!t.wrapperImage);
    for (const image of foil.querySelectorAll('[data-part="wrapper-art"]')) {
      if (t.wrapperImage) {
        image.setAttribute('href', t.wrapperImage);
        image.removeAttribute('hidden');
      } else {
        image.removeAttribute('href');
        image.setAttribute('hidden', '');
      }
    }
    const stops = foil.querySelectorAll('linearGradient:first-of-type stop');
    if (stops[1]) stops[1].setAttribute('stop-color', t.foilColor);
    this.setImage(this.$('back-image'), t.cardBackImage, 'Collectible card back');
    this.$('sound').checked = this.soundEnabled;
    const reflection = this.$('reflection');
    reflection
      .querySelectorAll('stop')
      .forEach((stop, i) =>
        stop.setAttribute('stop-opacity', [0.55, 0.17, 0][i] * this.material.reflectivity)
      );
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
    this.status.textContent = 'Slide across the foil seam';
    this.emit('tearstart');
  }
  move(e) {
    if (e.pointerId !== this.active || this.state !== 'tearing') return;
    e.preventDefault();
    const p = this.point(e);
    this.shine(p);
    const dt = Math.max(0.008, (e.timeStamp - this.lastTime) / 1000);
    this.lastTime = e.timeStamp;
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
  release() {
    const id = this.active;
    this.active = null;
    if (id !== null && this.hit.hasPointerCapture(id)) this.hit.releasePointerCapture(id);
    this.root.classList.remove('dragging');
    this.$('glow').setAttribute('opacity', '0');
  }
  end(e) {
    if (e.pointerId !== this.active) return;
    this.release();
    this.tearAudio.stop();
    if (!this.options.persistentTearing) {
      this.torn.fill(false);
      this.effort.fill(0);
    }
    this.state = this.progress || this.effort.some((v) => v > 0) ? 'partial' : 'sealed';
    this.render();
    this.status.textContent =
      this.state === 'partial' ? 'Continue from any intact section' : 'Ready to tear';
    this.emit('tearend');
  }
  shine(p) {
    const x = this.clamp(p.x, this.L, this.R),
      y = this.clamp(p.y, this.Y - 65, this.Y + 65);
    const glow = this.$('glow');
    glow.setAttribute('cx', x);
    glow.setAttribute('cy', y);
    glow.setAttribute('opacity', this.options.effects.glow ? '1' : '0');
    this.$('reflection').setAttribute('cx', x);
    this.$('reflection').setAttribute('cy', y);
  }
  render() {
    const top = [],
      bottom = [],
      curl = [];
    let edge = '',
      fold = '';
    // Adjacent torn intervals define a raised, locally bent edge and a curled foil underside.
    for (let i = 0; i <= this.N; i++) {
      const x = this.L + ((this.R - this.L) * i) / this.N;
      const left = i > 0 && this.torn[i - 1],
        right = i < this.N && this.torn[i];
      const cut = left || right;
      let neighbors = 0;
      for (let j = Math.max(0, i - 4); j < Math.min(this.N, i + 4); j++)
        if (this.torn[j]) neighbors++;
      const lift = cut ? (6 + neighbors * 2.7) * this.material.flexibility : 0,
        y = this.Y + (cut ? this.jag[i] * this.material.roughness : 0);
      top.push([x, y - lift]);
      bottom.push([x, y + (cut ? 3 : 0)]);
      curl.push([x, y - lift - (cut ? (5 + neighbors * 0.8) * this.material.flexibility : 0)]);
      if (right) {
        edge += (left ? 'L' : 'M') + top[i].join(',') + ' ';
        if (i + 1 <= this.N) {
          /* end point appended next pass */
        }
      }
      if (left && !right) edge += 'L' + top[i].join(',') + ' ';
    }
    const path = (points) => points.map((p) => p.join(',')).join(' L');
    this.$('top-path').setAttribute('d', `M${this.L} 60 H${this.R} L${path([...top].reverse())} Z`);
    this.$('bottom-path').setAttribute('d', `M${path(bottom)} V350 H${this.L} Z`);
    // Separate ribbons for disconnected tears; do not draw folds across intact sections.
    for (let i = 0; i < this.N; ) {
      if (!this.torn[i]) {
        i++;
        continue;
      }
      let j = i;
      while (j < this.N && this.torn[j]) j++;
      fold += `M${path(curl.slice(i, j + 1))} L${path(top.slice(i, j + 1).reverse())} Z `;
      i = j;
    }
    this.$('curl').setAttribute('d', fold);
    this.$('edge').setAttribute('d', edge);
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
        this.svg.style.visibility = 'hidden';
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
    const layer = this.$('debris');
    const ns = 'http://www.w3.org/2000/svg';
    this.particles = Array.from({ length: 12 }, (_, i) => {
      const el = document.createElementNS(ns, 'path');
      const size = 3 + Math.random() * 5;
      el.setAttribute('d', `M0 0 L${size} -2 L${size * 0.6} ${size} Z`);
      el.setAttribute('fill', i % 2 ? '#d8c6f2' : '#7752b0');
      layer.append(el);
      return {
        el,
        x: this.L + Math.random() * (this.R - this.L),
        y: this.Y,
        vx: (Math.random() - 0.5) * 240,
        vy: -60 - Math.random() * 160,
        angle: 0,
        spin: (Math.random() - 0.5) * 600,
      };
    });
    const start = this.scheduler.now();
    let last = start;
    const tick = (now) => {
      const t = (now - start) / 1000,
        dt = Math.min(0.04, (now - last) / 1000);
      last = now;
      for (const p of this.particles) {
        integrateBody(p, dt, 420);
        p.el.setAttribute('transform', `translate(${p.x} ${p.y}) rotate(${p.angle})`);
        p.el.setAttribute('opacity', Math.max(0, 1 - t / 1.05));
      }
      if (t < 1.05) this.frame = this.scheduler.request(tick);
      else this.clearParticles();
    };
    this.frame = this.scheduler.request(tick);
  }
  clearParticles() {
    this.scheduler.cancel(this.frame);
    this.frame = 0;
    for (const p of this.particles) p.el.remove();
    this.particles = [];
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
    this.root.classList.remove('opening', 'flipped', 'revealed');
    this.svg.style.visibility = '';
    this.untilt();
    this.$('reflection').setAttribute('cx', '190');
    this.$('reflection').setAttribute('cy', '155');
    this.openButton.disabled = this.resetButton.disabled = false;
    this.status.textContent = 'Ready to tear';
    this.render();
    this.emit('reset');
  }
  destroy() {
    this.reset();
    this.listeners.abort();
    this.effectManager.destroy();
    this.presentation.destroy();
    this.tearAudio.destroy();
    this.state = 'destroyed';
  }
}
