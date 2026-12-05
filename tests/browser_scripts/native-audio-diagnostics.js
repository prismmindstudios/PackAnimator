/* global audioProbe */
() => ({
  state: audioProbe.context?.state ?? null,
  time: audioProbe.context?.currentTime ?? null,
  error: audioProbe.error ?? null,
  activation: navigator.userActivation?.hasBeenActive ?? null,
});
