/* Browser evaluation fixture. */
async (files) => {
  const urls = {};
  for (const n of [
    'scheduler.js',
    'physics.js',
    'effects.js',
    'surface-appearance.js',
    'materials.js',
    'tear-audio.js',
    'template.js',
    'timeline.js',
    'presentation.js',
    'foil-geometry.js',
    'surface-tear.js',
    'surface-renderer.js',
    'foil-renderer.js',
    'pack-animator.js',
    'rip-pack.js',
    'diagnostics.js',
    'index.js',
  ]) {
    let source = files[n];
    for (const [name, url] of Object.entries(urls)) source = source.replaceAll('./' + name, url);
    urls[n] = URL.createObjectURL(
      new Blob([source], {
        type: 'text/javascript',
      })
    );
  }
  try {
    const m = await import(urls['index.js']);
    if (
      typeof m.PackAnimator !== 'function' ||
      typeof m.TearAudio !== 'function' ||
      typeof m.Spring !== 'function' ||
      typeof m.computeFoilGeometry !== 'function' ||
      typeof m.SurfaceTear !== 'function' ||
      typeof m.SVGFoilRenderer !== 'function'
    )
      throw Error('Missing exports');
  } finally {
    Object.values(urls).forEach(URL.revokeObjectURL);
  }
};
