import { SVGFoilRenderer } from './foil-renderer.js';
import {
  computeCutDeformation,
  computeSurfaceLighting,
  resolveSurfaceAppearance,
} from './surface-appearance.js';
import { getFrameScheduler } from './scheduler.js';

const canvasSVG = 'http://www.w3.org/2000/svg';
const canvasWidth = 380;
const canvasHeight = 420;

function canvasPaths(ctx, paths, close = false) {
  ctx.beginPath();
  for (const points of paths) {
    if (!points.length) continue;
    ctx.moveTo(...points[0]);
    for (const point of points.slice(1)) ctx.lineTo(...point);
    if (close) ctx.closePath();
  }
}

/** Optional Canvas 2D material surface; SVG still owns the gesture host and debris. */
export class CanvasFoilRenderer extends SVGFoilRenderer {
  constructor(context, { pixelRatio = 2 } = {}) {
    super(context);
    if (!Number.isFinite(pixelRatio) || pixelRatio < 1 || pixelRatio > 3)
      throw new RangeError('pixelRatio must be between 1 and 3');
    this.ratio = pixelRatio;
    this.doc = this.svg.ownerDocument;
    this.scheduler = getFrameScheduler();
    this.frame = 0;
    this.phase = 0;
    this.backend = 'svg';
    this.disposed = false;
  }

  configure(config) {
    super.configure(config);
    this.theme = config.theme;
    this.appearance = resolveSurfaceAppearance(config.material);
    this.gap = 1.5 + 1.5 * config.material.flexibility;
    if (this.image) this.image.onload = null;
    this.image = null;
    if (this.theme.wrapperImage) {
      const image = this.doc.createElement('img');
      this.image = image;
      image.onload = () => {
        if (!this.disposed && this.image === image && this.geometry) this.draw();
      };
      image.src = this.theme.wrapperImage;
    }
  }

  createCanvas() {
    const canvas = this.doc.createElement('canvas');
    canvas.width = Math.round(canvasWidth * this.ratio);
    canvas.height = Math.round(canvasHeight * this.ratio);
    canvas.style.cssText = 'display:block;width:100%;height:100%;pointer-events:none';
    return canvas;
  }

  initializeCanvas() {
    if (this.host) return true;
    if (this.unavailable) return false;
    const canvas = this.createCanvas();
    const sheet = this.createCanvas();
    const ctx = canvas.getContext('2d');
    const sheetCtx = sheet.getContext('2d');
    if (!ctx || !sheetCtx) {
      this.unavailable = true;
      return false;
    }
    this.canvas = canvas;
    this.sheet = sheet;
    this.ctx = ctx;
    this.sheetCtx = sheetCtx;
    this.host = this.doc.createElementNS(canvasSVG, 'foreignObject');
    for (const [key, value] of Object.entries({
      x: 0,
      y: 0,
      width: canvasWidth,
      height: canvasHeight,
      'pointer-events': 'none',
      'data-canvas-surface': '',
    })) {
      this.host.setAttribute(key, value);
    }
    this.host.append(canvas);
    this.original = ['upper', 'lower'].map((name) => {
      const node = this.part(name);
      const display = node.style.display;
      node.style.display = 'none';
      return [node, display];
    });
    this.svg.insertBefore(this.host, this.part('guide') ?? this.part('hit'));
    this.backend = 'canvas';
    return true;
  }

  renderSurface(geometry, opening) {
    if (!this.initializeCanvas()) {
      super.renderSurface(geometry, opening);
      return;
    }
    this.cancelFrame();
    this.phase = 0;
    this.geometry = geometry;
    this.opening = opening;
    this.deformation = computeCutDeformation(geometry.edges, this.appearance);
    this.draw();
  }

  setPointer(pointer) {
    super.setPointer(pointer);
    if (pointer) this.lightPointer = { x: pointer.x, y: pointer.y };
    if (this.geometry && !this.opening) this.draw();
  }

