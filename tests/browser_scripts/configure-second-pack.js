/* Browser evaluation fixture. */
() =>
  (document.querySelector('#second').config = {
    visualEffects: {
      hover: false,
      tilt: false,
      holographic: false,
      glow: {
        color: '#abcdef',
      },
      particles: false,
    },
  });
