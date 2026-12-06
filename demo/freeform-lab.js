import { resolveMaterial, resolveSurfaceAppearance } from '../src/browser.js';
import config from './config.js';
import { WireframeFoilRenderer } from './wireframe-renderer.js';

const material = document.getElementById('surface-material');
const advanced = document.getElementById('surface-advanced');
const fields = ['curl', 'crease', 'holographic'];
const sliders = Object.fromEntries(
  fields.map((name) => [name, document.getElementById(`surface-${name}`)])
);

function showValues() {
  for (const name of fields) {
    document.getElementById(`surface-${name}-value`).textContent = Number(
      sliders[name].value
    ).toFixed(2);
    sliders[name].disabled = !advanced.checked;
  }
}

function apply() {
  showValues();
  const appearance = advanced.checked
    ? Object.fromEntries(fields.map((name) => [name, Number(sliders[name].value)]))
    : false;
  const materialOptions = { preset: material.value, appearance };
  for (const [id, renderer] of [
    ['standard', undefined],
    ['wireframe', (context) => new WireframeFoilRenderer(context)],
  ]) {
    const pack = document.getElementById(id);
    pack.config = { ...config, tearMode: 'freeform', material: materialOptions, renderer };
  }
  document.getElementById('surface-config').textContent = JSON.stringify(
    { material: materialOptions },
    null,
    2
  );
}

function defaults() {
  const resolved = resolveMaterial(material.value);
  const finish = resolveSurfaceAppearance(resolved);
  sliders.curl.value = finish.curl / Math.min(1, resolved.flexibility / 1.5);
  sliders.crease.value = finish.crease;
  sliders.holographic.value = finish.holographic;
  apply();
}

material.addEventListener('change', defaults);
advanced.addEventListener('change', apply);
for (const slider of Object.values(sliders)) {
  slider.addEventListener('input', showValues);
  slider.addEventListener('change', apply);
}
document.getElementById('surface-defaults').addEventListener('click', defaults);
defaults();
