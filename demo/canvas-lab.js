import '../src/browser.js';
import { CanvasFoilRenderer } from '../src/canvas-renderer.js';
import { mountPack } from '../src/adapters.js';
import config from './config.js';

const mode = document.querySelector('#mode');
const material = document.querySelector('#material');
const options = () => ({ ...config, tearMode: mode.value, material: material.value });
const factory = (context) => new CanvasFoilRenderer(context);
const svg = mountPack(document.querySelector('#svg'), {
  heading: 'SVG reference',
  config: options(),
});
const canvas = mountPack(document.querySelector('#canvas'), {
  heading: 'Canvas 2D',
  config: { ...options(), renderer: factory },
});
function backend() {
  document.querySelector('#backend').textContent =
    `Optional renderer backend: ${canvas.element.animator.renderer.backend}`;
}
function update() {
  svg.update({ config: options() });
  canvas.update({ config: { ...options(), renderer: factory } });
  backend();
}
mode.addEventListener('change', update);
material.addEventListener('change', update);
document.querySelector('#reset').addEventListener('click', () => {
  svg.element.reset();
  canvas.element.reset();
});
backend();
