import test from 'node:test';
import assert from 'node:assert/strict';
import { materialPresets, resolveMaterial, tearMaterial } from '../src/materials.js';
import { tearSoundParameters } from '../src/tear-audio.js';
test('presets are independent and overrides merge', () => {
  const p = resolveMaterial({ preset: 'paper', audio: { texture: 0.2 } });
  assert.equal(p.audio.highpass, 220);
  assert.equal(p.audio.texture, 0.2);
  assert.equal(materialPresets.paper.audio.texture, 0.7);
  assert.throws(() => resolveMaterial('unknown'));
  assert.throws(() => resolveMaterial({ resistance: 4 }));
});
test('default tears immediately, retracing is silent', () => {
  const t = Array(8).fill(false),
    e = Array(8).fill(0);
  assert.equal(tearMaterial(t, e, 1, 4.2, 0, 8), 4);
  assert.equal(tearMaterial(t, e, 4.2, 1, 0, 8), 0);
});
test('resistant material is independent of event subdivision', () => {
  function run(steps) {
    const t = Array(8).fill(false),
      e = Array(8).fill(0);
    for (let pass = 0; pass < 2; pass++)
      for (let i = 0; i < steps; i++)
        tearMaterial(
          t,
          e,
          pass ? 8 - (i * 8) / steps : (i * 8) / steps,
          pass ? 8 - ((i + 1) * 8) / steps : ((i + 1) * 8) / steps,
          0,
          8,
          1.8
        );
    return t;
  }
  assert.deepEqual(run(1), run(19));
  assert.ok(run(19).every(Boolean));
});
test('resistant material needs a second pass', () => {
  const t = Array(8).fill(false),
    e = Array(8).fill(0);
  assert.equal(tearMaterial(t, e, 0, 8, 0, 8, 1.4), 0);
  assert.equal(tearMaterial(t, e, 8, 0, 0, 8, 1.4), 8);
});
test('fast noise is smoothly bounded and long swipes sustain briefly', () => {
  const s = tearSoundParameters({ speed: 400, newSegments: 1 }),
    f = tearSoundParameters({ speed: 2000, newSegments: 44 }),
    very = tearSoundParameters({ speed: 1e8, newSegments: 48 });
  assert.ok(s.level < f.level && f.level < 0.14);
  assert.ok(very.cutoff - f.cutoff < 900);
  assert.ok(f.hold > s.hold && f.hold < 0.1);
  assert.equal(tearSoundParameters({ speed: 2000, newSegments: 0 }).level, 0);
});
