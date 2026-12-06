import test from 'node:test';
import assert from 'node:assert/strict';
import { mountPack } from 'packanimator/adapters';

function hostStub() {
  const attributes = new Map();
  const changes = [];
  const element = new EventTarget();
  element.setAttribute = (key, value) => {
    attributes.set(key, value);
    changes.push([key, value]);
  };
  element.remove = () => {};
  const host = {
    ownerDocument: {
      defaultView: { customElements: { get: () => function Registered() {} } },
      createElement: () => element,
    },
    append() {},
  };
  return { host, attributes, changes };
}

test('adapter normalizes absent configuration once and restores the default heading', () => {
  const { host, attributes, changes } = hostStub();
  const mounted = mountPack(host, { config: null, heading: '' });
  const original = mounted.element.config;
  assert.deepEqual(original, {});
  assert.equal(attributes.get('heading'), 'Collectible pack');
  mounted.update({ config: undefined, heading: undefined });
  assert.equal(mounted.element.config, original);
  assert.equal(changes.length, 1);
  mounted.update({ heading: 'New heading' });
  assert.equal(attributes.get('heading'), 'New heading');
  mounted.update({ heading: 'New heading' });
  assert.equal(changes.length, 2);
  mounted.update({ heading: null });
  assert.equal(attributes.get('heading'), 'Collectible pack');
  assert.equal(mounted.element.config, original);
  mounted.destroy();
  mounted.update({ heading: 'Ignored' });
  assert.equal(attributes.get('heading'), 'Collectible pack');
});
