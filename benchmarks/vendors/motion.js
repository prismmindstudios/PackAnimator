import { animate as motion } from 'motion';

window.benchmarkVendors = {
  Motion: async (nodes, duration) => {
    const animation = motion(
      nodes,
      { transform: ['translateX(0px)', 'translateX(48px)'], opacity: [1, 0.4] },
      { duration: duration / 1000, ease: 'linear' }
    );
    await animation;
    return () => animation.cancel();
  },
};