  clear(ctx, canvas) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(canvas.width / canvasWidth, 0, 0, canvas.height / canvasHeight, 0, 0);
  }

  drawSheet() {
    const ctx = this.sheetCtx;
    const { bounds, edges } = this.geometry;
    const { left, right, top, bottom } = bounds;
    const w = right - left;
    const h = bottom - top;
    this.clear(ctx, this.sheet);
    ctx.save();
    ctx.beginPath();
    ctx.rect(left, top, w, h);
    ctx.clip();
    const metal = ctx.createLinearGradient(left, top, right, bottom);
    let foilColor = this.theme.foilColor;
    try {
      ctx.createLinearGradient(0, 0, 1, 1).addColorStop(0, foilColor);
    } catch {
      foilColor = '#8b5cf6';
    }
    for (const [offset, color] of [
      [0, '#362254'],
      [0.25, foilColor],
      [0.45, '#d1b7f2'],
      [0.65, '#62418a'],
      [1, '#31204e'],
    ])
      metal.addColorStop(offset, color);
    ctx.fillStyle = metal;
    ctx.fillRect(left, top, w, h);
    if (this.image?.complete && this.image.naturalWidth) {
      ctx.drawImage(this.image, left, top, w, h);
    } else {
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 24px system-ui';
      ctx.textAlign = 'center';
      ctx.fillText('RIPLAB', (left + right) / 2, (top + bottom) / 2 + 28);
    }
    ctx.strokeStyle = '#ffffff44';
    ctx.lineWidth = 1;
    for (let x = left + 1; x < right; x += 5) {
      canvasPaths(ctx, [
        [
          [x, top],
          [x, top + 14],
        ],
        [
          [x, bottom - 14],
          [x, bottom],
        ],
      ]);
      ctx.stroke();
    }
    const pointer = this.lightPointer ?? { x: 190, y: 155 };
    const reflection = ctx.createRadialGradient(pointer.x, pointer.y, 0, pointer.x, pointer.y, 105);
    reflection.addColorStop(0, `rgba(255,255,255,${0.45 * this.surfaceMaterial.reflectivity})`);
    reflection.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = reflection;
    ctx.fillRect(left, top, w, h);
    const light = computeSurfaceLighting(bounds, this.appearance, pointer);
    if (light.spectralOpacity) {
      const spectral = ctx.createLinearGradient(light.x1, light.y1, light.x2, light.y2);
      for (const [at, color] of [
        [0, '#80eaff00'],
        [0.28, '#6764ff22'],
        [0.42, '#82eafab3'],
        [0.49, '#caffb2'],
        [0.55, '#ffe5aadd'],
        [0.63, '#fda2eeb3'],
        [0.8, '#8d8dff22'],
        [1, '#80eaff00'],
      ])
        spectral.addColorStop(at, color);
      ctx.globalAlpha = light.spectralOpacity;
      ctx.fillStyle = spectral;
      ctx.fillRect(left, top, w, h);
      ctx.globalAlpha = 1;
    }
    const { folds, shadows, creases } = this.deformation;
    for (const [paths, color, alpha] of [
      [shadows, '#170e24', 0.28 + this.appearance.curl * 0.25],
      [folds, '#f4e8ff', 0.13 + this.appearance.reflectivity * 0.37],
    ]) {
      canvasPaths(ctx, paths, true);
      ctx.fillStyle = color;
      ctx.globalAlpha = alpha;
      ctx.fill();
    }
    ctx.globalAlpha = this.appearance.crease * 0.54;
    canvasPaths(ctx, creases);
    ctx.strokeStyle = '#221530';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.globalAlpha = 1;
    canvasPaths(ctx, edges);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#f2dcff';
    ctx.lineWidth = this.gap + 2;
    ctx.stroke();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.lineWidth = this.gap;
    ctx.stroke();
    ctx.restore();
  }

  draw(rebuild = true) {
    if (!this.geometry || this.disposed || !this.ctx) return;
    if (rebuild) this.drawSheet();
    const ctx = this.ctx;
    this.clear(ctx, this.canvas);
    if (!this.opening || this.phase === 0) {
      ctx.drawImage(this.sheet, 0, 0, canvasWidth, canvasHeight);
      return;
    }
    const t = this.phase;
    const regions = [...this.geometry.regions].sort((a, b) => b.cells - a.cells);
    const pieces = regions.slice(0, 31);
    if (regions.length > 31)
      pieces.push({ centroid: [190, 205], polygons: regions.slice(31).flatMap((r) => r.polygons) });
    for (const {
      centroid: [x, y],
      polygons,
    } of pieces) {
      let dx = x - 190;
      let dy = y - 205;
      if (Math.hypot(dx, dy) < 1) dy = -1;
      const scale = 180 / Math.hypot(dx, dy);
      ctx.save();
      ctx.globalAlpha = 1 - t;
      ctx.translate(x + dx * scale * t, y + dy * scale * t);
      ctx.rotate(((dx < 0 ? -1 : 1) * t * Math.PI) / 10);
      ctx.scale(1 - 0.12 * t * this.appearance.curl, 1 - 0.22 * t * this.appearance.curl);
      ctx.translate(-x, -y);
      canvasPaths(ctx, polygons, true);
      ctx.clip();
      ctx.drawImage(this.sheet, 0, 0, canvasWidth, canvasHeight);
      ctx.restore();
    }
  }

  beginReveal(options) {
    if (this.backend !== 'canvas') return super.beginReveal(options);
    this.cancelFrame();
    if (options.reducedMotion) return;
    const start = this.scheduler.now();
    const tick = (now) => {
      this.frame = 0;
      this.phase = Math.min(1, Math.max(0, (now - start) / Math.max(1, options.duration))) ** 2;
      this.draw(false);
      if (this.phase < 1) this.frame = this.scheduler.request(tick);
    };
    this.frame = this.scheduler.request(tick);
  }

  cancelFrame() {
    if (this.frame) this.scheduler.cancel(this.frame);
    this.frame = 0;
  }

  setVisible(visible) {
    if (!visible) this.cancelFrame();
    super.setVisible(visible);
  }

  destroy() {
    if (this.disposed) return;
    this.disposed = true;
    this.cancelFrame();
    if (this.image) this.image.onload = null;
    this.host?.remove();
    for (const [node, display] of this.original ?? []) node.style.display = display;
    this.geometry = this.canvas = this.sheet = this.ctx = this.sheetCtx = null;
    super.destroy();
  }
}
