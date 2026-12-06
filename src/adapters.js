const defaultPackConfig = Object.freeze({});
const packEvents = [
  'tearstart',
  'tearprogress',
  'tearend',
  'tearcomplete',
  'reveal',
  'cardchange',
  'reset',
];

/** Mount one owned custom element; the caller registers rip-pack in its browser entry. */
export function mountPack(
  host,
  { config = defaultPackConfig, heading = 'Collectible pack', onEvent } = {}
) {
  const doc = host?.ownerDocument;
  if (!doc?.defaultView?.customElements.get('rip-pack'))
    throw new Error('Register rip-pack before mounting (import packanimator/browser)');
  const element = doc.createElement('rip-pack');
  let callback = onEvent;
  let currentConfig = config ?? defaultPackConfig;
  let currentHeading = heading || 'Collectible pack';
  let disposed = false;
  const listener = (event) => callback?.(event);
  for (const type of packEvents) element.addEventListener(type, listener);
  element.setAttribute('heading', currentHeading);
  element.config = currentConfig;
  host.append(element);
  return {
    element,
    update(next = {}) {
      if (disposed) return;
      if (Object.hasOwn(next, 'onEvent')) callback = next.onEvent;
      if (Object.hasOwn(next, 'config') && (next.config ?? defaultPackConfig) !== currentConfig) {
        currentConfig = next.config ?? defaultPackConfig;
        element.config = currentConfig;
      }
      if (Object.hasOwn(next, 'heading')) {
        const heading = next.heading || 'Collectible pack';
        if (heading !== currentHeading) {
          currentHeading = heading;
          element.setAttribute('heading', currentHeading);
        }
      }
    },
    destroy() {
      if (disposed) return;
      disposed = true;
      for (const type of packEvents) element.removeEventListener(type, listener);
      element.remove();
      callback = undefined;
    },
  };
}

/** Inject React instead of bundling it; use a stable config identity to avoid resets. */
export function createReactPack(React) {
  const { createElement, useRef, useEffect } = React;
  return function ReactPack({ config, heading, onEvent, className, style }) {
    const host = useRef(null);
    const mount = useRef(null);
    const initial = useRef({ config, heading, onEvent });
    useEffect(() => {
      mount.current = mountPack(host.current, initial.current);
      return () => {
        mount.current?.destroy();
        mount.current = null;
      };
    }, []);
    useEffect(() => {
      mount.current?.update({ config, heading: heading ?? 'Collectible pack', onEvent });
    }, [config, heading, onEvent]);
    return createElement('div', { ref: host, className, style });
  };
}

/** Inject Vue 3 composition functions; changes are shallow/identity-based. */
export function createVuePack(Vue) {
  const { defineComponent, h, ref, onMounted, onBeforeUnmount, watch } = Vue;
  return defineComponent({
    name: 'PackAnimatorPack',
    props: { config: Object, heading: String, onEvent: Function },
    setup(props) {
      const host = ref(null);
      let mount;
      const options = () => ({
        config: props.config,
        heading: props.heading ?? 'Collectible pack',
        onEvent: props.onEvent,
      });
      onMounted(() => {
        mount = mountPack(host.value, options());
      });
      watch(
        () => [props.config, props.heading, props.onEvent],
        () => mount?.update(options())
      );
      onBeforeUnmount(() => {
        mount?.destroy();
        mount = null;
      });
      return () => h('div', { ref: host });
    },
  });
}
