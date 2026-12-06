import '../src/browser.js';
import { FrameDiagnostics } from '../src/diagnostics.js';
import { Timeline, Easing } from '../src/timeline.js';
import studioArt from './config.js';
import {
  studioFields,
  studioDefaults,
  studioMaterial,
  studioGet,
  studioSet,
  validateStudioConfig,
  studioExportCode,
  studioImage,
} from './studio-model.js';

const studioById = (id) => document.getElementById(id);
const studioNode = (tag, text = '') => {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
};
const studioInitial = studioDefaults(studioArt);
let studioConfig = validateStudioConfig(studioInitial);
let studioRevision = 0;
let studioPacks = [];
const studioStats = new FrameDiagnostics();
let studioFrame = null;
let studioLastReport = 0;
let studioTimeline = null;
const studioInputs = new Map();

function studioMessage(message, error = false) {
  const status = studioById('studio-status');
  status.textContent = message;
  status.classList.toggle('error', error);
}

function studioExports() {
  studioById('config-json').value = JSON.stringify(studioConfig, null, 2);
  studioById('integration-code').value = studioExportCode(studioConfig);
}

function studioMetrics() {
  const pack = studioPacks[0];
  studioById('pack-state').textContent = pack?.state ?? '—';
  studioById('pack-progress').textContent = `${Math.round((pack?.progress ?? 0) * 100)}%`;
  studioById('grains').textContent = pack?.diagnostics?.audioGrains ?? 0;
  const result = studioStats.snapshot();
  studioById('fps').textContent = result.fps === null ? '—' : result.fps.toFixed(1);
  studioById('p95').textContent = result.p95Ms === null ? '—' : `${result.p95Ms.toFixed(1)} ms`;
  studioById('missed').textContent = result.count ? result.estimatedMissed : '—';
}

function studioMonitorTick(time) {
  studioFrame = null;
  if (!studioById('monitor').checked || document.hidden) return;
  studioStats.frame(time);
  if (time - studioLastReport > 250) {
    studioLastReport = time;
    studioMetrics();
  }
  studioFrame = requestAnimationFrame(studioMonitorTick);
}

function studioMonitor() {
  if (studioFrame !== null) cancelAnimationFrame(studioFrame);
  studioFrame = null;
  studioStats.discontinuity();
  if (studioById('monitor').checked && !document.hidden)
    studioFrame = requestAnimationFrame(studioMonitorTick);
  studioMetrics();
}

function studioMount() {
  // Removing the old components destroys their controllers, audio and effects.
  studioById('packs').replaceChildren();
  studioPacks = [];
  const count = Number(studioById('instances').value);
  for (let i = 0; i < count; i++) {
    const pack = studioNode('rip-pack');
    pack.setAttribute('heading', `Preview ${i + 1}`);
    pack.config = structuredClone(studioConfig);
    for (const type of [
      'tearstart',
      'tearprogress',
      'tearend',
      'tearcomplete',
      'reveal',
      'reset',
      'cardchange',
    ]) {
      pack.addEventListener(type, studioMetrics);
    }
    studioPacks.push(pack);
    studioById('packs').append(pack);
  }
  studioStats.reset();
  studioMetrics();
}

function studioCommit(
  candidate,
  message = 'Configuration applied. Preview reset.',
  refreshCards = false
) {
  try {
    const next = validateStudioConfig(candidate, studioArt);
    studioConfig = next;
    studioRevision++;
    studioSync();
    if (refreshCards) studioRenderCards();
    studioMount();
    studioExports();
    studioMessage(message);
    return true;
  } catch (error) {
    studioSync();
    studioMessage(error.message, true);
    return false;
  }
}

function studioEdit(path, value) {
  const candidate = structuredClone(studioConfig);
  if (path === 'material.preset') candidate.material = studioMaterial(value);
  else studioSet(candidate, path, value);
  studioCommit(candidate);
}

