/* global TearAudio */
() => {
  TearAudio.prototype.unlock = () => new Promise(() => {});
};
