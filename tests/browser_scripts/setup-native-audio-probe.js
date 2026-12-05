/* global audioProbe */
() => {
  const b = document.createElement('button');
  b.id = 'audio-probe';
  b.textContent = 'Test audio backend';
  document.body.prepend(b);
  window.audioProbe = {};
  b.onclick = () => {
    try {
      const c = new AudioContext(),
        o = c.createOscillator(),
        g = c.createGain();
      window.audioProbe.context = c;
      g.gain.value = 0;
      o.connect(g);
      g.connect(c.destination);
      o.start();
      c.resume().catch((e) => (audioProbe.error = String(e)));
    } catch (e) {
      audioProbe.error = String(e);
    }
  };
};
