/* Browser evaluation fixture. */
() => {
  let p = document.querySelector('#first');
  p.config = {
    ...p.config,
    material: 'cardboard',
  };
  window.animator = p.animator;
};
