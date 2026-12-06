import '../src/browser.js';
import { Timeline, getFrameScheduler } from '../src/index.js';
import { CanvasFoilRenderer } from '../src/canvas-renderer.js';
import { summarize, frameSummary } from './metrics.js';

const scene = document.querySelector('#scene');
const nextFrame = () => new Promise(requestAnimationFrame);
async function settle() {
  await nextFrame();
  await nextFrame();
}
function countNodes(root = document) {
  let count = 0;
  for (const node of root.querySelectorAll('*')) {
    count++;
    if (node.shadowRoot) count += countNodes(node.shadowRoot);
  }
  return count;
}
const cleanup = async () => {
  scene.replaceChildren();
  scene.className = '';
  await settle();
};
async function observe(work) {
  const intervals = [];
  const longTasks = [];
  let previous;
  let handle;
  let observer;
  const supported = PerformanceObserver.supportedEntryTypes?.includes('longtask') ?? false;
  if (supported) {
    observer = new PerformanceObserver((list) =>
      longTasks.push(...list.getEntries().map((e) => e.duration))
    );
    observer.observe({ entryTypes: ['longtask'] });
  }
  function frame(now) {
    if (previous !== undefined && now > previous) intervals.push(now - previous);
    previous = now;
    handle = requestAnimationFrame(frame);
  }
  handle = requestAnimationFrame(frame);
  const start = performance.now();
  try {
    const detail = await work();
    const wallMs = performance.now() - start;
    await settle();
    return {
      ...detail,
      wallMs,
      frames: frameSummary(intervals),
      longTasks: supported ? summarize(longTasks) : null,
    };
  } finally {
    cancelAnimationFrame(handle);
    observer?.disconnect();
  }
}

async function transform(engine, count, duration) {
  await cleanup();
  scene.className = 'transforms';
  const nodes = Array.from({ length: count }, () => {
    const node = document.createElement('div');
    node.className = 'tile';
    scene.append(node);
    return node;
  });
  await settle();
  const finish = () => {
    const values = nodes.map((node) => {
      const style = getComputedStyle(node);
      return {
        x: new DOMMatrixReadOnly(style.transform === 'none' ? undefined : style.transform).m41,
        opacity: Number(style.opacity),
      };
    });
    if (values.some(({ x, opacity }) => Math.abs(x - 48) > 0.5 || Math.abs(opacity - 0.4) > 0.02)) {
      throw new Error(`${engine} did not complete equivalent transform`);
    }
  };
  const sample = await observe(async () => {
    if (engine === 'PackAnimator Timeline') {
      const t = new Timeline();
      // One track per target, matching the public tween workload.
      for (const node of nodes)
        t.add(
          (p) => {
            node.style.transform = `translateX(${48 * p}px)`;
            node.style.opacity = String(1 - 0.6 * p);
          },
          { at: 0, duration }
        );
      await t.play();
    } else if (engine === 'Native WAAPI') {
      const animations = nodes.map((node) =>
        node.animate(
          [
            { transform: 'translateX(0px)', opacity: 1 },
            { transform: 'translateX(48px)', opacity: 0.4 },
          ],
          { duration, easing: 'linear', fill: 'forwards' }
        )
      );
      try {
        await Promise.all(animations.map((a) => a.finished));
        finish();
      } finally {
        animations.forEach((a) => a.cancel());
      }
      return { targets: count, duration, endpointVerified: true };
    } else {
      const vendor = window.benchmarkVendors?.[engine];
      if (!vendor) throw new Error(`Missing comparator ${engine}`);
      const stop = await vendor(nodes, duration);
      try {
        finish();
      } finally {
        stop?.();
      }
      return { targets: count, duration, endpointVerified: true };
    }
    finish();
    return { targets: count, duration, endpointVerified: true };
  });
  await cleanup();
  return sample;
}

