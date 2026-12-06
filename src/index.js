export { PackAnimator } from './pack-animator.js';
export { integrateBody, Spring, Oscillator, FrameLoop } from './physics.js';
export { TearAudio, tearSoundParameters } from './tear-audio.js';
export {
  EffectManager,
  HoverEffect,
  GlowEffect,
  TiltEffect,
  HolographicEffect,
  ParticleEffect,
} from './effects.js';
export { Timeline, Easing } from './timeline.js';
export { CardPresentation, cardPositions, presentationLayouts } from './presentation.js';
export { materialPresets, resolveMaterial, tearMaterial } from './materials.js';
export { FrameScheduler, getFrameScheduler } from './scheduler.js';
export { FrameDiagnostics } from './diagnostics.js';
export {
  computeFoilGeometry,
  traceFreeformTear,
  resolveFreeformPath,
  freeformTearBounds,
} from './foil-geometry.js';
export { SVGFoilRenderer, createFoilRenderer } from './foil-renderer.js';
export { SurfaceTear, surfaceTearBounds } from './surface-tear.js';
export {
  resolveSurfaceAppearance,
  computeSurfaceLighting,
  computeCutDeformation,
} from './surface-appearance.js';
