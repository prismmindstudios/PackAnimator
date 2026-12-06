import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const consumer = mkdtempSync(join(tmpdir(), 'packanimator-consumer-'));
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
try {
  const [archive] = JSON.parse(
    execFileSync(npm, ['pack', '--ignore-scripts', '--json', '--pack-destination', consumer], {
      cwd: root,
      encoding: 'utf8',
    })
  );
  const files = new Set(archive.files.map(({ path }) => path));
  const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  assert.equal(archive.version, manifest.version);
  assert.equal(manifest.private, true);
  assert.deepEqual(manifest.dependencies ?? {}, {});
  for (const entry of Object.values(manifest.exports)) {
    for (const path of typeof entry === 'string' ? [entry] : Object.values(entry)) {
      assert.ok(files.has(path.slice(2)), `Missing packed export: ${path}`);
    }
  }
  for (const path of files) {
    assert.doesNotMatch(path, /^(tests|demo|node_modules|\.github)\//);
  }
  for (const path of [
    'LICENSE',
    'README.md',
    'CHANGELOG.md',
    'ARCHITECTURE.md',
    'RELEASE-CHECKLIST.md',
    'PROVENANCE.md',
  ]) {
    assert.ok(files.has(path), `Missing package document: ${path}`);
  }
  writeFileSync(join(consumer, 'package.json'), JSON.stringify({ private: true, type: 'module' }));
  execFileSync(
    npm,
    [
      'install',
      '--offline',
      '--ignore-scripts',
      '--no-audit',
      '--no-fund',
      '--no-package-lock',
      join(consumer, archive.filename),
    ],
    { cwd: consumer, stdio: 'inherit' }
  );
  const imports = Object.keys(manifest.exports)
    .filter((path) => !['./browser', './bundle', './component', './style.css'].includes(path))
    .map((path) => `packanimator${path.slice(1)}`);
  execFileSync(
    process.execPath,
    [
      '--input-type=module',
      '-e',
      `import assert from 'node:assert/strict';
assert.equal(typeof globalThis.HTMLElement, 'undefined');
for (const entry of ${JSON.stringify(imports)}) await import(entry);
const { PackAnimator, SurfaceTear } = await import('packanimator');
assert.equal(typeof PackAnimator, 'function');
assert.equal(new SurfaceTear().progress, 0);
assert.equal(typeof (await import('packanimator/adapters')).mountPack, 'function');
assert.equal(typeof (await import('packanimator/canvas')).CanvasFoilRenderer, 'function');
assert.equal(typeof globalThis.customElements, 'undefined');`,
    ],
    { cwd: consumer, stdio: 'inherit' }
  );
  copyFileSync(join(root, 'tests/types-smoke.ts'), join(consumer, 'consumer.ts'));
  execFileSync(
    process.platform === 'win32' ? 'tsc.cmd' : 'tsc',
    [
      '--noEmit',
      '--strict',
      '--lib',
      'es2022,dom',
      '--module',
      'nodenext',
      '--moduleResolution',
      'nodenext',
      'consumer.ts',
    ],
    { cwd: consumer, stdio: 'inherit' }
  );
  console.log(`Installed tarball, ${imports.length} ESM entries and consumer types verified.`);
} finally {
  rmSync(consumer, { recursive: true, force: true });
}