function studioFileInput(onImage) {
  const file = studioNode('input');
  file.type = 'file';
  file.accept = 'image/png,image/jpeg,image/webp,image/gif';
  file.setAttribute('aria-label', 'Choose a local image');
  file.addEventListener('change', async () => {
    const revision = studioRevision;
    const selected = file.files?.[0];
    if (!selected) return;
    if (
      selected.size > 2 * 1024 * 1024 ||
      !['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(selected.type)
    ) {
      studioMessage('Choose a PNG, JPEG, WebP or GIF up to 2 MB.', true);
      file.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (revision !== studioRevision) {
        studioMessage('Configuration changed while reading the file. Select it again.', true);
        return;
      }
      try {
        onImage(studioImage(reader.result));
      } catch (error) {
        studioMessage(error.message, true);
      }
      file.value = '';
    };
    reader.onerror = () => studioMessage('Unable to read the image.', true);
    reader.readAsDataURL(selected);
  });
  return file;
}

function studioImageField(label, getValue, onChange) {
  const box = studioNode('div');
  box.className = 'field';
  const wrap = studioNode('label', label);
  const input = studioNode('input');
  input.type = 'text';
  input.setAttribute('aria-label', label);
  const sync = () => {
    const value = getValue();
    input.value = value?.startsWith('data:') ? '' : (value ?? '');
    input.placeholder = value?.startsWith('data:')
      ? 'Embedded image — enter URL to replace'
      : 'Optional image URL';
  };
  input.addEventListener('change', () => {
    try {
      onChange(studioImage(input.value));
    } catch (error) {
      studioMessage(error.message, true);
      sync();
    }
  });
  wrap.append(input);
  const clear = studioNode('button', 'Clear image');
  clear.type = 'button';
  clear.addEventListener('click', () => onChange(null));
  box.append(wrap, studioFileInput(onChange), clear);
  sync();
  return { box, input, sync };
}

function studioBuildControls() {
  const groups = new Map();
  for (const [group, path, label, kind, max, step] of studioFields) {
    if (!groups.has(group)) {
      const detail = studioNode('details');
      detail.open = ['Interaction', 'Material'].includes(group);
      const fields = studioNode('div');
      fields.className = 'fields';
      detail.append(studioNode('summary', group), fields);
      studioById('controls').append(detail);
      groups.set(group, fields);
      if (group === 'Finish') {
        const row = studioNode('label', 'Advanced surface appearance');
        row.className = 'field check';
        const toggle = studioNode('input');
        toggle.id = 'advanced-finish';
        toggle.type = 'checkbox';
        row.append(toggle);
        fields.append(row);
        toggle.addEventListener('change', () => {
          studioEdit(
            'material.appearance',
            toggle.checked ? studioMaterial(studioConfig.material.preset).appearance : false
          );
        });
      }
    }
    const fields = groups.get(group);
    if (kind === 'image') {
      const entry = studioImageField(
        label,
        () => studioGet(studioConfig, path),
        (value) => studioEdit(path, value)
      );
      entry.input.id = `field-${path}`;
      studioInputs.set(path, entry);
      fields.append(entry.box);
      continue;
    }
    const wrap = studioNode('label');
    wrap.className = `field${kind === 'boolean' ? ' check' : ''}`;
    const caption = studioNode('span', label);
    const input = studioNode(Array.isArray(kind) ? 'select' : 'input');
    input.id = `field-${path}`;
    input.setAttribute('aria-label', label);
    const output = studioNode('output');
    if (Array.isArray(kind)) {
      for (const value of kind) {
        const option = studioNode('option', String(value));
        option.value = String(value);
        input.append(option);
      }
    } else if (kind === 'boolean') input.type = 'checkbox';
    else if (kind === 'color') input.type = 'color';
    else {
      input.type = 'range';
      input.min = kind;
      input.max = max;
      input.step = step;
      caption.append(output);
      input.addEventListener('input', () => {
        output.textContent = input.value;
      });
    }
    input.addEventListener('change', () => {
      const value = Array.isArray(kind)
        ? kind.find((item) => String(item) === input.value)
        : kind === 'boolean'
          ? input.checked
          : kind === 'color'
            ? input.value
            : Number(input.value);
      studioEdit(path, value);
    });
    wrap.append(caption, input);
    fields.append(wrap);
    studioInputs.set(path, { input, output });
  }
}

function studioSync() {
  studioById('advanced-finish').checked = studioConfig.material.appearance !== false;
  for (const [path, entry] of studioInputs) {
    if (entry.sync) {
      entry.sync();
      continue;
    }
    const { input, output } = entry;
    let value = studioGet(studioConfig, path);
    if (path.startsWith('material.appearance.')) {
      input.disabled = studioConfig.material.appearance === false;
      if (value === undefined)
        value = studioGet({ material: studioMaterial(studioConfig.material.preset) }, path);
    }
    if (['tearThreshold', 'bidirectionalTearing'].includes(path))
      input.disabled = studioConfig.tearMode === 'freeform';
    if (input.type === 'checkbox') input.checked = value;
    else input.value = String(value);
    output.textContent = String(value);
  }
}

function studioEditCard(index, key, value) {
  const candidate = structuredClone(studioConfig);
  if (key === 'image' && value === null) delete candidate.cards[index].image;
  else candidate.cards[index][key] = value;
  if (!studioCommit(candidate, 'Card updated. Preview reset.', true)) studioRenderCards();
}

function studioRenderCards() {
  const container = studioById('cards');
  container.replaceChildren();
  studioConfig.cards.forEach((card, index) => {
    const row = studioNode('div');
    row.className = 'card-editor';
    row.append(studioNode('h3', `Card ${index + 1}`));
    for (const key of ['id', 'name', 'symbol']) {
      const label = studioNode(
        'label',
        key === 'id' ? 'ID' : key === 'name' ? 'Name' : 'Fallback symbol'
      );
      const input = studioNode('input');
      input.type = 'text';
      input.maxLength = 200;
      input.value = card[key] ?? '✦';
      input.addEventListener('change', () => studioEditCard(index, key, input.value));
      label.append(input);
      row.append(label);
    }
    row.append(
      studioImageField(
        `Card ${index + 1} image`,
        () => studioConfig.cards[index].image,
        (value) => studioEditCard(index, 'image', value)
      ).box
    );
    const actions = studioNode('div');
    actions.className = 'bar';
    for (const [label, offset] of [
      ['Move up', -1],
      ['Move down', 1],
      ['Remove', 0],
    ]) {
      const button = studioNode('button', label);
      button.type = 'button';
      button.disabled = offset
        ? index + offset < 0 || index + offset >= studioConfig.cards.length
        : studioConfig.cards.length === 1;
      button.addEventListener('click', () => {
        const candidate = structuredClone(studioConfig);
        const [removed] = candidate.cards.splice(index, 1);
        if (offset) candidate.cards.splice(index + offset, 0, removed);
        studioCommit(candidate, 'Card collection updated.', true);
      });
      actions.append(button);
    }
    row.append(actions);
    container.append(row);
  });
  studioById('add-card').disabled = studioConfig.cards.length >= 20;
}

function studioTimelineOptions() {
  const at = Number(studioById('timeline-delay').value);
  const duration = Number(studioById('timeline-duration').value);
  const easing = studioById('timeline-easing').value;
  if (
    !Number.isFinite(at) ||
    at < 0 ||
    at > 3000 ||
    !Number.isFinite(duration) ||
    duration < 100 ||
    duration > 5000 ||
    !Object.hasOwn(Easing, easing)
  )
    throw new RangeError('Invalid timeline settings');
  return { at, duration, easing };
}

function studioTimelineCode() {
  try {
    const options = studioTimelineOptions();
    studioById('timeline-code').value =
      `import { Timeline } from 'packanimator/timeline';\nconst timeline = new Timeline();\ntimeline.add(progress => {\n  // Render your own animated property here.\n}, ${JSON.stringify(options)});\nawait timeline.play();`;
  } catch (error) {
    studioMessage(error.message, true);
  }
}

async function studioPlayTimeline() {
  try {
    const options = studioTimelineOptions();
    studioTimeline?.cancel();
    const object = studioById('timeline-object');
    const stage = studioById('timeline-stage');
    object.style.transform = 'translateX(0px)';
    const distance = Math.max(0, stage.clientWidth - object.offsetWidth - 24);
    const timeline = new Timeline({
      reducedMotion:
        studioConfig.reducedMotion === true ||
        (studioConfig.reducedMotion === 'auto' &&
          matchMedia('(prefers-reduced-motion: reduce)').matches),
    });
    studioTimeline = timeline;
    timeline.add((progress) => {
      object.style.transform = `translateX(${distance * progress}px)`;
    }, options);
    studioById('timeline-state').textContent = 'playing';
    const result = await timeline.play();
    if (studioTimeline === timeline) studioById('timeline-state').textContent = result.status;
  } catch (error) {
    studioMessage(error.message, true);
  }
}

studioBuildControls();
studioSync();
studioRenderCards();
studioMount();
studioExports();
studioTimelineCode();
studioMessage('Studio ready.');
studioById('defaults').addEventListener('click', () =>
  studioCommit(studioInitial, 'Defaults restored.', true)
);
studioById('add-card').addEventListener('click', () => {
  const candidate = structuredClone(studioConfig);
  let n = 1;
  while (candidate.cards.some((card) => card.id === `CARD-${n}`)) n++;
  candidate.cards.push({ id: `CARD-${n}`, name: `Card ${n}`, symbol: '✦' });
  studioCommit(candidate, 'Card added.', true);
});
studioById('instances').addEventListener('change', studioMount);
studioById('reset-preview').addEventListener('click', () => {
  for (const pack of studioPacks) pack.reset();
  studioMetrics();
});
studioById('open-preview').addEventListener('click', () => {
  for (const pack of studioPacks) pack.reveal();
});
studioById('monitor').addEventListener('change', studioMonitor);
studioById('clear-metrics').addEventListener('click', () => {
  studioStats.reset();
  studioMetrics();
});
document.addEventListener('visibilitychange', studioMonitor);
studioById('export-json').addEventListener('click', studioExports);
function studioImport(value) {
  try {
    if (value.length > 64 * 1024 * 1024) throw new RangeError('Configuration exceeds 64 MB');
    studioCommit(JSON.parse(value), 'Configuration imported.', true);
  } catch (error) {
    studioMessage(error.message, true);
  }
}
studioById('import-json').addEventListener('click', () =>
  studioImport(studioById('config-json').value)
);
studioById('import-file').addEventListener('change', async () => {
  const input = studioById('import-file');
  const file = input.files?.[0];
  const revision = studioRevision;
  try {
    if (!file) return;
    if (file.size > 64 * 1024 * 1024) throw new RangeError('Configuration exceeds 64 MB');
    const value = await file.text();
    if (revision !== studioRevision)
      throw new Error('Configuration changed while reading the file. Select it again.');
    studioImport(value);
  } catch (error) {
    studioMessage(error.message, true);
  } finally {
    input.value = '';
  }
});
studioById('download-json').addEventListener('click', () => {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(studioConfig, null, 2)], { type: 'application/json' })
  );
  const link = studioNode('a');
  link.href = url;
  link.download = 'packanimator-config.json';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
studioById('select-code').addEventListener('click', () => {
  studioById('integration-code').focus();
  studioById('integration-code').select();
});
for (const id of ['timeline-delay', 'timeline-duration', 'timeline-easing'])
  studioById(id).addEventListener('change', studioTimelineCode);
studioById('timeline-play').addEventListener('click', studioPlayTimeline);
studioById('timeline-pause').addEventListener('click', () => {
  if (studioTimeline?.state === 'paused') studioTimeline.resume();
  else studioTimeline?.pause();
  studioById('timeline-state').textContent = studioTimeline?.state ?? 'idle';
});
studioById('timeline-cancel').addEventListener('click', () => studioTimeline?.cancel());
window.addEventListener('pagehide', () => {
  if (studioFrame !== null) cancelAnimationFrame(studioFrame);
  studioFrame = null;
  studioTimeline?.cancel();
});
window.addEventListener('pageshow', studioMonitor);
