/* Browser evaluation fixture. */
() => {
  const el = document.querySelector('#first');
  window.old = el.animator;
  el.remove();
};
