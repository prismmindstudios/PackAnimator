import test from 'node:test';
import assert from 'node:assert/strict';
import {
  studioDefaults,
  studioMaterial,
  validateStudioConfig,
  studioExportCode,
  studioImage,
  studioSet,
} from '../demo/studio-model.js';

test('Studio defaults round-trip as standalone PackOptions', () => {
  const config = studioDefaults();
  assert.equal(config.tearMode, 'freeform');
  assert.deepEqual(validateStudioConfig(JSON.parse(JSON.stringify(config))), config);
});

test('partial imports resolve material-specific defaults and copy nested settings', () => {
  const input = { material: { preset: 'paper', resistance: 2 }, theme: { foilColor: '#ffffff' } };
  const config = validateStudioConfig(input);
  assert.equal(config.material.reflectivity, 0.12);
  assert.equal(config.material.resistance, 2);
  assert.equal(config.material.appearance.holographic, 0);
  config.material.resistance = 1;
  assert.equal(input.material.resistance, 2);
  assert.equal(studioMaterial('foil').appearance.curl, 0.85);
});

test('classic appearance and boolean motion preferences survive export', () => {
  const input = { material: { appearance: false }, reducedMotion: false };
  const config = validateStudioConfig(input);
  assert.equal(config.material.appearance, false);
  assert.equal(config.reducedMotion, false);
  assert.deepEqual(validateStudioConfig(config), config);
});

test('invalid configuration types, ranges and unsupported options are rejected', () => {
  for (const input of [
    null,
    [],
    { tearSegments: 7 },
    { tearSegments: 8.5 },
    { effects: { sound: 'true' } },
    { material: { appearance: { curl: 2 } } },
    { renderer: 'bad' },
    { visualEffects: { custom: true } },
    { tearMode: 'unknown' },
  ]) {
    assert.throws(() => validateStudioConfig(input));
  }
});

test('prototype pollution paths are rejected without mutating defaults', () => {
  assert.throws(() => validateStudioConfig(JSON.parse('{"__proto__":{"polluted":true}}')));
  assert.throws(() =>
    validateStudioConfig(JSON.parse('{"theme":{"constructor":{"prototype":{"polluted":true}}}}'))
  );
  assert.throws(() => studioSet({}, '__proto__.polluted', true));
  assert.equal({}.polluted, undefined);
});

test('card records enforce collection bounds and unique IDs', () => {
  const card = { id: 'x', name: 'Example' };
  assert.throws(() => validateStudioConfig({ cards: [] }));
  assert.throws(() => validateStudioConfig({ cards: [card, card] }));
  assert.throws(() => validateStudioConfig({ cards: [{ id: 'x', name: '' }] }));
  assert.throws(() => validateStudioConfig({ cards: [{ ...card, callback: 'x' }] }));
  assert.deepEqual(validateStudioConfig({ cards: [card] }).cards, [card]);
});

test('image input accepts local artwork and rejects executable or unsupported schemes', () => {
  assert.equal(studioImage('assets/pack.svg'), 'assets/pack.svg');
  assert.equal(studioImage('https://example.test/image.png'), 'https://example.test/image.png');
  assert.equal(studioImage('data:image/png;base64,AAAA'), 'data:image/png;base64,AAAA');
  for (const url of [
    'javascript:alert(1)',
    'data:text/html;base64,AAAA',
    'file:///tmp/a.png',
    '//example.test/a.png',
    'java\nscript:alert(1)',
    'a'.repeat(2800001),
  ])
    assert.throws(() => studioImage(url));
});

test('integration code escapes markup and reconstructs the validated config', () => {
  const config = validateStudioConfig({ cards: [{ id: 'x', name: '</script><script>' }] });
  const code = studioExportCode(config);
  assert.ok(!code.includes('</script>'));
  const serialized = code
    .slice(code.indexOf('pack.config = ') + 'pack.config = '.length)
    .trim()
    .slice(0, -1);
  assert.deepEqual(JSON.parse(serialized), config);
});
