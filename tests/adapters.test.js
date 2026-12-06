import test from 'node:test';
import assert from 'node:assert/strict';
import { mountPack, createReactPack, createVuePack } from 'packanimator/adapters';
import { CanvasFoilRenderer } from 'packanimator/canvas';

function fakeHost() {
  const children = [];
  return {
    ownerDocument: {
      defaultView: { customElements: { get: () => function Registered() {} } },
      createElement() {
        const element = new EventTarget();
        element.setAttribute = () => {};
        element.remove = () => children.splice(children.indexOf(element), 1);
        return element;
      },
    },
    append(element) {
      children.push(element);
    },
    children,
  };
}

test('optional modules import without DOM globals', () => {
  assert.equal(typeof globalThis.HTMLElement, 'undefined');
  assert.equal(typeof CanvasFoilRenderer, 'function');
  assert.throws(() => mountPack(null), /Register rip-pack/);
});

test('mount adapter owns one element and updates callbacks without replacing config', () => {
  const host = fakeHost();
  const config = { tearMode: 'freeform' };
  const calls = [];
  const mount = mountPack(host, { config, onEvent: (event) => calls.push(event.type) });
  assert.equal(host.children.length, 1);
  mount.element.dispatchEvent(new Event('reveal'));
  mount.update({ onEvent: (event) => calls.push(`new:${event.type}`) });
  assert.equal(mount.element.config, config);
  mount.element.dispatchEvent(new Event('reset'));
  mount.destroy();
  mount.destroy();
  mount.element.dispatchEvent(new Event('reset'));
  assert.deepEqual(calls, ['reveal', 'new:reset']);
  assert.equal(host.children.length, 0);
});

test('React factory connects effect mount and cleanup using injected hooks', () => {
  const host = fakeHost();
  const effects = [];
  const Component = createReactPack({
    useRef: (current) => ({ current }),
    useEffect: (callback) => effects.push(callback),
    createElement: (tag, props) => {
      props.ref.current = host;
      return tag;
    },
  });
  const config = { tearMode: 'profile' };
  assert.equal(Component({ config }), 'div');
  const cleanup = effects[0]();
  effects[1]();
  assert.equal(host.children[0].config, config);
  cleanup();
  assert.equal(host.children.length, 0);
  const again = effects[0]();
  assert.equal(host.children.length, 1);
  again();
  assert.equal(host.children.length, 0);
});

test('Vue factory connects mounted, watch and unmount lifecycle callbacks', () => {
  const host = fakeHost();
  const hooks = {};
  const component = createVuePack({
    defineComponent: (definition) => definition,
    ref: (value) => ({ value }),
    h: (tag, props) => {
      props.ref.value = host;
      return tag;
    },
    onMounted: (fn) => {
      hooks.mount = fn;
    },
    onBeforeUnmount: (fn) => {
      hooks.unmount = fn;
    },
    watch: (_source, fn) => {
      hooks.watch = fn;
    },
  });
  const props = { config: { tearMode: 'freeform' }, heading: 'Example' };
  const render = component.setup(props);
  assert.equal(render(), 'div');
  hooks.mount();
  assert.equal(host.children.length, 1);
  props.config = { tearMode: 'seam' };
  hooks.watch();
  assert.equal(host.children[0].config, props.config);
  hooks.unmount();
  assert.equal(host.children.length, 0);
});
