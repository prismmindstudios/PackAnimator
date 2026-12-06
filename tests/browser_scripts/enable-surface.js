(options) => {
  const pack = document.querySelector('#first');
  pack.config = {
    ...pack.config,
    tearMode: 'freeform',
    effects: { ...pack.config.effects, sound: false },
    ...options,
  };
  window.animator = pack.animator;
};
