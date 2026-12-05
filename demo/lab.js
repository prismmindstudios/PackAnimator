import {
  EffectManager,
  HoverEffect,
  GlowEffect,
  TiltEffect,
  HolographicEffect,
  ParticleEffect,
} from '../src/effects.js';
const labDefaults = {
  hover: { enabled: true, amplitude: 4, frequency: 0.55, direction: 'vertical' },
  glow: { enabled: true, color: '#a78bfa', intensity: 0.65, pulse: true, frequency: 0.35 },
  tilt: { enabled: true, stiffness: 120, damping: 18, maxX: 10, maxY: 12 },
  holographic: { enabled: true, intensity: 0.8 },
  particles: { enabled: false, count: 14, color: '#a78bfa', speed: 0.35, radius: 1 },
};
const labSpecs = {
  hover: [
    ['amplitude', 'Amplitude', 0, 25, 1],
    ['frequency', 'Frequency (Hz)', 0, 2, 0.05],
    ['direction', 'Direction', ['vertical', 'horizontal']],
  ],
  glow: [
    ['color', 'Color', 'color'],
    ['intensity', 'Intensity', 0, 1, 0.05],
    ['pulse', 'Pulse', 'checkbox'],
    ['frequency', 'Pulse frequency (Hz)', 0, 2, 0.05],
  ],
  tilt: [
    ['stiffness', 'Stiffness', 20, 300, 5],
    ['damping', 'Damping', 1, 40, 1],
    ['maxX', 'X rotation (°)', 0, 35, 1],
    ['maxY', 'Y rotation (°)', 0, 35, 1],
  ],
  holographic: [['intensity', 'Intensity', 0, 1, 0.05]],
  particles: [
    ['count', 'Particle count', 0, 40, 1],
    ['color', 'Color', 'color'],
    ['speed', 'Orbit speed', 0, 2, 0.05],
    ['radius', 'Orbit radius', 0.5, 1.5, 0.05],
  ],
};
const labClasses = {
  hover: HoverEffect,
  glow: GlowEffect,
  tilt: TiltEffect,
  holographic: HolographicEffect,
  particles: ParticleEffect,
};
const labTitles = {
  hover: 'Hover',
  glow: 'Glow',
  tilt: 'Spring tilt',
  holographic: 'Holographic surface',
  particles: 'Orbiting particles',
};
const lab$ = (id) => document.getElementById(id),
  labState = structuredClone(labDefaults),
  labManager = new EffectManager(lab$('target'), { pauseOffscreen: false });
window.labManager = labManager;
let labPaused = false;
function labConfig() {
  const visualEffects = {};
  for (const [key, { enabled, ...settings }] of Object.entries(labState))
    visualEffects[key] = enabled ? settings : false;
  return {
    reducedMotion: lab$('reduced').checked ? true : 'auto',
    effects: { hover: true, holographic: true },
    visualEffects,
  };
}
function labExport() {
  lab$('code').value = JSON.stringify(labConfig(), null, 2);
  lab$('effects-count').textContent = `${labManager.names.length} configured effects`;
}
function labApply(key) {
  const { enabled, ...options } = labState[key];
  if (enabled) labManager.use(new labClasses[key](options));
  else labManager.remove(key);
  labExport();
}
function labControls() {
  const container = lab$('controls');
  container.replaceChildren();
  for (const [key, specs] of Object.entries(labSpecs)) {
    const group = document.createElement('div');
    group.className = 'group';
    const toggle = document.createElement('label');
    toggle.className = 'toggle';
    const on = document.createElement('input');
    on.type = 'checkbox';
    on.id = `fx-${key}-enabled`;
    on.checked = labState[key].enabled;
    on.onchange = () => {
      labState[key].enabled = on.checked;
      labApply(key);
    };
    toggle.append(on, labTitles[key]);
    group.append(toggle);
    for (const [field, title, min, max, step] of specs) {
      const label = document.createElement('label');
      const input = document.createElement(Array.isArray(min) ? 'select' : 'input');
      input.id = `fx-${key}-${field}`;
      label.htmlFor = input.id;
      label.append(title);
      const value = labState[key][field];
      if (Array.isArray(min)) {
        for (const name of min) {
          const option = document.createElement('option');
          option.value = option.textContent = name;
          input.append(option);
        }
        input.value = value;
        label.append(input);
      } else if (typeof min === 'string') {
        input.type = min;
        if (min === 'checkbox') input.checked = value;
        else input.value = value;
        label.append(input);
      } else {
        input.type = 'range';
        input.min = min;
        input.max = max;
        input.step = step;
        input.value = value;
        const output = document.createElement('output');
        output.value = value;
        output.htmlFor = input.id;
        label.append(output);
        input.addEventListener('input', () => (output.value = input.value));
      }
      group.append(label);
      if (typeof min === 'number') group.append(input);
      input.addEventListener('input', () => {
        labState[key][field] =
          input.type === 'checkbox'
            ? input.checked
            : input.type === 'range'
              ? Number(input.value)
              : input.value;
        labApply(key);
      });
    }
    container.append(group);
  }
}
function labAll() {
  for (const key of Object.keys(labState)) labApply(key);
}
labControls();
labAll();
labManager.start();
lab$('reduced').onchange = () => {
  labManager.reducedMotion = lab$('reduced').checked ? true : 'auto';
  labManager.sync();
  labExport();
};
lab$('pause').onclick = () => {
  labPaused = !labPaused;
  if (labPaused) labManager.stop();
  else labManager.start();
  lab$('pause').textContent = labPaused ? 'Enable preview effects' : 'Disable preview effects';
};
lab$('reset').onclick = () => {
  Object.assign(labState, structuredClone(labDefaults));
  lab$('reduced').checked = false;
  labManager.reducedMotion = 'auto';
  labManager.reset();
  labControls();
  labAll();
  labPaused = false;
  labManager.start();
  lab$('pause').textContent = 'Disable preview effects';
};
lab$('copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText(lab$('code').value);
    lab$('notice').textContent = 'Configuration copied.';
  } catch {
    lab$('code').focus();
    lab$('code').select();
    lab$('notice').textContent = 'Clipboard unavailable here. Select and copy the JSON manually.';
  }
};
lab$('save').onclick = () => {
  const url = URL.createObjectURL(
    new Blob([lab$('code').value + '\n'], { type: 'application/json' })
  );
  const a = document.createElement('a');
  a.href = url;
  a.download = 'packanimator-effects.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  lab$('notice').textContent = 'Configuration download requested.';
};
const labStats = setInterval(() => {
  lab$('fps').textContent = labManager.loop.running
    ? `${Math.round(labManager.loop.stats.fps)} fps · ${labManager.loop.stats.averageUpdateMs.toFixed(2)} ms update`
    : labPaused
      ? 'Disabled'
      : labManager.reduced
        ? 'Reduced motion'
        : 'Idle';
}, 300);
window.addEventListener('pagehide', (e) => {
  if (!e.persisted) {
    clearInterval(labStats);
    labManager.destroy();
  }
});
