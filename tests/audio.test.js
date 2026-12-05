import test from 'node:test';
import assert from 'node:assert/strict';
import { TearAudio } from '../src/tear-audio.js';
// A minimal graph double for lifecycle tests; browser tests exercise actual audio.
function installAudio(t, Context) {
  const saved = Object.getOwnPropertyDescriptor(globalThis, 'AudioContext');
  Object.defineProperty(globalThis, 'AudioContext', { configurable: true, value: Context });
  t.after(() =>
    saved
      ? Object.defineProperty(globalThis, 'AudioContext', saved)
      : delete globalThis.AudioContext
  );
}
function param() {
  return {
    value: 0,
    cancelScheduledValues() {},
    setValueAtTime() {},
    setTargetAtTime() {},
  };
}
function node() {
  return {
    connect(next) {
      return next;
    },
    disconnect() {},
    start() {},
    stop() {},
    frequency: param(),
    Q: param(),
    gain: param(),
  };
}
class MockContext {
  constructor() {
    this.state = 'suspended';
    this.sampleRate = 1000;
    this.currentTime = 0;
    this.destination = node();
  }
  createBuffer(_channels, length) {
    return { getChannelData: () => new Float32Array(length) };
  }
  createBufferSource() {
    return node();
  }
  createBiquadFilter() {
    return node();
  }
  createGain() {
    return node();
  }
  resume() {
    this.state = 'running';
    return Promise.resolve();
  }
  close() {
    this.state = 'closed';
    return Promise.resolve();
  }
}
test('audio opt-in and successful unlock preserve a single graph', async (t) => {
  installAudio(t, MockContext);
  const a = new TearAudio();
  assert.equal(a.status, 'disabled');
  assert.equal(await a.unlock(), false);
  assert.equal(a.context, null);
  a.setEnabled(true);
  assert.equal(a.status, 'idle');
  assert.equal(await a.unlock(), true);
  assert.equal(a.status, 'running');
  const source = a.source;
  assert.equal(await a.unlock(), true);
  assert.equal(a.source, source);
  assert.equal(a.update({ newSegments: 0 }), false);
  a.destroy();
  assert.equal(a.status, 'destroyed');
  assert.equal(await a.unlock(), false);
  assert.equal(a.context, null);
});
test('audio initialization exceptions are observable and a later gesture can retry', async (t) => {
  let fail = true,
    abandoned;
  class BrokenOnce extends MockContext {
    createBiquadFilter() {
      if (fail) {
        fail = false;
        abandoned = this;
        throw new Error('graph creation failed');
      }
      return super.createBiquadFilter();
    }
  }
  installAudio(t, BrokenOnce);
  const a = new TearAudio({ enabled: true });
  assert.equal(await a.unlock(), false);
  assert.equal(a.status, 'error');
  assert.match(a.lastError, /graph creation failed/);
  assert.equal(a.source, null);
  assert.equal(abandoned.state, 'closed');
  assert.equal(await a.unlock(), true);
  assert.equal(a.lastError, null);
  a.destroy();
});
test('resume rejection remains retryable without replacing the noise source', async (t) => {
  let reject = true;
  class BlockedOnce extends MockContext {
    resume() {
      if (reject) {
        reject = false;
        return Promise.reject(new Error('autoplay blocked'));
      }
      return super.resume();
    }
  }
  installAudio(t, BlockedOnce);
  const a = new TearAudio({ enabled: true });
  assert.equal(await a.unlock(), false);
  assert.match(a.lastError, /autoplay blocked/);
  const source = a.source;
  assert.equal(await a.unlock(), true);
  assert.equal(a.status, 'running');
  assert.equal(a.source, source);
  a.destroy();
});
test('late resume after destroy cannot report readiness or revive the graph', async (t) => {
  let settle;
  class DelayedContext extends MockContext {
    resume() {
      return new Promise((resolve) => {
        settle = resolve;
      });
    }
  }
  installAudio(t, DelayedContext);
  const a = new TearAudio({ enabled: true });
  const ready = a.unlock();
  assert.equal(a.status, 'suspended');
  a.destroy();
  settle();
  assert.equal(await ready, false);
  assert.equal(a.status, 'destroyed');
  assert.equal(a.source, null);
});
