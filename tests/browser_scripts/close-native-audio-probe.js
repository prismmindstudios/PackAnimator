/* global audioProbe */
() => {
  audioProbe.context?.close().catch(() => {});
};
