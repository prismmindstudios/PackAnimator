import { gsap } from 'gsap';

window.benchmarkVendors = {
  GSAP: (nodes, duration) =>
    new Promise((resolve) => {
      const tween = gsap.to(nodes, {
        x: 48,
        opacity: 0.4,
        duration: duration / 1000,
        ease: 'none',
        onComplete: () => resolve(() => tween.kill()),
      });
    }),
};
