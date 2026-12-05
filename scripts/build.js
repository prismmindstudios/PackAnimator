import './generate-template.js';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import config from '../demo/config.js';
const read = (p) => readFile(new URL(p, import.meta.url), 'utf8');
const options = structuredClone(config);
for (const record of [options.theme, ...options.cards])
  for (const [key, value] of Object.entries(record))
    if (typeof value === 'string' && value.startsWith('../assets/')) {
      const bytes = await readFile(new URL(value, new URL('../demo/', import.meta.url)));
      record[key] = `data:image/svg+xml;base64,${bytes.toString('base64')}`;
    }
const files = [
  'scheduler',
  'physics',
  'effects',
  'materials',
  'tear-audio',
  'timeline',
  'presentation',
  'pack-animator',
  'template',
  'rip-pack',
];
const source = (await Promise.all(files.map((f) => read(`../src/${f}.js`))))
  .map((s) =>
    s
      .replace(/^import\s+(?:[^;\n]*?\bfrom\s+)?['"]([^'"]+)['"];?\s*\n/gm, '')
      .replace(/^import\s+[\s\S]*?\bfrom\s+['"][^'"]+['"];?\s*\n/gm, '')
      .replace(/^export /gm, '')
  )
  .join('\n');
const license = await read('../LICENSE');
const notice = '/*\n' + license.trim() + '\n*/\n';
const browserSource = notice + source + '\nregisterRipPack();\n';
const rootExports = (await read('../src/index.js'))
  .match(/export\s*\{[\s\S]*?\}\s*from/g)
  .map((s) =>
    s
      .replace(/^export\s*\{/, '')
      .replace(/\}\s*from$/, '')
      .trim()
      .replace(/,$/, '')
  )
  .join(', ');
const perfModule = (await read('../src/diagnostics.js')).replace(/^export /gm, '');
// The standalone bundle has its own module instance; do not mix with the modular entry.
await mkdir(new URL('../dist/', import.meta.url), { recursive: true });
await writeFile(
  new URL('../dist/packanimator.browser.js', import.meta.url),
  browserSource + perfModule + '\nexport { ' + rootExports + ', RipPack, registerRipPack };\n'
);
const page = (await read('../demo/index.html')).replace(
  /<script type="module" src="main.js"><\/script>/,
  () =>
    `<script>${browserSource}\nconst options=${JSON.stringify(options).replace(/</g, '\\u003c')};document.querySelector('#first').config=options;document.querySelector('#second').config={...options,cards:[options.cards[1]]};window.animator=document.querySelector('#first').animator;document.querySelector('#layout').addEventListener('change',e=>document.querySelector('#first').setLayout(e.target.value));</script>`
);
await writeFile(new URL('../rip-atlas.html', import.meta.url), page);
console.log('Built rip-atlas.html');
const labSource = (
  await Promise.all(['scheduler', 'physics', 'effects'].map((f) => read(`../src/${f}.js`)))
)
  .map((s) =>
    s
      .replace(/^import\s+(?:[^;\n]*?\bfrom\s+)?['"]([^'"]+)['"];?\s*\n/gm, '')
      .replace(/^import\s+[\s\S]*?\bfrom\s+['"][^'"]+['"];?\s*\n/gm, '')
      .replace(/^export /gm, '')
  )
  .join('\n');
const labJS = (await read('../demo/lab.js'))
  .replace(/^import\s+(?:[^;\n]*?\bfrom\s+)?['"]([^'"]+)['"];?\s*\n/gm, '')
  .replace(/^import\s+[\s\S]*?\bfrom\s+['"][^'"]+['"];?\s*\n/gm, '');
const art = await readFile(new URL('../assets/phoenix.svg', import.meta.url));
const labPage = (await read('../demo/effects-lab.html'))
  .replace('../assets/phoenix.svg', `data:image/svg+xml;base64,${art.toString('base64')}`)
  .replace(
    '<script type="module" src="lab.js"></script>',
    () => `<script>${notice}${labSource}\n${labJS}</script>`
  );
await writeFile(new URL('../effects-lab.html', import.meta.url), labPage);
console.log('Built effects-lab.html');
const timelineSource = (
  await Promise.all(['scheduler', 'timeline'].map((f) => read(`../src/${f}.js`)))
)
  .map((s) =>
    s
      .replace(/^import\s+(?:[^;\n]*?\bfrom\s+)?['"]([^'"]+)['"];?\s*\n/gm, '')
      .replace(/^import\s+[\s\S]*?\bfrom\s+['"][^'"]+['"];?\s*\n/gm, '')
      .replace(/^export /gm, '')
  )
  .join('\n');
const timelineJS = (await read('../demo/timeline-lab.js'))
  .replace(/^import\s+(?:[^;\n]*?\bfrom\s+)?['"]([^'"]+)['"];?\s*\n/gm, '')
  .replace(/^import\s+[\s\S]*?\bfrom\s+['"][^'"]+['"];?\s*\n/gm, '');
const timelinePage = (await read('../demo/timeline-lab.html'))
  .replace('href="index.html"', 'href="rip-atlas.html"')
  .replace('../assets/phoenix.svg', `data:image/svg+xml;base64,${art.toString('base64')}`)
  .replace(
    '<script type="module" src="timeline-lab.js"></script>',
    () => `<script>${notice}${timelineSource}\n${timelineJS}</script>`
  );
await writeFile(new URL('../timeline-lab.html', import.meta.url), timelinePage);
console.log('Built timeline-lab.html');
const materialJS = (await read('../demo/material-lab.js'))
  .replace(/^import\s+(?:[^;\n]*?\bfrom\s+)?['"]([^'"]+)['"];?\s*\n/gm, '')
  .replace(/^import\s+[\s\S]*?\bfrom\s+['"][^'"]+['"];?\s*\n/gm, '');
const materialPage = (await read('../demo/material-lab.html'))
  .replace('href="index.html"', 'href="rip-atlas.html"')
  .replace(
    '<script type="module" src="material-lab.js"></script>',
    () => `<script>${browserSource}\n${materialJS}</script>`
  );
await writeFile(new URL('../material-lab.html', import.meta.url), materialPage);
console.log('Built material-lab.html');
const perfSource = (await read('../src/diagnostics.js')).replace(/^export /gm, '');
const perfJS = (await read('../demo/performance-lab.js'))
  .replace(/^import\s+(?:[^;\n]*?\bfrom\s+)?['"]([^'"]+)['"];?\s*\n/gm, '')
  .replace(/^import\s+[\s\S]*?\bfrom\s+['"][^'"]+['"];?\s*\n/gm, '');
const perfPage = (await read('../demo/performance-lab.html'))
  .replace('href="index.html"', 'href="rip-atlas.html"')
  .replace(
    '<script type="module" src="performance-lab.js"></script>',
    () => `<script>${browserSource}\n${perfSource}\n${perfJS}</script>`
  );
await writeFile(new URL('../performance-lab.html', import.meta.url), perfPage);
console.log('Built performance-lab.html');
