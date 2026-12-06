import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
test('root entry imports without DOM globals or component registration', async () => {
  assert.equal(typeof globalThis.HTMLElement, 'undefined');
  const core = await import('packanimator');
  assert.equal(typeof core.PackAnimator, 'function');
  assert.equal(typeof core.Spring, 'function');
  assert.equal(typeof core.SurfaceTear, 'function');
  assert.equal(typeof core.RipPack, 'undefined');
  assert.equal(typeof core.registerRipPack, 'undefined');
  assert.equal(core.resolveMaterial('foil').resistance, 1);
});
test('all non-browser subpaths import and expose their documented API', async () => {
  for (const [path, name] of Object.entries({
    physics: 'Spring',
    audio: 'TearAudio',
    controller: 'PackAnimator',
    effects: 'EffectManager',
    timeline: 'Timeline',
    presentation: 'cardPositions',
    materials: 'resolveMaterial',
    scheduler: 'FrameScheduler',
    diagnostics: 'FrameDiagnostics',
    renderer: 'SVGFoilRenderer',
    geometry: 'computeFoilGeometry',
    surface: 'SurfaceTear',
    appearance: 'computeCutDeformation',
    canvas: 'CanvasFoilRenderer',
    adapters: 'mountPack',
  })) {
    const entry = await import(`packanimator/${path}`);
    assert.equal(typeof entry[name], 'function');
  }
});
test('release manifest is MIT, private pending publication and has no runtime dependencies', () => {
  assert.equal(pkg.license, 'MIT');
  assert.equal(pkg.author, 'Sherif Ramadan');
  assert.equal(pkg.version, '0.1.0-alpha.6');
  assert.equal(pkg.private, true);
  assert.deepEqual(pkg.dependencies ?? {}, {});
  assert.match(
    readFileSync(new URL('../LICENSE', import.meta.url), 'utf8'),
    /Copyright \(c\) 2026 Sherif Ramadan/
  );
  for (const entry of Object.values(pkg.exports)) {
    if (typeof entry === 'string') readFileSync(new URL(`../${entry.slice(2)}`, import.meta.url));
    else
      for (const file of Object.values(entry))
        readFileSync(new URL(`../${file.slice(2)}`, import.meta.url));
  }
});
