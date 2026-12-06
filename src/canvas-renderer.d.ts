import { SVGFoilRenderer } from './index.js';
import type { FoilRendererContext } from './index.js';

export interface CanvasRendererOptions {
  pixelRatio?: number;
}
export class CanvasFoilRenderer extends SVGFoilRenderer {
  constructor(context: FoilRendererContext, options?: CanvasRendererOptions);
  readonly backend: 'canvas' | 'svg';
}
