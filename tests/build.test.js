import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { Script } from 'node:vm';

const root = fileURLToPath(new URL('../', import.meta.url));
const entries = [
  ['index.html', 'main.js', 'rip-atlas.html'],
  ['effects-lab.html', 'lab.js', 'effects-lab.html'],
  ['timeline-lab.html', 'timeline-lab.js', 'timeline-lab.html'],
  ['material-lab.html', 'material-lab.js', 'material-lab.html'],
  ['performance-lab.html', 'performance-lab.js', 'performance-lab.html'],
  ['studio.html', 'studio.js', 'studio.html'],
];

function checkOutputs(directory) {
  for (const [, , output] of entries) {
    const html = readFileSync(join(directory, output), 'utf8');
    assert.doesNotMatch(html, /<script\b[^>]*\bsrc\s*=/i, `${output} must be standalone`);
    const scripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script\s*>/gi)];
    assert.equal(scripts.length, 1, `${output} must contain its inline script`);
    assert.match(scripts[0][1], /Copyright \(c\) 2026 Sherif Ramadan/);
    assert.doesNotThrow(() => new Script(scripts[0][1], { filename: output }));
  }
  const template = readFileSync(join(directory, 'src/template.js'), 'utf8');
  assert.match(template, /data-component-root/);
  assert.match(template, /PACKANIMATOR \/ ALPHA\.6/);
  assert.match(template, /Enable reactive tear sound/);
  assert.doesNotMatch(template, /Three fictional cards await/);
  execFileSync(process.execPath, ['--check', join(directory, 'dist/packanimator.browser.js')]);
}

test('generated demos are standalone, syntactically valid and licensed', () => {
  checkOutputs(root);
});

test('offline build tolerates formatted script tags and rejects missing entries', () => {
  const dir = mkdtempSync(join(tmpdir(), 'packanimator-build-'));
  try {
    for (const path of ['src', 'demo', 'assets', 'scripts', 'LICENSE', 'package.json']) {
      cpSync(join(root, path), join(dir, path), { recursive: true });
    }
    for (const [page, entry] of entries) {
      const path = join(dir, 'demo', page);
      const html = readFileSync(path, 'utf8');
      // Simulate formatter line wrapping and attribute order differences.
      const tag = /<script\b[^>]*>\s*<\/script\s*>/gi;
      let count = 0;
      const formatted = html.replace(tag, (value) => {
        if (!value.includes(entry)) return value;
        count++;
        return `<script\n  src='${entry}'\n  type = "module"\n>\n</script>`;
      });
      assert.equal(count, 1, page);
      writeFileSync(path, formatted);
    }
    execFileSync(process.execPath, ['scripts/build.js'], { cwd: dir });
    checkOutputs(dir);
    const path = join(dir, 'demo/index.html');
    writeFileSync(path, readFileSync(path, 'utf8').replace('main.js', 'missing.js'));
    assert.throws(
      () => execFileSync(process.execPath, ['scripts/build.js'], { cwd: dir, stdio: 'pipe' }),
      /Expected exactly one module script for main\.js/
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
