import { resolveMaterial } from '../src/materials.js';
import { TearAudio } from '../src/tear-audio.js';
import '../src/browser.js';
const ml = (id) => document.getElementById(id);
const materialFields = [
  ['resistance', 'Tear resistance', 1, 3, 0.1],
  ['flexibility', 'Flexibility', 0, 1.5, 0.05],
  ['reflectivity', 'Reflectivity', 0, 1, 0.01],
  ['roughness', 'Edge roughness', 0, 2, 0.05],
];
const audioFields = [
  ['highpass', 'High-pass (Hz)', 60, 1800, 20],
  ['lowpass', 'Low-pass (Hz)', 2000, 12000, 100],
  ['brightness', 'Speed brightness (Hz)', 0, 4000, 50],
  ['texture', 'Noise texture', 0, 1, 0.05],
  ['volume', 'Volume', 0, 0.3, 0.01],
  ['attack', 'Attack (ms)', 1, 20, 1],
  ['hold', 'Base hold (ms)', 8, 100, 1],
  ['release', 'Release (ms)', 2, 60, 1],
];
function makeFields(fields, container) {
  for (const [key, name, min, max, step] of fields) {
    const div = document.createElement('div');
    div.className = 'field';
    div.innerHTML = `<label for="m-${key}">${name}<output id="v-${key}"></output></label><input id="m-${key}" type="range" min="${min}" max="${max}" step="${step}">`;
    container.append(div);
    ml('m-' + key).addEventListener('input', () => {
      refresh();
      ml('apply-status').textContent = 'Settings changed — apply to reset the live pack.';
    });
  }
}
makeFields(materialFields, ml('material-controls'));
makeFields(audioFields, ml('audio-controls'));
let audio = null,
  analyser = null,
  frame = 0,
  token = 0,
  timeout = 0,
  resolveWait = null;
function config() {
  const get = (k) => Number(ml('m-' + k).value);
  return {
    material: {
      preset: ml('preset').value,
      ...Object.fromEntries(materialFields.map(([k]) => [k, get(k)])),
      audio: Object.fromEntries(audioFields.slice(0, 4).map(([k]) => [k, get(k)])),
    },
    audio: {
      volume: get('volume'),
      attack: get('attack') / 1000,
      hold: get('hold') / 1000,
      release: get('release') / 1000,
    },
  };
}
function refresh() {
  for (const [k] of [...materialFields, ...audioFields])
    ml('v-' + k).textContent = ml('m-' + k).value;
  ml('code').value = JSON.stringify(config(), null, 2);
}
function load() {
  const p = resolveMaterial(ml('preset').value),
    values = {
      ...p,
      ...p.audio,
      volume: 0.14,
      attack: 3,
      hold: 45,
      release: 12,
    };
  for (const [k] of [...materialFields, ...audioFields]) ml('m-' + k).value = values[k];
  refresh();
  apply();
}
function apply() {
  const pack = ml('material-pack'),
    sound = pack.animator?.soundEnabled ?? false;
  pack.config = {
    ...config(),
    effects: { sound },
    theme: { foilColor: '#8b5cf6' },
    cards: [{ id: 'ML-001', name: 'Material specimen', symbol: '✦' }],
  };
  ml('apply-status').textContent =
    'Applied ' + ml('preset').selectedOptions[0].textContent + ' — fresh wrapper ready.';
}
ml('preset').addEventListener('change', load);
ml('defaults').onclick = load;
ml('apply').onclick = apply;
function stopTest() {
  token++;
  clearTimeout(timeout);
  resolveWait?.();
  resolveWait = null;
  cancelAnimationFrame(frame);
  audio?.destroy();
  audio = null;
  analyser = null;
  ml('audio-status').textContent = 'Audio idle.';
  for (const k of ['level', 'cutoff', 'hold']) ml(k).textContent = '—';
  draw();
}
function draw() {
  const c = ml('wave'),
    g = c.getContext('2d');
  g.clearRect(0, 0, c.width, c.height);
  g.strokeStyle = '#373a50';
  g.beginPath();
  g.moveTo(0, c.height / 2);
  g.lineTo(c.width, c.height / 2);
  g.stroke();
  if (!analyser) return;
  const data = new Float32Array(analyser.fftSize);
  analyser.getFloatTimeDomainData(data);
  g.strokeStyle = '#bbaaf9';
  g.lineWidth = 1.5;
  g.beginPath();
  for (let i = 0; i < data.length; i++) {
    const x = (i / (data.length - 1)) * c.width,
      y = c.height / 2 - data[i] * c.height * 4;
    i ? g.lineTo(x, y) : g.moveTo(x, y);
  }
  g.stroke();
  frame = requestAnimationFrame(draw);
}
const wait = (ms) =>
  new Promise((r) => {
    resolveWait = r;
    timeout = setTimeout(() => {
      resolveWait = null;
      r();
    }, ms);
  });
async function playTest(kind) {
  stopTest();
  const id = token,
    opts = config();
  audio = new TearAudio({ enabled: true, ...opts.material.audio, ...opts.audio });
  const a = audio;
  ml('audio-status').textContent = 'Initializing audio…';
  // A browser may leave resume() pending indefinitely (autoplay or missing output).
  const ready = await Promise.race([a.unlock(), wait(3000).then(() => false)]);
  if (id !== token) return;
  clearTimeout(timeout);
  resolveWait?.();
  resolveWait = null;
  if (!ready || a.context?.state !== 'running' || !a.gain) {
    const detail = a.lastError || a.status;
    a.destroy();
    audio = null;
    ml('audio-status').textContent =
      'Audio unavailable (' + detail + '). Check browser permissions and audio output, then retry.';
    return;
  }
  analyser = a.context.createAnalyser();
  a.gain.connect(analyser);
  draw();
  ml('audio-status').textContent = 'Playing ' + kind + ' test…';
  const events =
    kind === 'fast'
      ? [[0, 2000, 44]]
      : kind === 'slow'
        ? Array.from({ length: 24 }, (_, i) => [i ? 28 : 0, 280, 2])
        : [
            ...Array.from({ length: 8 }, (_, i) => [i ? 28 : 0, 320, 2]),
            ...Array.from({ length: 8 }, (_, i) => [i ? 28 : 280, 320, 2]),
          ];
  for (const [delay, speed, newSegments] of events) {
    if (delay) await wait(delay);
    if (id !== token) return;
    a.update({ speed, newSegments, totalSegments: 48 });
    const p = a.lastParameters;
    if (p) {
      ml('level').textContent = p.level.toFixed(3);
      ml('cutoff').textContent = Math.round(p.cutoff) + ' Hz';
      ml('hold').textContent = Math.round(p.hold * 1000) + ' ms';
    }
  }
  await wait(400);
  if (id !== token) return;
  cancelAnimationFrame(frame);
  a.destroy();
  audio = null;
  analyser = null;
  draw();
  ml('audio-status').textContent = 'Test complete.';
}
for (const kind of ['slow', 'fast', 'paused']) ml(kind).onclick = () => playTest(kind);
ml('stop').onclick = stopTest;
ml('copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText(ml('code').value);
    ml('export-status').textContent = 'Copied.';
  } catch {
    ml('code').select();
    ml('export-status').textContent = 'Clipboard unavailable; use Ctrl+C.';
  }
};
ml('download').onclick = () => {
  const url = URL.createObjectURL(new Blob([ml('code').value], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'packanimator-material.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
window.addEventListener('pagehide', stopTest);
load();
draw();
