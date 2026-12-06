import { readFile, writeFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');
const markup = (await read('../demo/markup.html'))
  .replace('id="demo"', 'data-component-root')
  .replace('RIPLAB / PROTOTYPE 005', 'PACKANIMATOR / ALPHA.3.1')
  .replace('The Atlas Collection', 'Collectible pack')
  .replace(
    /Swipe\s+across\s+the\s+glowing\s+seam\s+in\s+either\s+direction\.\s+Pause\s+and\s+resume\s+whenever\s+you\s+like\.\s+Three\s+fictional\s+cards\s+await\./,
    'Swipe across the seam in either direction. Pause and resume whenever you like.'
  )
  .replace(/Enable\s+synthesized\s+tear\s+sound/, 'Enable reactive tear sound');
const css =
  (await read('../src/pack-animator.css')).replace(/body\s*\{/g, ':host{') +
  '\n:host{display:block;border-radius:16px;overflow:hidden;color:#eee}';
await writeFile(
  new URL('../src/template.js', import.meta.url),
  `export const markup=${JSON.stringify(markup)};\nexport const componentCSS=${JSON.stringify(css)};\n`
);
