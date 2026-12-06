import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const react = process.env.PACK_REACT_VERSION ?? '19.1.0';
assert.ok(['18.3.1', '19.1.0'].includes(react), 'Use a supported React matrix version');
const consumer = mkdtempSync(join(tmpdir(), 'packanimator-frameworks-'));
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
try {
  const [archive] = JSON.parse(
    execFileSync(npm, ['pack', '--ignore-scripts', '--json', '--pack-destination', consumer], {
      cwd: root,
      encoding: 'utf8',
    })
  );
  writeFileSync(join(consumer, 'package.json'), JSON.stringify({ private: true, type: 'module' }));
  // Only the disposable consumer installs framework runtimes; do not run install scripts.
  execFileSync(
    npm,
    [
      'install',
      '--ignore-scripts',
      '--no-audit',
      '--no-fund',
      '--save-exact',
      '--no-package-lock',
      join(consumer, archive.filename),
      `react@${react}`,
      `react-dom@${react}`,
      'vue@3.5.13',
      'esbuild@0.25.5',
    ],
    { cwd: consumer, stdio: 'inherit' }
  );
  execFileSync(npm, ['ls', '--all'], { cwd: consumer, stdio: 'inherit' });
  for (const file of ['consumer.js', 'ssr.js']) {
    copyFileSync(join(root, 'tests/frameworks', file), join(consumer, file));
  }
  execFileSync(process.execPath, ['ssr.js'], { cwd: consumer, stdio: 'inherit' });
  execFileSync(
    process.execPath,
    [
      '--input-type=module',
      '-e',
      `import { build } from 'esbuild';
await build({entryPoints: ['consumer.js'], bundle: true, platform: 'browser',
  format: 'iife', outfile: 'consumer.bundle.js',
  define: {'process.env.NODE_ENV': '"development"', __VUE_OPTIONS_API__: 'true',
    __VUE_PROD_DEVTOOLS__: 'false', __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: 'false'}});`,
    ],
    { cwd: consumer, stdio: 'inherit' }
  );
  execFileSync(
    process.env.PYTHON ?? 'python3',
    [join(root, 'tests/frameworks/browser.py'), join(consumer, 'consumer.bundle.js')],
    { cwd: consumer, stdio: 'inherit' }
  );
} finally {
  rmSync(consumer, { recursive: true, force: true });
}
