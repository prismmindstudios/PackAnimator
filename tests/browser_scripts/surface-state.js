/* global animator */
() => {
  const snapshot = animator.surface.snapshot();
  const layer = animator.renderer.surfaceLayer;
  return {
    state: animator.state,
    progress: animator.progress,
    regions: snapshot.regions.length,
    edges: snapshot.edges.length,
    pieces: layer.pieces.length,
    mask: layer.maskCut.getAttribute('d'),
    animations: layer.animations.length,
    wireframe: layer.wireframe,
  };
};
