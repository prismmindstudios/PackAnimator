import './generate-template.js';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import config from '../demo/config.js';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');
const write = (path, data) => writeFile(new URL(path, import.meta.url), data);

// Formatter changes to whitespace and attribute order must not break offline builds.
function inlineModuleScript(html, entry, source) {
  let count = 0;
  const result = html.replace(/<script\b([^>]*)>\s*<\/script\s*>/gi, (tag, attrs) => {
    const type = attrs.match(/(?:^|\s)type\s*=\s*(["'])(.*?)\1/i)?.[2];
    const src = attrs.match(/(?:^|\s)src\s*=\s*(["'])(.*?)\1/i)?.[2];
    if (type !== 'module' || src !== entry) return tag;
    count++;
    return `<script>${source}</script>`;
  });
  if (count !== 1) {
    throw new Error(`Expected exactly one module script for ${entry}; found ${count}`);
  }
  return result;
}

function stripImports(source) {
  return source
    .replace(/^import\s+(?:[^;\n]*?\bfrom\s+)?['"]([^'"]+)['"];?\s*\n/gm, '')
    .replace(/^import\s+[\s\S]*?\bfrom\s+['"][^'"]+['"];?\s*\n/gm, '');
}

async function inlineModules(names) {
  const modules = await Promise.all(names.map((name) => read(`../src/${name}.js`)));
  return modules.map((source) => stripImports(source).replace(/^export /gm, '')).join('\n');
}

const options = structuredClone(config);
for (const record of [options.theme, ...options.cards]) {
  for (const [key, value] of Object.entries(record)) {
    if (typeof value === 'string' && value.startsWith('../assets/')) {
      const bytes = await readFile(new URL(value, new URL('../demo/', import.meta.url)));
      record[key] = `data:image/svg+xml;base64,${bytes.toString('base64')}`;
    }
  }
}

const files = [
  'scheduler',
  'physics',
  'effects',
  'surface-appearance',
  'materials',
  'tear-audio',
  'timeline',
  'presentation',
  'foil-geometry',
  'surface-tear',
  'surface-renderer',
  'foil-renderer',
  'pack-animator',
  'template',
  'rip-pack',
];
const license = await read('../LICENSE');
const notice = '/*\n' + license.trim() + '\n*/\n';
const browserSource = notice + (await inlineModules(files)) + '\nregisterRipPack();\n';
const rootExports = (await read('../src/index.js'))
  .match(/export\s*\{[\s\S]*?\}\s*from/g)
  .map((source) =>
    source
      .replace(/^export\s*\{/, '')
      .replace(/\}\s*from$/, '')
      .trim()
      .replace(/,$/, '')
  )
  .join(', ');
const diagnostics = await inlineModules(['diagnostics']);

// Standalone bundles have their own module instance. Do not mix with the modular entry.
await mkdir(new URL('../dist/', import.meta.url), { recursive: true });
await write(
  '../dist/packanimator.browser.js',
  `${browserSource}${diagnostics}\nexport { ${rootExports}, RipPack, registerRipPack };\n`
);

const serializedOptions = JSON.stringify(options).replace(/</g, '\\u003c');
const mainScript = `${browserSource}
const options = ${serializedOptions};
document.querySelector('#first').config = options;
document.querySelector('#second').config = {...options, cards: [options.cards[1]]};
window.animator = document.querySelector('#first').animator;
document.querySelector('#layout').addEventListener('change', (event) => {
  document.querySelector('#first').setLayout(event.target.value);
});`;
await write(
  '../rip-atlas.html',
  inlineModuleScript(await read('../demo/index.html'), 'main.js', mainScript)
);
console.log('Built rip-atlas.html');

const art = await readFile(new URL('../assets/phoenix.svg', import.meta.url));
const embeddedArt = `data:image/svg+xml;base64,${art.toString('base64')}`;

async function buildLab({ name, entry, modules, embedArt = false, rewriteHome = true }) {
  let html = await read(`../demo/${name}.html`);
  if (rewriteHome) html = html.replace('href="index.html"', 'href="rip-atlas.html"');
  if (embedArt) html = html.replace('../assets/phoenix.svg', embeddedArt);
  const script = `${modules}\n${stripImports(await read(`../demo/${entry}`))}`;
  await write(`../${name}.html`, inlineModuleScript(html, entry, script));
  console.log(`Built ${name}.html`);
}

await buildLab({
  name: 'effects-lab',
  entry: 'lab.js',
  modules: notice + (await inlineModules(['scheduler', 'physics', 'effects'])),
  embedArt: true,
  rewriteHome: false,
});
await buildLab({
  name: 'timeline-lab',
  entry: 'timeline-lab.js',
  modules: notice + (await inlineModules(['scheduler', 'timeline'])),
  embedArt: true,
});
await buildLab({ name: 'material-lab', entry: 'material-lab.js', modules: browserSource });
await buildLab({
  name: 'performance-lab',
  entry: 'performance-lab.js',
  modules: browserSource + diagnostics,
});

// Studio uses the same browser bundle and embedded fictional artwork as Atlas.
const studioModel = stripImports(await read('../demo/studio-model.js')).replace(/^export /gm, '');
const studioSource = `${browserSource}${diagnostics}\nconst studioArt = ${serializedOptions};\n${studioModel}`;
const studioHTML = (await read('../demo/studio.html'))
  .replace('href="../index.html"', 'href="index.html"')
  .replace('href="freeform-lab.html"', 'href="demo/freeform-lab.html"');
await write(
  '../studio.html',
  inlineModuleScript(
    studioHTML,
    'studio.js',
    `${studioSource}\n${stripImports(await read('../demo/studio.js'))}`
  )
);
console.log('Built studio.html');
