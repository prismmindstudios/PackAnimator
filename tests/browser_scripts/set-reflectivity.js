/* Browser evaluation fixture. */
(el) => {
  el.value = 0.4;
  el.dispatchEvent(new Event('input'));
};
