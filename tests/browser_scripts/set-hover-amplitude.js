/* Browser evaluation fixture. */
(el) => {
  el.value = 12;
  el.dispatchEvent(new Event('input'));
};
