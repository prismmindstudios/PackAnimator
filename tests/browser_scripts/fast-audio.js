/* global animator */
async () => {
  const a = animator.tearAudio,
    c = a.context,
    n = c.createAnalyser(),
    samples = new Float32Array(n.fftSize);
  a.gain.connect(n);
  let source = a.source;
  const rms = () => {
    n.getFloatTimeDomainData(samples);
    return Math.sqrt(samples.reduce((s, x) => s + x * x, 0) / samples.length);
  };
  a.update({
    speed: 2000,
    newSegments: 44,
    totalSegments: 48,
  });
  await new Promise((r) => setTimeout(r, 45));
  const active = rms(),
    hold = a.lastParameters.hold;
  await new Promise((r) => setTimeout(r, 250));
  const idle = rms();
  a.gain.disconnect(n);
  return {
    active,
    idle,
    hold,
    same: a.source === source,
  };
};
