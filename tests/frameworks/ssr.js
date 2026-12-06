import assert from 'node:assert/strict';
import * as React from 'react';
import { renderToString as renderReact } from 'react-dom/server';
import * as Vue from 'vue';
import { renderToString as renderVue } from 'vue/server-renderer';
import { createReactPack, createVuePack } from 'packanimator/adapters';

assert.equal(typeof globalThis.HTMLElement, 'undefined');
const ReactPack = createReactPack(React);
const VuePack = createVuePack(Vue);
assert.equal(renderReact(React.createElement(ReactPack)), '<div></div>');
assert.equal(await renderVue(Vue.createSSRApp({ render: () => Vue.h(VuePack) })), '<div></div>');
assert.equal(typeof globalThis.customElements, 'undefined');
console.log(`SSR passed: React ${React.version}, Vue ${Vue.version}`);
