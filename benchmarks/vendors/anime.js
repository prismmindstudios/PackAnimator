import { animate as anime } from 'animejs';

window.benchmarkVendors = {
  'Anime.js': (nodes, duration) =>
    new Promise((resolve) => {
      const animation = anime(nodes, {
        translateX: 48,
        opacity: 0.4,
        duration,
        ease: 'linear',
        onComplete: () => resolve(() => animation.cancel()),
      });
    }),
};
