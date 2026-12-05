async ({ bundle, reference }) => {
  const bundleUrl = URL.createObjectURL(new Blob([bundle], { type: 'text/javascript' }));
  const referenceUrl = URL.createObjectURL(
    new Blob([reference.replace('../src/index.js', bundleUrl)], { type: 'text/javascript' })
  );
  const pack = document.createElement('rip-pack');
  try {
    const { WireframeFoilRenderer } = await import(referenceUrl);
    pack.config = {
      reducedMotion: true,
      renderer: (context) => new WireframeFoilRenderer(context),
    };
    document.body.append(pack);
    const controller = pack.animator;
    const root = controller.root;
    const count = () => root.querySelectorAll('[data-renderer-layer="wireframe"] polygon').length;
    const intact = count();
    controller.torn[2] = true;
    controller.render();
    const partial = count();
    const edgeCount = root.querySelectorAll('[data-renderer-layer="wireframe"] polyline').length;
    await pack.reveal();
    const revealed = pack.state === 'revealed';
    pack.reset();
    const reset = count();
    pack.remove();
    const cleaned = root.querySelectorAll('[data-renderer-layer="wireframe"]').length === 0;
    return { intact, partial, edgeCount, revealed, reset, cleaned };
  } finally {
    pack.remove();
    URL.revokeObjectURL(referenceUrl);
    URL.revokeObjectURL(bundleUrl);
  }
};
