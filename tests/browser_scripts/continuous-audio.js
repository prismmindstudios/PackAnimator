/* global animator */
async () => {
  const a = animator.tearAudio,
    source = a.source,
    context = a.context,
    analyser = context.createAnalyser();
  a.gain.connect(analyser);
  const samples = new Float32Array(analyser.fftSize);
  const rms = () => {
    analyser.getFloatTimeDomainData(samples);
    return Math.sqrt(samples.reduce((s, x) => s + x * x, 0) / samples.length);
  };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  let accepted = 0;
  for (let i = 0; i < 10; i++) {
    accepted += Number(
      a.update({
        newSegments: 1,
        speed: 350,
      })
    );
    await wait(10);
  }
  const active = rms();
  await wait(250);
  const idle = rms();
  a.gain.disconnect(analyser);
  return {
    accepted,
    active,
    idle,
    same: source === a.source,
  };
};
