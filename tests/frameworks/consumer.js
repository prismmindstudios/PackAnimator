import * as React from 'react';
import { createRoot } from 'react-dom/client';
import * as Vue from 'vue';
import 'packanimator/browser';
import { createReactPack, createVuePack } from 'packanimator/adapters';
import { CanvasFoilRenderer } from 'packanimator/canvas';

const assert = (condition, message) => {
  if (!condition) throw new Error(message);
};

async function until(predicate, message) {
  const deadline = performance.now() + 5000;
  while (!predicate()) {
    if (performance.now() > deadline) throw new Error(message);
    await new Promise((resolve) => requestAnimationFrame(resolve));
  }
}

const config = {
  tearMode: 'freeform',
  reducedMotion: true,
  effects: { sound: false },
  renderer: (context) => new CanvasFoilRenderer(context),
};
const ReactPack = createReactPack(React);
const VuePack = createVuePack(Vue);

async function exercise(name, host, update, unmount) {
  await until(() => host.querySelector('rip-pack')?.state === 'sealed', `${name}: mount`);
  assert(host.querySelectorAll('rip-pack').length === 1, `${name}: duplicate component`);
  const pack = host.querySelector('rip-pack');
  const first = pack.animator;
  assert(first.renderer.backend === 'canvas', `${name}: Canvas integration`);
  const firstEvents = [];
  const secondEvents = [];
  const onFirst = (event) => firstEvents.push(event.type);
  const onSecond = (event) => secondEvents.push(event.type);
  update({ config, heading: 'First', onEvent: onFirst });
  await until(() => pack.getAttribute('heading') === 'First', `${name}: first update`);
  await pack.reveal();
  await until(() => pack.state === 'revealed', `${name}: reveal`);
  assert(firstEvents.includes('reveal'), `${name}: first callback`);
  update({ config, heading: 'Renamed', onEvent: onSecond });
  await until(() => pack.getAttribute('heading') === 'Renamed', `${name}: heading update`);
  assert(pack.animator === first && pack.state === 'revealed', `${name}: heading lost state`);
  assert(pack.shadowRoot.querySelector('h1').textContent === 'Renamed', `${name}: heading text`);
  pack.reset();
  assert(secondEvents.includes('reset'), `${name}: second callback`);
  assert(!firstEvents.includes('reset'), `${name}: stale callback`);
  const replacement = { ...config, tearMode: 'seam' };
  update({ config: replacement });
  await until(() => pack.animator !== first, `${name}: replacement config`);
  assert(first.state === 'destroyed', `${name}: old controller cleanup`);
  assert(pack.animator.options.tearMode === 'seam', `${name}: updated options`);
  assert(pack.animator.renderer.backend === 'svg', `${name}: SVG fallback`);
  assert(pack.getAttribute('heading') === 'Collectible pack', `${name}: default heading`);
  pack.reset();
  assert(secondEvents.filter((type) => type === 'reset').length === 1, `${name}: removed callback`);
  const last = pack.animator;
  unmount();
  await until(() => !host.querySelector('rip-pack'), `${name}: unmount`);
  assert(last.state === 'destroyed', `${name}: unmount cleanup`);
}

window.runFrameworkChecks = async () => {
  const reactHost = document.querySelector('#react');
  const reactRoot = createRoot(reactHost);
  const updateReact = (props) =>
    reactRoot.render(
      React.createElement(React.StrictMode, null, React.createElement(ReactPack, props))
    );
  updateReact({ config });
  await exercise('React StrictMode', reactHost, updateReact, () => reactRoot.unmount());

  const vueHost = document.querySelector('#vue');
  const props = Vue.shallowRef({ config });
  const app = Vue.createApp({ render: () => Vue.h(VuePack, props.value) });
  app.mount(vueHost);
  await exercise(
    'Vue',
    vueHost,
    (next) => (props.value = next),
    () => app.unmount()
  );
  return { react: React.version, vue: Vue.version, passed: true };
};
