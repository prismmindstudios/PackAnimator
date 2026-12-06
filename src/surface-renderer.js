import {
  computeCutDeformation,
  computeSurfaceLighting,
  resolveSurfaceAppearance,
} from './surface-appearance.js';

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
