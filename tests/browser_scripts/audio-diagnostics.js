/* global animator */
() => {
  const a = animator.tearAudio;
  return {
    status: a.status,
    error: a.lastError,
    contextState: a.context?.state ?? null,
    sampleRate: a.context?.sampleRate ?? null,
    currentTime: a.context?.currentTime ?? null,
    userActivation: navigator.userActivation?.hasBeenActive ?? null,
    visibility: document.visibilityState,
  };
};
