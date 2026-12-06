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
export class SVGSurfaceLayer {
  constructor(renderer, wireframe = false) {
    const { svg } = renderer;
    this.svg = svg;
    this.doc = svg.ownerDocument;
    this.wireframe = wireframe;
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
    this.layer = surfaceNode(this.doc, 'g', { 'data-surface-layer': '', 'pointer-events': 'none' });
    svg.insertBefore(this.layer, renderer.part('guide') ?? renderer.part('hit'));
    this.clips = [];
    this.pieces = [];
    this.animations = [];
    this.opening = false;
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
    this.pieces.push({ outer, edge, centroid: region.centroid });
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
    for (const { edge } of this.pieces) edge.setAttribute('d', cuts);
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
      this.animations.push(
        outer.animate(
          [
            { transform: 'translate(0px, 0px)', opacity: 1 },
            {
              transform: `translate(${dx * scale}px, ${dy * scale}px) rotate(${dx < 0 ? -18 : 18}deg)`,
              opacity: 0,
            },
          ],
          { duration, easing: 'ease-in', fill: 'forwards' }
        )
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
