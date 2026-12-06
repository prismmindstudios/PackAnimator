/* global animator */
() => {
  const layer = animator.renderer.surfaceLayer;
  const part = (name) => layer.layer.querySelector(`[data-surface-${name}]`);
  return {
    advanced: layer.advanced,
    fold: part('fold')?.getAttribute('d') ?? null,
    shadow: part('shadow')?.getAttribute('d') ?? null,
    crease: part('crease')?.getAttribute('d') ?? null,
    opacity: Number(part('spectrum')?.getAttribute('opacity') ?? 0),
    lighting: layer.lighting ?? null,
    mask: layer.maskCut.getAttribute('d'),
  };
};
