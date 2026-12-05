import { readFile, writeFile } from 'node:fs/promises';
const read = (p) => readFile(new URL(p, import.meta.url), 'utf8');
let markup = (await read('../demo/markup.html'))
  .replace('id="demo"', 'data-component-root')
  .replace('RIPLAB / PROTOTYPE 005', 'PACKANIMATOR / ALPHA.1')
  .replace('The Atlas Collection', 'Collectible pack')
  .replace(
    'Swipe across the glowing seam in either direction. Pause and resume whenever you like. Three fictional cards await.',
    'Swipe across the seam in either direction. Pause and resume whenever you like.'
  )
  .replace('Enable synthesized tear sound', 'Enable reactive tear sound');
const css =
  (await read('../src/pack-animator.css')).replace(/body\s*\{/g, ':host{') +
  '\n:host{display:block;border-radius:16px;overflow:hidden;color:#eee}';
await writeFile(
  new URL('../src/template.js', import.meta.url),
  `export const markup=${JSON.stringify(markup)};\nexport const componentCSS=${JSON.stringify(css)};\n`
);
