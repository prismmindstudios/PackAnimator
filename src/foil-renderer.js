import { SVGSurfaceLayer } from './surface-renderer.js';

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
export function createFoilRenderer(context, factory = (host) => new SVGFoilRenderer(host)) {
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
export class SVGFoilRenderer {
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
