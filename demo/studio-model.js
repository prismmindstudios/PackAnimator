import { resolveMaterial } from '../src/materials.js';
import { resolveSurfaceAppearance } from '../src/surface-appearance.js';

// Studio's editable subset is explicit; arbitrary renderer factories and callbacks
// are not serializable. Never merge untrusted JSON into live objects.
export const studioFields = [
  ['Interaction', 'tearMode', 'Tear mode', ['freeform', 'seam', 'profile']],
  ['Interaction', 'tearSegments', 'Mesh / seam resolution', 8, 200, 1],
  ['Interaction', 'tearThreshold', 'Seam / profile opening threshold', 0.01, 1, 0.01],
  ['Interaction', 'persistentTearing', 'Keep partial cuts', 'boolean'],
  ['Interaction', 'bidirectionalTearing', 'Allow reverse seam / profile tearing', 'boolean'],
  ['Interaction', 'reducedMotion', 'Motion preference', ['auto', true, false]],
  ['Interaction', 'pauseOffscreen', 'Pause effects offscreen', 'boolean'],
  ['Material', 'material.preset', 'Preset', ['foil', 'paper', 'plastic', 'cardboard']],
  ['Material', 'material.resistance', 'Resistance', 1, 3, 0.05],
  ['Material', 'material.flexibility', 'Flexibility', 0, 1.5, 0.05],
  ['Material', 'material.reflectivity', 'Reflectivity', 0, 1, 0.01],
  ['Material', 'material.roughness', 'Roughness', 0, 2, 0.05],
  ['Finish', 'material.appearance.curl', 'Edge curl', 0, 1, 0.01],
  ['Finish', 'material.appearance.crease', 'Creases', 0, 1, 0.01],
  ['Finish', 'material.appearance.holographic', 'Spectral reflection', 0, 1, 0.01],
  ['Sound', 'effects.sound', 'Enable synthesized sound', 'boolean'],
  ['Sound', 'audio.volume', 'Volume', 0, 0.5, 0.01],
  ['Sound', 'material.audio.highpass', 'High-pass (Hz)', 60, 1800, 1],
  ['Sound', 'material.audio.lowpass', 'Low-pass (Hz)', 2000, 12000, 1],
  ['Sound', 'material.audio.brightness', 'Brightness', 0, 4000, 1],
  ['Sound', 'material.audio.texture', 'Texture', 0, 1, 0.05],
  ['Effects', 'effects.glow', 'Wrapper glow', 'boolean'],
  ['Effects', 'effects.debris', 'Tear debris', 'boolean'],
  ['Effects', 'effects.hover', 'Card hover', 'boolean'],
  ['Effects', 'effects.holographic', 'Card tilt and shine', 'boolean'],
  ['Effects', 'visualEffects.hover.amplitude', 'Hover amplitude (px)', 0, 40, 1],
  ['Effects', 'visualEffects.hover.frequency', 'Hover frequency (Hz)', 0, 3, 0.05],
  ['Effects', 'visualEffects.tilt.maxX', 'Tilt X (degrees)', 0, 45, 1],
  ['Effects', 'visualEffects.tilt.maxY', 'Tilt Y (degrees)', 0, 45, 1],
  ['Effects', 'visualEffects.holographic.intensity', 'Card shine', 0, 1, 0.05],
  ['Artwork', 'theme.foilColor', 'Foil accent', 'color'],
  ['Artwork', 'theme.wrapperImage', 'Wrapper image URL', 'image'],
  ['Artwork', 'theme.cardBackImage', 'Card back image URL', 'image'],
  ['Artwork', 'theme.cardWidth', 'Card width', 40, 600, 1],
  ['Artwork', 'theme.cardHeight', 'Card height', 40, 800, 1],
  ['Artwork', 'presentation', 'Card layout', ['showcase', 'stack', 'fan', 'grid']],
];

export function studioMaterial(preset) {
  const material = resolveMaterial(preset);
  const { curl, crease, holographic } = resolveSurfaceAppearance({ ...material, flexibility: 1.5 });
  return { ...material, appearance: { curl, crease, holographic } };
}

export function studioDefaults(art = {}) {
  return {
    tearMode: 'freeform',
    tearSegments: 48,
    tearThreshold: 0.93,
    persistentTearing: true,
    bidirectionalTearing: true,
    reducedMotion: 'auto',
    pauseOffscreen: true,
    material: studioMaterial('foil'),
    audio: { volume: 0.14 },
    effects: { glow: true, debris: true, hover: true, holographic: true, sound: false },
    visualEffects: {
      hover: { amplitude: 4, frequency: 0.55 },
      tilt: { maxX: 10, maxY: 12 },
      holographic: { intensity: 0.8 },
    },
    theme: {
      foilColor: '#8b5cf6',
      wrapperImage: art.theme?.wrapperImage ?? null,
      cardBackImage: art.theme?.cardBackImage ?? null,
      cardWidth: 180,
      cardHeight: 260,
    },
    presentation: 'showcase',
    cards: art.cards?.map((card) => ({ ...card })) ?? [
      { id: 'AT-001', name: 'Phoenix Dragon', symbol: '✦' },
    ],
  };
}

