/* global seen */
() => {
  window.seen = [];
  document.addEventListener('reveal', (e) => seen.push(e.detail.cardId));
};
