export interface Card {
  id: string;
  name: string;
  image?: string;
  symbol?: string;
}
export interface MaterialAudio {
  highpass?: number;
  lowpass?: number;
  brightness?: number;
  texture?: number;
}
export type MaterialPreset = 'foil' | 'paper' | 'plastic' | 'cardboard';
export interface SurfaceAppearanceOptions {
  curl?: number;
  crease?: number;
  holographic?: number;
}
export interface MaterialOptions {
  preset?: MaterialPreset;
  resistance?: number;
  flexibility?: number;
  reflectivity?: number;
  roughness?: number;
  audio?: MaterialAudio;
  appearance?: SurfaceAppearanceOptions | false;
}
export interface ResolvedMaterial {
  preset: MaterialPreset;
  resistance: number;
  flexibility: number;
  reflectivity: number;
  roughness: number;
  audio: Required<MaterialAudio>;
  appearance?: SurfaceAppearanceOptions | false;
}
export const materialPresets: Readonly<
  Record<MaterialPreset, Readonly<Omit<ResolvedMaterial, 'preset'>>>
>;
export function resolveMaterial(input?: MaterialPreset | MaterialOptions): ResolvedMaterial;
export function tearMaterial(
  torn: boolean[],
  effort: number[],
  a: number,
  b: number,
  left: number,
  right: number,
  resistance?: number
): number;
export interface AudioOptions extends MaterialAudio {
  enabled?: boolean;
  volume?: number;
  hold?: number;
  attack?: number;
  release?: number;
  minInterval?: number;
}
export interface TearInput {
  newSegments?: number;
  speed?: number;
  totalSegments?: number;
}
export interface TearSoundParameters {
  level: number;
  hold: number;
  cutoff: number;
}
export function tearSoundParameters(input?: TearInput, options?: AudioOptions): TearSoundParameters;
export interface PackOptions {
  tearMode?: 'seam' | 'profile' | 'freeform';
  renderer?: FoilRendererFactory;
  pauseOffscreen?: boolean;
  material?: MaterialPreset | MaterialOptions;
  tearThreshold?: number;
  tearSegments?: number;
  glowEnabled?: boolean;
  persistentTearing?: boolean;
  bidirectionalTearing?: boolean;
  reducedMotion?: boolean | 'auto';
  cards?: Card[];
  presentation?: PresentationLayout;
  theme?: {
    wrapperImage?: string | null;
    cardBackImage?: string | null;
    foilColor?: string;
    cardWidth?: number;
    cardHeight?: number;
  };
  effects?: {
    glow?: boolean;
    debris?: boolean;
    holographic?: boolean;
    sound?: boolean;
    hover?: boolean;
  };
  visualEffects?: {
    hover?: HoverOptions | false;
    glow?: GlowOptions | false;
    tilt?: TiltOptions | false;
    holographic?: HolographicOptions | false;
    particles?: ParticleOptions | false;
  };
  audio?: AudioOptions;
}
export interface PackEventDetail {
  state: string;
  progress: number;
  newSegments?: number;
  speed?: number;
  cardId?: string;
  cardIds?: string[];
  index?: number;
  count?: number;
}
export class PackAnimator extends EventTarget {
  constructor(root: string | HTMLElement, options?: PackOptions);
  readonly progress: number;
  readonly renderer: FoilRenderer;
  state: string;
  cards: Card[];
  index: number;
  on(type: string, callback: (event: CustomEvent<PackEventDetail>) => void): () => void;
  use(effect: VisualEffect): this;
  removeEffect(name: string): this;
  reveal(): Promise<void>;
  reset(): void;
  destroy(): void;
  setLayout(layout: PresentationLayout): this;
  showCard(index: number): boolean;
}
export interface Body {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle?: number;
  spin?: number;
}
export function integrateBody<T extends Body>(body: T, dt: number, gravity?: number): T;
export class Spring {
  constructor(
    value?: number,
    options?: {
      stiffness?: number;
      damping?: number;
    }
  );
  value: number;
  velocity: number;
  target: number;
  step(dt: number): number;
  reset(value?: number): void;
}
export class Oscillator {
  constructor(options?: { amplitude?: number; frequency?: number; phase?: number });
  sample(seconds: number): number;
}
export interface FrameStats {
  frames: number;
  elapsed: number;
  fps: number;
  averageUpdateMs: number;
}
export class FrameLoop {
  constructor(
    update: (dt: number, elapsed: number) => void,
    options?: {
      scheduler?: FrameScheduler;
    }
  );
  readonly running: boolean;
  readonly paused: boolean;
  readonly stats: FrameStats;
  start(): void;
  pause(): void;
  resume(): void;
  stop(): void;
}
export class TearAudio {
  constructor(options?: AudioOptions);
  readonly grains: number;
  readonly lastParameters: TearSoundParameters | null;
  readonly status:
    | AudioContextState
    | 'interrupted'
    | 'idle'
    | 'disabled'
    | 'destroyed'
    | 'unsupported'
    | 'error';
  readonly lastError: string | null;
  unlock(): Promise<boolean>;
  update(input: TearInput): boolean;
  grain(speed?: number, segments?: number): boolean;
  stop(): void;
  setEnabled(value: boolean): void;
  destroy(): void;
}
export interface EffectContext {
  dt: number;
  elapsed: number;
  pointer: {
    x: number;
    y: number;
  };
  reduced: boolean;
}
export interface EffectFrame {
  x: number;
  y: number;
  rx: number;
  ry: number;
  glow: number;
  glowColor: string;
  shine: number;
  hx: number;
  hy: number;
  particles: {
    x: number;
    y: number;
    color: string;
    opacity: number;
  }[];
}
export interface VisualEffect {
  name: string;
  update(context: EffectContext, frame: EffectFrame): void;
  reset?(): void;
  destroy?(): void;
}
export interface HoverOptions {
  amplitude?: number;
  frequency?: number;
  direction?: 'vertical' | 'horizontal';
}
export interface GlowOptions {
  color?: string;
  intensity?: number;
  pulse?: boolean;
  frequency?: number;
}
export interface TiltOptions {
  stiffness?: number;
  damping?: number;
  maxX?: number;
  maxY?: number;
}
export interface HolographicOptions {
  intensity?: number;
}
export interface ParticleOptions {
  count?: number;
  color?: string;
  speed?: number;
  radius?: number;
}
export class HoverEffect implements VisualEffect {
  constructor(options?: HoverOptions);
  name: string;
  update(context: EffectContext, frame: EffectFrame): void;
}
export class GlowEffect implements VisualEffect {
  constructor(options?: GlowOptions);
  name: string;
  update(context: EffectContext, frame: EffectFrame): void;
}
export class TiltEffect implements VisualEffect {
  constructor(options?: TiltOptions);
  name: string;
  update(context: EffectContext, frame: EffectFrame): void;
  reset(): void;
}
export class HolographicEffect implements VisualEffect {
  constructor(options?: HolographicOptions);
  name: string;
  update(context: EffectContext, frame: EffectFrame): void;
}
export class ParticleEffect implements VisualEffect {
  constructor(options?: ParticleOptions);
  name: string;
  update(context: EffectContext, frame: EffectFrame): void;
  reset(): void;
}
export class EffectManager {
  constructor(
    element: HTMLElement,
    options?: {
      reducedMotion?: boolean | 'auto';
      autoPointer?: boolean;
      pauseOffscreen?: boolean;
    }
  );
  readonly names: string[];
  readonly loop: FrameLoop;
  readonly reduced: boolean;
  reducedMotion: boolean | 'auto';
  use(effect: VisualEffect): this;
  remove(name: string): this;
  setPointer(x: number, y: number): void;
  center(): void;
  render(dt: number, elapsed: number): EffectFrame;
  sync(): void;
  start(): this;
  stop(): this;
  reset(): this;
  destroy(): void;
}
export type PresentationLayout = 'showcase' | 'stack' | 'fan' | 'grid';
export const presentationLayouts: readonly PresentationLayout[];
export function cardPositions(
  layout: PresentationLayout,
  count: number
): {
  x: number;
  y: number;
  angle: number;
}[];
export class CardPresentation {
  constructor(
    root: HTMLElement,
    cards: Card[],
    onSelect: (index: number) => void,
    options?: {
      layout?: PresentationLayout;
      reducedMotion?: boolean;
    }
  );
  setLayout(layout: PresentationLayout): this;
  select(index: number): void;
  show(index?: number): void;
  hide(): void;
  destroy(): void;
}
export const Easing: Readonly<
  Record<
    'linear' | 'easeInQuad' | 'easeOutQuad' | 'easeInOutCubic' | 'easeOutCubic',
    (t: number) => number
  >
