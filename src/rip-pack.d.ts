import type {
  PackOptions,
  PackAnimator,
  FrameStats,
  VisualEffect,
  PresentationLayout,
} from './index.js';
export class RipPack extends HTMLElement {
  config: PackOptions | null;
  readonly state: string;
  readonly progress: number;
  readonly diagnostics: (FrameStats & { audioGrains: number }) | null;
  animator: PackAnimator | null;
  use(effect: VisualEffect): this;
  removeEffect(name: string): this;
  reveal(): Promise<void> | undefined;
  reset(): void;
  setLayout(layout: PresentationLayout): this;
  showCard(index: number): boolean;
}
export function registerRipPack(): CustomElementConstructor;
declare global {
  interface HTMLElementTagNameMap {
    'rip-pack': RipPack;
  }
}
