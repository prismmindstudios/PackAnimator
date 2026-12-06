import { PackAnimator } from './pack-animator.js';
import { markup, componentCSS } from './template.js';
const packEventNames = [
  'tearstart',
  'tearprogress',
  'tearend',
  'tearcomplete',
  'reveal',
  'cardchange',
  'reset',
];
export class RipPack extends HTMLElement {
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
export function registerRipPack() {
  if (!customElements.get('rip-pack')) customElements.define('rip-pack', RipPack);
  return customElements.get('rip-pack');
}