>;
export interface TimelineClock {
  now(): number;
  request(callback: (now: number) => void): number;
  cancel(id: number): void;
}
export interface TimelineResult {
  status: 'completed' | 'cancelled';
  elapsed: number;
}
export class Timeline {
  constructor(options?: { reducedMotion?: boolean; clock?: TimelineClock });
  readonly duration: number;
  readonly elapsed: number;
  readonly state: 'idle' | 'playing' | 'paused' | 'completed' | 'cancelled' | 'failed';
  add(
    update: (
      eased: number,
      info: {
        progress: number;
        elapsed: number;
        duration: number;
      }
    ) => void,
    options?: {
      at?: number;
      duration?: number;
      easing?: keyof typeof Easing | ((t: number) => number);
    }
  ): this;
  cue(
    callback: () => void,
    options?: {
      at?: number;
    }
  ): this;
  play(): Promise<TimelineResult>;
  pause(): boolean;
  resume(): boolean;
  cancel(): boolean;
}
export interface SchedulerClock {
  now(): number;
  request(fn: (time: number) => void): number;
  cancel(id: number): void;
}
export class FrameScheduler implements SchedulerClock {
  constructor(options?: {
    clock?: SchedulerClock;
    document?: Document;
    onError?: (error: unknown) => void;
  });
  readonly pending: number;
  readonly metrics: {
    nativeFrames: number;
    callbacks: number;
  };
  now(): number;
  request(fn: (time: number) => void): number;
  cancel(id: number): void;
  setHidden(hidden: boolean): void;
  destroy(): void;
}
export function getFrameScheduler(): FrameScheduler;
export interface DiagnosticSnapshot {
  count: number;
  meanMs: number | null;
  fps: number | null;
  p50Ms: number | null;
  p95Ms: number | null;
  maxMs: number | null;
  estimatedMissed: number;
  histogram: number[];
  gestureCount: number;
  gestureP95Ms: number | null;
}
export class FrameDiagnostics {
  constructor(options?: { capacity?: number; refreshHz?: number });
  refreshHz: number;
  reset(): void;
  discontinuity(): void;
  frame(timestamp: number): void;
  gesture(ms: number): void;
  snapshot(): DiagnosticSnapshot;
}
export type FoilPoint = [number, number];
export interface FoilGeometryInput {
  torn: readonly boolean[];
  jag: readonly number[];
  left: number;
  right: number;
  seam: number;
  seamPath?: readonly (number | null)[];
  flexibility: number;
  roughness: number;
}
export interface FoilGeometry {
  progress: number;
  upper: FoilPoint[];
  lower: FoilPoint[];
  edges: FoilPoint[][];
  folds: FoilPoint[][];
}
export interface FoilRendererContext {
  root: HTMLElement;
  stage: HTMLElement;
  svg: SVGSVGElement;
}
export interface FoilRendererConfig {
  theme: Required<NonNullable<PackOptions['theme']>>;
  material: ResolvedMaterial;
}
export interface FoilPointer {
  x: number;
  y: number;
  glow: boolean;
}
export interface FoilParticle {
  size: number;
  color: string;
  x: number;
  y: number;
  angle: number;
}
export interface FoilReveal {
  duration: number;
  reducedMotion: boolean;
}
export interface FoilRenderer {
  configure(config: FoilRendererConfig): void;
  render(geometry: FoilGeometry): void;
  renderSurface?(geometry: SurfaceGeometry, opening: boolean): void;
  setPointer(pointer: FoilPointer | null): void;
  setVisible(visible: boolean): void;
  renderParticles(particles: FoilParticle[], opacity: number): void;
  beginReveal?(options: FoilReveal): void;
  destroy(): void;
}
export type FoilRendererFactory = (context: FoilRendererContext) => FoilRenderer;
export function computeFoilGeometry(input: FoilGeometryInput): FoilGeometry;
export const freeformTearBounds: Readonly<{ minY: number; maxY: number }>;
export interface FreeformTearInput {
  torn: boolean[];
  effort: number[];
  path: (number | null)[];
  from: { x: number; y: number };
  to: { x: number; y: number };
  left: number;
  right: number;
  resistance?: number;
  bidirectional?: boolean;
}
export function traceFreeformTear(input: FreeformTearInput): {
  newSegments: number;
  distance: number;
};
export function resolveFreeformPath(path: readonly (number | null)[], seam: number): number[];
export function createFoilRenderer(
  context: FoilRendererContext,
  factory?: FoilRendererFactory
): FoilRenderer;
export class SVGFoilRenderer implements FoilRenderer {
  constructor(context: FoilRendererContext);
  configure(config: FoilRendererConfig): void;
  render(geometry: FoilGeometry): void;
  renderSurface(geometry: SurfaceGeometry, opening: boolean): void;
  beginReveal(options: FoilReveal): void;
  setPointer(pointer: FoilPointer | null): void;
  setVisible(visible: boolean): void;
  renderParticles(particles: FoilParticle[], opacity: number): void;
  destroy(): void;
}

