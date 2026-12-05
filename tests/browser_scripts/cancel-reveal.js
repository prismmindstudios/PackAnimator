/* global animator, seen */
() => {
  window.seen = 0;
  animator.on('reveal', () => seen++);
  animator.reveal();
  animator.reset();
};
