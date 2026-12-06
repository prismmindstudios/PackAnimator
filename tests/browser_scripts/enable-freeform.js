() => {
  const pack = document.querySelector('#first');
  pack.config = { ...pack.config, tearMode: 'profile', effects: { sound: false } };
  window.animator = pack.animator;
};
