import type { PackOptions, PackEventDetail } from './index.js';
import type { RipPack } from './rip-pack.js';

export interface PackMountOptions {
  config?: PackOptions;
  heading?: string;
  onEvent?: (event: CustomEvent<PackEventDetail>) => void;
}
export interface MountedPack {
  readonly element: RipPack;
  update(options?: PackMountOptions): void;
  destroy(): void;
}
export function mountPack(host: HTMLElement, options?: PackMountOptions): MountedPack;
export interface ReactPackProps extends PackMountOptions {
  className?: string;
  style?: Record<string, string | number>;
}
/** Framework types are intentionally external; the injected runtime is not bundled. */
export function createReactPack(react: {
  createElement: (...args: any[]) => any;
  useRef: (...args: any[]) => any;
  useEffect: (...args: any[]) => any;
}): (props: ReactPackProps) => any;
export function createVuePack<V>(vue: {
  defineComponent: (...args: any[]) => V;
  h: (...args: any[]) => any;
  ref: (...args: any[]) => any;
  onMounted: (...args: any[]) => any;
  onBeforeUnmount: (...args: any[]) => any;
  watch: (...args: any[]) => any;
}): V;
