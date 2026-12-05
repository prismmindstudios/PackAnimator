/* Browser evaluation fixture. */
(el) => {
  el.value = 24;
  el.dispatchEvent(new Event('input'));
};
