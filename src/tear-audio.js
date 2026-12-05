/** Continuous, gesture-modulated noise. No DOM or runtime dependencies. */
const audioClamp = (v, min, max, fallback) =>
  Math.max(min, Math.min(max, Number.isFinite(v) ? v : fallback));
/** Smoothly saturating speed response with bounded spectral brightness and a coverage-dependent tail. */
export function tearSoundParameters(
  { speed = 0, newSegments = 0, totalSegments = 48 } = {},
  options = {}
) {
  const rate = audioClamp(speed, 0, 1e6, 0),
    velocity = rate / (rate + 420);
  const coverage = audioClamp(newSegments / Math.max(1, totalSegments), 0, 1, 0);
  const level =
    audioClamp(options.volume, 0, 0.5, 0.14) *
    (0.22 + 0.63 * Math.sqrt(velocity) + 0.1 * Math.sqrt(coverage));
  const hold =
    audioClamp(options.hold, 0.008, 0.15, 0.045) + 0.055 * Math.sqrt(coverage) * velocity;
  const lowpass = audioClamp(options.lowpass, 2000, 12000, 7500),
    brightness = audioClamp(options.brightness, 0, 4000, 1800);
  return {
    level: newSegments > 0 ? level : 0,
    hold,
    cutoff: lowpass * (0.73 + 0.27 * velocity) + brightness * velocity,
  };
}
export class TearAudio {
  constructor({
    enabled = false,
    volume = 0.14,
    hold = 0.045,
    attack = 0.003,
    release = 0.012,
    highpass = 420,
    lowpass = 7500,
    brightness = 1800,
    texture = 0.55,
  } = {}) {
    this.enabled = !!enabled;
    this.volume = audioClamp(volume, 0, 0.5, 0.14);
    this.hold = audioClamp(hold, 0.008, 0.15, 0.045);
    this.attack = audioClamp(attack, 0.001, 0.05, 0.003);
    this.release = audioClamp(release, 0.002, 0.1, 0.012);
    this.highpass = audioClamp(highpass, 60, 1800, 420);
    this.lowpass = audioClamp(lowpass, 2000, 12000, 7500);
    this.brightness = audioClamp(brightness, 0, 4000, 1800);
    this.texture = audioClamp(texture, 0, 1, 0.55);
    this.context = null;
    this.source = null;
    this.grains = 0;
    this.destroyed = false;
    this.lastParameters = null;
    this.lastError = null;
    this.unlockAttempt = 0;
  }
  /** The current context state, or a diagnostic state when no context is available. */
  get status() {
    if (this.destroyed) return 'destroyed';
    if (!this.enabled) return 'disabled';
    if (this.lastError) return 'error';
    if (!(globalThis.AudioContext || globalThis.webkitAudioContext)) return 'unsupported';
    return this.context?.state ?? 'idle';
  }
  /** Call from a trusted input event. Never reject or bypass autoplay restrictions. */
  unlock() {
    if (!this.enabled || this.destroyed) return Promise.resolve(false);
    const attempt = ++this.unlockAttempt;
    this.lastError = null;
    try {
      const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!Audio) return Promise.resolve(false);
      this.context ??= new Audio({ latencyHint: 'interactive' });
      const a = this.context;
      if (!this.source) {
        const buffer = a.createBuffer(1, Math.ceil(a.sampleRate * 3), a.sampleRate),
          d = buffer.getChannelData(0);
        let texture = 1,
          target = 1,
          next = 0;
        const smoothing = 1 - Math.exp(-1 / (a.sampleRate * 0.0015));
        for (let i = 0; i < d.length; i++) {
          if (i >= next) {
            target = 1 - this.texture * 0.65 * Math.random();
            next = i + Math.round(a.sampleRate * (0.002 + Math.random() * 0.01));
          }
          texture += (target - texture) * smoothing;
          d[i] = (Math.random() * 2 - 1) * texture * Math.min(1, i / 64, (d.length - 1 - i) / 64);
        }
        this.source = a.createBufferSource();
        this.source.buffer = buffer;
        this.source.loop = true;
        this.high = a.createBiquadFilter();
        this.high.type = 'highpass';
        this.high.frequency.value = this.highpass;
        this.high.Q.value = 0.4;
        this.low = a.createBiquadFilter();
        this.low.type = 'lowpass';
        this.low.frequency.value = Math.min(this.lowpass, a.sampleRate * 0.45);
        this.low.Q.value = 0.4;
        this.gain = a.createGain();
        this.gain.gain.value = 0;
        this.source.connect(this.high).connect(this.low).connect(this.gain).connect(a.destination);
        this.source.start();
      }
      if (a.state === 'running') return Promise.resolve(true);
      // Invoke resume synchronously in the gesture handler, before any await.
      return a.resume().then(
        () => this.context === a && !this.destroyed && this.enabled && a.state === 'running',
        (error) => {
          if (this.context === a && !this.destroyed && attempt === this.unlockAttempt)
            this.lastError = String(error);
          return false;
        }
      );
    } catch (error) {
      // A failed graph must not be reused. A later gesture can try again.
      this.lastError = String(error);
      this.disposeGraph();
      return Promise.resolve(false);
    }
  }
  disposeGraph() {
    const context = this.context;
    try {
      this.source?.stop();
    } catch {}
    for (const node of [this.source, this.high, this.low, this.gain]) {
      try {
        node?.disconnect();
      } catch {}
    }
    this.context = null;
    this.source = this.high = this.low = this.gain = null;
    try {
      context?.close().catch(() => {});
    } catch {}
  }
  holdParam(param, t) {
    if (typeof param.cancelAndHoldAtTime === 'function') param.cancelAndHoldAtTime(t);
    else {
      const value = param.value;
      param.cancelScheduledValues(t);
      param.setValueAtTime(value, t);
    }
  }
  update(input = {}) {
    if (!(input.newSegments > 0)) return false;
    return this.modulate(input);
  }
  modulate(input, overrideHold) {
    const a = this.context;
    if (!this.enabled || !this.source || !a || a.state !== 'running') return false;
    const p = tearSoundParameters(input, this);
    const t = a.currentTime,
      g = this.gain.gain;
    this.holdParam(g, t);
    g.setTargetAtTime(p.level, t, this.attack);
    g.setTargetAtTime(0, t + (overrideHold ?? p.hold), this.release);
    const cutoff = this.low.frequency;
    this.holdParam(cutoff, t);
    cutoff.setTargetAtTime(Math.min(a.sampleRate * 0.45, p.cutoff), t, 0.012);
    this.lastParameters = p;
    this.grains++;
    return true;
  }
  grain(speed = 120, segments = 1) {
    return this.modulate({ speed, newSegments: segments }, 0.12);
  }
  stop() {
    if (!this.gain || !this.context) return;
    const t = this.context.currentTime,
      g = this.gain.gain;
    this.holdParam(g, t);
    g.setTargetAtTime(0, t, this.release);
  }
  setEnabled(value) {
    this.enabled = !!value;
    if (!this.enabled) this.stop();
  }
  destroy() {
    if (this.destroyed) return;
    try {
      this.setEnabled(false);
    } catch (error) {
      this.lastError = String(error);
    } finally {
      this.destroyed = true;
      this.disposeGraph();
    }
  }
}
