import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const consumer = mkdtempSync(join(tmpdir(), 'packanimator-benchmark-'));
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
try {
  writeFileSync(join(consumer, 'package.json'), JSON.stringify({ private: true, type: 'module' }));
  execFileSync(
    npm,
    [
      'install',
      '--ignore-scripts',
      '--no-audit',
      '--no-fund',
      '--save-exact',
      'gsap@3.13.0',
      'animejs@4.0.2',
      'motion@12.23.0',
      'esbuild@0.25.5',
    ],
    { cwd: consumer, stdio: 'inherit' }
  );
  const dependencyTree = JSON.parse(
    execFileSync(npm, ['ls', '--all', '--json'], { cwd: consumer, encoding: 'utf8' })
  );
  const bundles = {};
  for (const name of ['gsap', 'anime', 'motion']) {
    copyFileSync(join(root, 'benchmarks/vendors', `${name}.js`), join(consumer, `${name}.js`));
    execFileSync(
      process.execPath,
      [
        '--input-type=module',
        '-e',
        `import { build } from 'esbuild';
await build({entryPoints:[${JSON.stringify(`${name}.js`)}], bundle:true, minify:true,
  platform:'browser', format:'iife', outfile:${JSON.stringify(`${name}.bundle.js`)},
  define:{'process.env.NODE_ENV':'"production"'}});`,
      ],
      { cwd: consumer, stdio: 'inherit' }
    );
    const bytes = readFileSync(join(consumer, `${name}.bundle.js`));
    bundles[name] = { bytes: bytes.length, gzipBytes: gzipSync(bytes).length };
  }
  writeFileSync(join(consumer, 'versions.json'), JSON.stringify({ dependencyTree, bundles }));
  execFileSync(
    process.env.PYTHON ?? 'python3',
    [
      join(root, 'benchmarks/run.py'),
      '--vendor',
      consumer,
      '--vendor-metadata',
      join(consumer, 'versions.json'),
      ...process.argv.slice(2),
    ],
    { cwd: root, stdio: 'inherit' }
  );
} finally {
  rmSync(consumer, { recursive: true, force: true });
}
