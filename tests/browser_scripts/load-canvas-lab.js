async ({ bundle, canvas, adapters, config, lab }) => {
  const urls = [];
  const moduleURL = (source) => {
    const url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
    urls.push(url);
    return url;
  };
  try {
    const base = moduleURL(bundle);
    const canvasURL = moduleURL(
      canvas
        .replaceAll('./foil-renderer.js', base)
        .replaceAll('./surface-appearance.js', base)
        .replaceAll('./scheduler.js', base)
    );
    const adaptersURL = moduleURL(adapters);
    const configURL = moduleURL(`export default ${JSON.stringify(config)};`);
    const module = await import(canvasURL);
    const lifecycle = await import(adaptersURL);
    window.CanvasFoilRenderer = module.CanvasFoilRenderer;
    window.mountPack = lifecycle.mountPack;
    await import(
      moduleURL(
        lab
          .replace('../src/browser.js', base)
          .replace('../src/canvas-renderer.js', canvasURL)
          .replace('../src/adapters.js', adaptersURL)
          .replace('./config.js', configURL)
      )
    );
    window.animator = document.querySelector('#canvas rip-pack').animator;
  } finally {
    urls.forEach(URL.revokeObjectURL);
  }
};