export interface SurfaceBounds {
  left: number;
  right: number;
  top: number;
  bottom: number;
}
export interface SurfaceRegion {
  cells: number;
  centroid: FoilPoint;
  polygons: FoilPoint[][];
}
export interface SurfaceGeometry {
  bounds: SurfaceBounds;
  progress: number;
  detachedFraction: number;
  separated: boolean;
  edges: FoilPoint[][];
  regions: SurfaceRegion[];
}
export const surfaceTearBounds: Readonly<SurfaceBounds>;
export class SurfaceTear {
  constructor(options?: { segments?: number; resistance?: number });
  readonly columns: number;
  readonly rows: number;
  readonly progress: number;
  readonly separated: boolean;
  readonly detachedFraction: number;
  readonly hasEffort: boolean;
  trace(
    from: { x: number; y: number },
    to: { x: number; y: number }
  ): {
    newSegments: number;
    distance: number;
  };
  snapshot(): SurfaceGeometry;
  reset(): void;
}

export interface SurfaceAppearance {
  enabled: boolean;
  curl: number;
  crease: number;
  holographic: number;
  reflectivity: number;
  roughness: number;
}
export interface SurfaceLighting {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  spectralOpacity: number;
}
export interface CutDeformation {
  folds: FoilPoint[][];
  shadows: FoilPoint[][];
  creases: FoilPoint[][];
}
export function resolveSurfaceAppearance(material: ResolvedMaterial): SurfaceAppearance;
export function computeSurfaceLighting(
  bounds: SurfaceBounds,
  appearance: SurfaceAppearance,
  pointer?: { x: number; y: number } | null
): SurfaceLighting;
export function computeCutDeformation(
  edges: readonly (readonly FoilPoint[])[],
  appearance: SurfaceAppearance
): CutDeformation;
