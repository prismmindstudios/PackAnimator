() => {
  const pack = document.querySelector('#canvas rip-pack');
  const renderer = pack.animator.renderer;
  const alpha = (x, y) =>
    renderer.ctx.getImageData(Math.round(x * renderer.ratio), Math.round(y * renderer.ratio), 1, 1)
      .data[3];
  return {
    state: pack.state,
    progress: pack.progress,
    backend: renderer.backend,
    cuts: pack.animator.surface?.snapshot().edges.length,
    opaque: alpha(110, 100),
    cut: alpha(190, 205),
    outside: alpha(30, 30),
    pending: renderer.frame,
    phase: renderer.phase,
  };
};
