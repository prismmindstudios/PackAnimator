() => {
  const pack = document.querySelector('#first');
  pack.config = { ...pack.config, tearMode: 'freeform', effects: { sound: false } };
  window.animator = pack.animator;
};
