import '../src/browser.js';
import config from './config.js';
import { WireframeFoilRenderer } from './wireframe-renderer.js';

for (const [id, renderer] of [
  ['standard', undefined],
  ['wireframe', (context) => new WireframeFoilRenderer(context)],
]) {
  const pack = document.getElementById(id);
  pack.config = { ...config, tearMode: 'freeform', renderer };
}
