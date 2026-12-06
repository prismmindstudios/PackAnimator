import { Spring, type PackOptions } from 'packanimator';
import { Timeline } from 'packanimator/timeline';
import { resolveMaterial } from 'packanimator/materials';
import { RipPack, registerRipPack } from 'packanimator/browser';
import { registerRipPack as explicitRegister } from 'packanimator/component';
import { PackAnimator as BundledController } from 'packanimator/bundle';
const options: PackOptions = { material: 'foil' };
const spring = new Spring(0);
const timeline = new Timeline();
const material = resolveMaterial(options.material);
const component: RipPack = document.createElement('rip-pack');
component.config = options;
void [spring, timeline, material, registerRipPack, explicitRegister, BundledController];

import { SVGFoilRenderer, type FoilRendererFactory } from 'packanimator/renderer';
import { computeFoilGeometry } from 'packanimator/geometry';
const renderer: FoilRendererFactory = (context) => new SVGFoilRenderer(context);
const rendererOptions: PackOptions = { renderer };
const geometry = computeFoilGeometry({
  torn: [false],
  jag: [0, 0],
  left: 88,
  right: 292,
  seam: 126,
  flexibility: 1,
  roughness: 1,
});
void [rendererOptions, geometry];

import { SurfaceTear, type SurfaceGeometry } from 'packanimator/surface';
const surface = new SurfaceTear({ segments: 48 });
surface.trace({ x: 190, y: 60 }, { x: 190, y: 350 });
const surfaceGeometry: SurfaceGeometry = surface.snapshot();
const freeformOptions: PackOptions = { tearMode: 'freeform', renderer };
void [surfaceGeometry, freeformOptions];

import {
  computeCutDeformation,
  computeSurfaceLighting,
  resolveSurfaceAppearance,
} from 'packanimator/appearance';
const finish = resolveSurfaceAppearance(
  resolveMaterial({ preset: 'foil', appearance: { curl: 0.8 } })
);
const lighting = computeSurfaceLighting(surfaceGeometry.bounds, finish, { x: 190, y: 205 });
const deformation = computeCutDeformation(surfaceGeometry.edges, finish);
void [lighting, deformation];
