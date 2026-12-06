import { SVGFoilRenderer } from '../src/index.js';

/** Reference surface adapter: draw the geometry directly rather than using foil clips. */
export class WireframeFoilRenderer extends SVGFoilRenderer {
  constructor(context) {
    super(context);
    this.upper = this.part('upper');
    this.lower = this.part('lower');
    this.originalClip = this.lower.getAttribute('clip-path');
    this.originalChildren = [...this.upper.children, ...this.lower.children].map((node) => ({
      node,
      display: node.style.display,
    }));
    for (const { node } of this.originalChildren) node.style.display = 'none';
    this.lower.removeAttribute('clip-path');
    this.layers = [this.makeLayer(this.upper), this.makeLayer(this.lower)];
  }

  makeLayer(parent) {
    const layer = parent.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'g');
    layer.dataset.rendererLayer = 'wireframe';
    parent.append(layer);
    return layer;
  }

  draw(layer, tag, points, fill, stroke) {
    const node = layer.ownerDocument.createElementNS('http://www.w3.org/2000/svg', tag);
    node.setAttribute('points', points.map((point) => point.join(',')).join(' '));
    node.setAttribute('fill', fill);
    node.setAttribute('stroke', stroke);
    node.setAttribute('stroke-width', '1.5');
    layer.append(node);
  }

  render(geometry) {
    this.geometry = geometry;
    const [upper, lower] = this.layers;
    upper.replaceChildren();
    lower.replaceChildren();
    this.draw(upper, 'polygon', geometry.upper, '#123b4b', '#67e8f9');
    this.draw(lower, 'polygon', geometry.lower, '#123b4b', '#67e8f9');
    for (const fold of geometry.folds) this.draw(upper, 'polygon', fold, '#31556a', '#fbbf24');
    for (const edge of geometry.edges) this.draw(upper, 'polyline', edge, 'none', '#fbbf24');
  }

  renderSurface(geometry, opening) {
    super.renderSurface(geometry, opening, true);
  }

  destroy() {
    super.destroy();
    if (this.geometry) super.render(this.geometry);
    for (const layer of this.layers) layer.remove();
    for (const { node, display } of this.originalChildren) node.style.display = display;
    if (this.originalClip !== null) this.lower.setAttribute('clip-path', this.originalClip);
  }
}
