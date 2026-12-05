/** Presentation strategies return normalized offsets and angles for thumbnail cards. */
export const presentationLayouts = Object.freeze(['showcase', 'stack', 'fan', 'grid']);
export function cardPositions(layout, count) {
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
export class CardPresentation {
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
