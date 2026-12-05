import '../src/browser.js';
import config from './config.js';
import { WireframeFoilRenderer } from './wireframe-renderer.js';

document.querySelector('#standard').config = config;
document.querySelector('#wireframe').config = {
  ...config,
  renderer: (context) => new WireframeFoilRenderer(context),
};
