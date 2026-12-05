/* global SVGFoilRenderer */
async () => {
  const calls = [];
  const pack = document.createElement('rip-pack');
  let adapter;
  pack.config = {
    reducedMotion: true,
    renderer: (context) => {
      const surface = new SVGFoilRenderer(context);
      adapter = {
        configure(config) {
          calls.push('configure');
          surface.configure(config);
        },
        render(geometry) {
          calls.push(`render:${geometry.progress}`);
          surface.render(geometry);
          geometry.upper[0][0] = -999;
        },
        setPointer(pointer) {
          surface.setPointer(pointer);
        },
        beginReveal() {
          calls.push('opening');
        },
        setVisible(visible) {
          calls.push(`visible:${visible}`);
          surface.setVisible(visible);
        },
        renderParticles(particles, opacity) {
          calls.push(`particles:${particles.length}`);
          surface.renderParticles(particles, opacity);
        },
        destroy() {
          calls.push('destroy');
          surface.destroy();
        },
      };
      return adapter;
    },
  };
  document.body.append(pack);
  const controller = pack.animator;
  const injected = controller.renderer === adapter;
  const other = document.querySelector('#first').animator;
  const independent = other.renderer !== adapter;
  await pack.reveal();
  const revealed = pack.state === 'revealed' && pack.progress === 1;
  const hidden = controller.svg.style.visibility === 'hidden';
  pack.reset();
  const reset =
    pack.state === 'sealed' && pack.progress === 0 && controller.svg.style.visibility === '';
  const intact = controller.$('top-path').getAttribute('d').startsWith('M88,60');
  pack.remove();
  controller.destroy();
  return { calls, injected, independent, revealed, hidden, reset, intact };
};