async function packs(backend, count, segments, repeats) {
  await cleanup();
  const beforeNodes = countNodes();
  const beforePending = getFrameScheduler().pending;
  const instances = Array.from({ length: count }, () => {
    const pack = document.createElement('rip-pack');
    pack.config = {
      tearMode: 'freeform',
      tearSegments: segments,
      reducedMotion: false,
      pauseOffscreen: false,
      effects: { sound: false, hover: false, holographic: false, glow: false, debris: false },
      visualEffects: {
        hover: false,
        tilt: false,
        holographic: false,
        glow: false,
        particles: false,
      },
      renderer:
        backend === 'Canvas'
          ? (context) => new CanvasFoilRenderer(context, { pixelRatio: 2 })
          : undefined,
    };
    scene.append(pack);
    if (backend === 'Canvas' && pack.animator.renderer.backend !== 'canvas')
      throw new Error('Canvas fell back to SVG');
    return pack;
  });
  await settle();
  const activeNodes = countNodes();
  const timings = [];
  const reveals = [];
  const sample = await observe(async () => {
    for (let cycle = 0; cycle < repeats; cycle++) {
      // The same non-separating cut path and coordinates feed the same topology on both backends.
      for (let step = 0; step < 20; step++) {
        const from = { x: 96 + step * 8, y: 175 + 15 * Math.sin(step / 3) };
        const to = { x: 96 + (step + 1) * 8, y: 175 + 15 * Math.sin((step + 1) / 3) };
        await nextFrame();
        const start = performance.now();
        for (const pack of instances) {
          const a = pack.animator;
          a.surface.trace(from, to);
          a.renderer.setPointer({ ...to, glow: false });
          a.render();
        }
        timings.push(performance.now() - start);
      }
      const start = performance.now();
      for (const pack of instances) {
        const a = pack.animator;
        a.surface.trace({ x: 40, y: 205 }, { x: 340, y: 205 });
        if (!a.surface.separated) throw new Error('Fixture did not separate material');
      }
      await Promise.all(instances.map((p) => p.reveal()));
      if (instances.some((p) => p.state !== 'revealed' || p.progress !== 1))
        throw new Error('Reveal not completed');
      reveals.push(performance.now() - start);
      instances.forEach((p) => p.reset());
    }
    return {
      targets: count,
      segments,
      repeats,
      cutUpdateMs: summarize(timings),
      revealWallMs: summarize(reveals),
    };
  });
  const controllers = instances.map((p) => p.animator);
  await cleanup();
  const afterNodes = countNodes();
  const afterPending = getFrameScheduler().pending;
  if (
    afterNodes !== beforeNodes ||
    afterPending !== beforePending ||
    controllers.some((a) => a.state !== 'destroyed')
  ) {
    throw new Error('Pack cleanup regression');
  }
  return {
    ...sample,
    cleanup: { beforeNodes, activeNodes, afterNodes, beforePending, afterPending },
  };
}

async function lifecycle(backend, cycles) {
  await cleanup();
  const beforeNodes = countNodes();
  const beforePending = getFrameScheduler().pending;
  for (let i = 0; i < cycles; i++) {
    const pack = document.createElement('rip-pack');
    pack.config = {
      tearMode: 'freeform',
      reducedMotion: true,
      effects: { sound: false, hover: false, glow: false, holographic: false, debris: false },
      renderer:
        backend === 'Canvas'
          ? (context) => new CanvasFoilRenderer(context, { pixelRatio: 2 })
          : undefined,
    };
    scene.append(pack);
    const controller = pack.animator;
    if (backend === 'Canvas' && controller.renderer.backend !== 'canvas')
      throw new Error('Canvas fell back to SVG');
    controller.surface.trace({ x: 40, y: 205 }, { x: 340, y: 205 });
    await pack.reveal();
    if (pack.state !== 'revealed') throw new Error('Lifecycle reveal failed');
    pack.reset();
    pack.remove();
    if (controller.state !== 'destroyed') throw new Error('Controller not destroyed');
  }
  await settle();
  const afterNodes = countNodes();
  const afterPending = getFrameScheduler().pending;
  if (afterNodes !== beforeNodes || afterPending !== beforePending)
    throw new Error('Lifecycle cleanup regression');
  return { cycles, beforeNodes, afterNodes, beforePending, afterPending };
}

async function run(method, params) {
  const work = { transform, packs, lifecycle }[method];
  if (!work) throw new Error('Unknown workload');
  let timeout;
  try {
    return await Promise.race([
      work(...params),
      new Promise((_, reject) => {
        timeout = setTimeout(() => reject(new Error('Benchmark timed out')), 30000);
      }),
    ]);
  } finally {
    clearTimeout(timeout);
  }
}
window.packBenchmark = { run, ready: true };
