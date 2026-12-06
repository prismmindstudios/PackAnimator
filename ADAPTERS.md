# Optional renderers and framework adapters (alpha.6)

The SVG renderer, native component, core entry and standalone bundle remain the defaults. Optional ESM modules are explicit imports, with no third-party runtime dependencies. Serve `demo/canvas-lab.html` over HTTP to compare the backends. Studio still uses the default SVG renderer.

## Canvas 2D

```js
import 'packanimator/browser';
import { CanvasFoilRenderer } from 'packanimator/canvas';

const pack = document.querySelector('rip-pack');
pack.config = {
  tearMode: 'freeform',
  renderer: (context) => new CanvasFoilRenderer(context, { pixelRatio: 2 }),
};
```

The renderer consumes existing surface snapshots. It rasterizes artwork, lighting, cut-edge shading and the tear mask, then clips disconnected regions for independent reveal animations. The SVG host still handles pointer input, glow, debris and visibility. It is not a pure Canvas UI or a WebGL backend. `pixelRatio` is bounded to 1–3; default 2. Canvas 2D unavailability and seam/profile mode use SVG instead; `backend` reports the active backend. Artwork loads asynchronously; failed artwork loads use the built-in foil. Cross-origin artwork may taint the canvas; no pixel readback or screenshot export is required by the renderer. The rendering is an approximation and is not pixel-identical to SVG. No performance advantage is asserted without benchmarking.

## Native lifecycle adapter

```js
import 'packanimator/browser';
import { mountPack } from 'packanimator/adapters';
const mounted = mountPack(document.querySelector('#host'), {
  config: { tearMode: 'freeform' },
  onEvent: (event) => console.log(event.type, event.detail),
});
mounted.update({ onEvent: (event) => console.log(event.detail) });
mounted.destroy();
```

The adapter owns only the element it mounts. Destroy is idempotent. A changed configuration identity resets the pack. Heading and callback updates preserve the mounted controller, including partial tears. An omitted or empty heading restores the default heading. Keep configuration objects stable and replace them intentionally. Updating only the callback does not reset. Import/register the web component on the client before mounting; optional modules themselves are safe to import on the server. No framework code is loaded by PackAnimator.

## React

```jsx
import * as React from 'react';
import 'packanimator/browser'; // client-only entry
import { createReactPack } from 'packanimator/adapters';
const Pack = createReactPack(React);
const config = { tearMode: 'freeform' };
export default function Example() {
  return <Pack config={config} onEvent={(e) => console.log(e.type)} />;
}
```

The factory uses `useRef` and `useEffect` for lifecycle ownership and updates. For SSR, keep browser registration in a client-only boundary. React is supplied by the application; framework-specific integration builds are not bundled.

## Vue 3

```js
import * as Vue from 'vue';
import 'packanimator/browser'; // client-only entry
import { createVuePack } from 'packanimator/adapters';
const Pack = createVuePack(Vue);
const config = { tearMode: 'freeform' };
Vue.createApp({ render: () => Vue.h(Pack, { config }) }).mount('#app');
```

The adapter uses `onMounted`, a shallow `watch`, and `onBeforeUnmount`. Replace configuration rather than deeply mutating it. Vue is supplied by the application. No framework runtime is bundled. Beta.1 adds a real-framework CI gate using an installed package tarball, React 18/19 development StrictMode and Vue 3. Run `npm run build` then `npm run test:frameworks` (registry access and Playwright Chromium required). Set `PACK_REACT_VERSION=18.3.1` to exercise React 18 instead of the default React 19. The gate also checks server rendering and cleanup; its results must pass before release acceptance. Framework-specific runtime dependencies are installed only in a temporary consumer directory.
