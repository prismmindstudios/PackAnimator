/* global animator */
() => {
  window.observedEvents = [];
  for (const n of ['tearcomplete', 'reveal', 'cardchange'])
    animator.on(n, (e) => window.observedEvents.push([n, e.detail.cardId, e.detail.count]));
};
