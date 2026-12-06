async ({ bundle, reference, config, lab }) => {
  const urls = [];
  const moduleURL = (source) => {
    const url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
    urls.push(url);
    return url;
  };
  try {
    const bundleURL = moduleURL(bundle);
    const referenceURL = moduleURL(reference.replace('../src/index.js', bundleURL));
    const configURL = moduleURL(config);
    const labURL = moduleURL(
      lab
        .replace('../src/browser.js', bundleURL)
        .replace('./config.js', configURL)
        .replace('./wireframe-renderer.js', referenceURL)
    );
    await import(labURL);
    window.animator = document.querySelector('#wireframe').animator;
  } finally {
    urls.forEach(URL.revokeObjectURL);
  }
};