export function studioGet(object, path) {
  return path.split('.').reduce((value, key) => value?.[key], object);
}

export function studioSet(object, path, value) {
  const keys = path.split('.');
  if (keys.some((key) => ['__proto__', 'prototype', 'constructor'].includes(key)))
    throw new TypeError('Unsafe configuration path');
  const target = keys.slice(0, -1).reduce((parent, key) => (parent[key] ??= {}), object);
  target[keys.at(-1)] = value;
}

function studioRecord(value, label) {
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    ![Object.prototype, null].includes(Object.getPrototypeOf(value))
  )
    throw new TypeError(`${label} must be an object`);
  return value;
}

export function studioImage(value) {
  if (value === null || value === '') return null;
  if (typeof value !== 'string' || value.length > 2800000 || /[\u0000-\u001f\u007f]/.test(value))
    throw new TypeError('Invalid image URL or image exceeds 2 MB');
  const url = value.trim();
  if (!url) return null;
  if (/^data:image\/(?:png|jpeg|webp|gif|svg\+xml);base64,[A-Za-z0-9+/]+={0,2}$/i.test(url))
    return url;
  // Only image URLs are exported, never executable HTML or event handlers.
  if (!/^https?:\/\//i.test(url) && (/^[a-z][a-z0-9+.-]*:/i.test(url) || /^[/\\]{2}/.test(url)))
    throw new TypeError('Use an HTTP(S), relative or supported image data URL');
  return url;
}

function studioValue(field, value) {
  const [, path, , kind, max, step] = field;
  if (Array.isArray(kind)) {
    if (!kind.includes(value)) throw new RangeError(`Invalid ${path}`);
  } else if (kind === 'boolean') {
    if (typeof value !== 'boolean') throw new TypeError(`${path} must be boolean`);
  } else if (kind === 'image') return studioImage(value);
  else if (kind === 'color') {
    if (typeof value !== 'string' || !/^#[0-9a-f]{6}$/i.test(value))
      throw new TypeError('Use a six-digit hex color');
  } else if (
    !Number.isFinite(value) ||
    value < kind ||
    value > max ||
    (step === 1 && !Number.isInteger(value))
  )
    throw new RangeError(`${path} must be between ${kind} and ${max}`);
  return value;
}

function studioCard(value) {
  studioRecord(value, 'Card');
  for (const key of Object.keys(value))
    if (!['id', 'name', 'symbol', 'image'].includes(key))
      throw new TypeError(`Unsupported card field: ${key}`);
  const card = {};
  for (const key of ['id', 'name', 'symbol']) {
    if (key === 'symbol' && value[key] === undefined) continue;
    if (typeof value[key] !== 'string' || !value[key].trim() || value[key].length > 200)
      throw new TypeError(`Invalid card ${key}`);
    card[key] = value[key];
  }
  const image = studioImage(value.image ?? null);
  if (image) card.image = image;
  return card;
}

export function validateStudioConfig(input, art = {}) {
  studioRecord(input, 'Configuration');
  const fields = new Map(studioFields.map((field) => [field[1], field]));
  const output = studioDefaults(art);
  if (input.material !== undefined) {
    studioRecord(input.material, 'Material');
    if (input.material.preset !== undefined)
      output.material = studioMaterial(
        studioValue(fields.get('material.preset'), input.material.preset)
      );
  }
  function visit(value, prefix = '') {
    for (const [key, child] of Object.entries(studioRecord(value, prefix || 'Configuration'))) {
      const path = prefix ? `${prefix}.${key}` : key;
      if (path === 'cards') {
        if (!Array.isArray(child) || child.length < 1 || child.length > 20)
          throw new RangeError('Provide 1–20 cards');
        output.cards = child.map(studioCard);
        if (new Set(output.cards.map((card) => card.id)).size !== output.cards.length)
          throw new TypeError('Card IDs must be unique');
      } else if (path === 'material.appearance' && child === false)
        output.material.appearance = false;
      else if (fields.has(path)) studioSet(output, path, studioValue(fields.get(path), child));
      else if ([...fields.keys()].some((field) => field.startsWith(`${path}.`))) visit(child, path);
      else throw new TypeError(`Unsupported Studio option: ${path}`);
    }
  }
  visit(input);
  resolveMaterial(output.material);
  return output;
}

export function studioExportCode(config) {
  const serialized = JSON.stringify(validateStudioConfig(config), null, 2).replaceAll(
    '<',
    '\\u003c'
  );
  return `import 'packanimator/browser';\n\nconst pack = document.querySelector('rip-pack');\npack.config = ${serialized};\n`;
}
