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
    'browser.js',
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
    await import(urls['index.js']);
    const coreClean = !customElements.get('rip-pack');
    const c = await import(urls['rip-pack.js']);
    const componentClean = !customElements.get('rip-pack');
    const registered = c.registerRipPack();
    const b = await import(urls['browser.js']);
    const element = document.createElement('rip-pack');
    document.body.append(element);
    const state = element.state;
    element.remove();
    return {
      coreClean,
      componentClean,
      idempotent: registered === b.registerRipPack(),
      state,
    };
  } finally {
    Object.values(urls).forEach(URL.revokeObjectURL);
  }
};
