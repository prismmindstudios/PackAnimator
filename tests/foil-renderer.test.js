import test from 'node:test';
import assert from 'node:assert/strict';
import { createFoilRenderer, SVGFoilRenderer } from 'packanimator/renderer';

function rendererStub() {
  return {
    configure() {},
    render() {},
    setPointer() {},
    setVisible() {},
    renderParticles() {},
    destroy() {},
  };
}

test('renderer factories receive a host and return independent instances', () => {
  const context = { root: {}, svg: {}, stage: {} };
  const factory = (host) => {
    assert.equal(host, context);
    return rendererStub();
  };
  assert.notEqual(createFoilRenderer(context, factory), createFoilRenderer(context, factory));
  assert.ok(createFoilRenderer(context) instanceof SVGFoilRenderer);
});

test('invalid renderer contracts fail clearly before controller binding', () => {
  let cleaned = false;
  assert.throws(() => createFoilRenderer({}, {}), /factory function/);
  assert.throws(() => createFoilRenderer({}, () => null), /configure/);
  assert.throws(
    () =>
      createFoilRenderer({}, () => ({
        ...rendererStub(),
        render: null,
        destroy() {
          cleaned = true;
        },
      })),
    /render\(\)/
  );
  assert.equal(cleaned, true);
});
