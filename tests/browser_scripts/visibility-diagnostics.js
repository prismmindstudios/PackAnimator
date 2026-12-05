/* global visibilityProbe */
() => {
  const { root, manager } = visibilityProbe;
  const b = root.getBoundingClientRect();
  return {
    visible: manager.visible,
    paused: manager.loop.paused,
    running: manager.loop.running,
    frames: manager.loop.stats.frames,
    top: b.top,
    bottom: b.bottom,
    viewport: innerHeight,
  };
};
