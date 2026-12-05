import { getFrameScheduler, FrameDiagnostics } from '../src/browser.js';
const perfEl = (id) => document.getElementById(id),
  perfScheduler = getFrameScheduler(),
  perfStats = new FrameDiagnostics(),
  perfNext = new FrameDiagnostics();
const perfRoot = perfEl('instances'),
  perfProbe = perfEl('probe-pack');
let perfPacks = [],
  perfToken = null,
  perfLastUI = 0,
  perfBaseline = { ...perfScheduler.metrics },
  perfProbeFrame = null,
  perfProbeStamp = null,
  perfProbeGeneration = 0;
const perfCards = [{ id: 'perf-1', name: 'Atlas specimen', symbol: '✦' }];
perfProbe.config = { cards: perfCards, effects: { sound: false } };
// The bubbling pointermove listener runs after the synchronous handler inside the shadow root.
perfProbe.addEventListener('pointermove', (e) => {
  if (
    !e.composedPath().some((node) => node?.dataset?.part === 'hit') ||
    !['tearing', 'opening', 'revealed'].includes(perfProbe.state)
  )
    return;
  const now = performance.now(),
    stamp = e.timeStamp;
  if (!Number.isFinite(stamp) || stamp > now || now - stamp > 1000) return;
  perfStats.gesture(now - stamp);
  if (perfProbeFrame === null) {
    perfProbeStamp = stamp;
    const generation = perfProbeGeneration;
    perfProbeFrame = perfScheduler.request(() => {
      perfProbeFrame = null;
      if (generation === perfProbeGeneration)
        perfNext.gesture(Math.max(0, performance.now() - perfProbeStamp));
      if (perfToken === null) perfDraw();
    });
  }
});
const perfFmt = (n, d = 1) => (n === null ? '—' : n.toFixed(d));
function perfSnapshot() {
  const a = perfStats.snapshot(),
    b = perfNext.snapshot();
  return {
    ...a,
    nextFrameP95Ms: b.gestureP95Ms,
    instances: perfPacks.length,
    active: perfPacks.filter((p) => p.animator?.hoverLoop.running && !p.animator.hoverLoop.paused)
      .length,
    paused: perfPacks.filter((p) => p.animator?.hoverLoop.paused).length,
    nativeFrames: perfScheduler.metrics.nativeFrames - perfBaseline.nativeFrames,
    callbacks: perfScheduler.metrics.callbacks - perfBaseline.callbacks,
    queued: perfScheduler.pending,
    heapBytes: performance.memory?.usedJSHeapSize ?? null,
    refreshHz: perfStats.refreshHz,
  };
}
function perfDraw() {
  const s = perfSnapshot();
  const cells = [
    ['FPS', perfFmt(s.fps)],
    ['Mean interval', perfFmt(s.meanMs) + ' ms'],
    ['P95 interval', perfFmt(s.p95Ms) + ' ms'],
    ['Estimated missed slots', s.estimatedMissed],
    ['Samples', s.count],
    ['Active / paused', `${s.active} / ${s.paused}`],
    ['Native frames', s.nativeFrames],
    ['Library callbacks', s.callbacks],
    ['Gesture samples', s.gestureCount],
    ['Gesture p95', perfFmt(s.gestureP95Ms) + ' ms'],
    ['Next-frame p95', perfFmt(s.nextFrameP95Ms) + ' ms'],
    ['Queued callbacks', s.queued],
  ];
  perfEl('metrics').replaceChildren(
    ...cells.map(([label, value]) => {
      const div = document.createElement('div');
      div.className = 'metric';
      const small = document.createElement('small'),
        b = document.createElement('b');
      small.textContent = label;
      b.textContent = value;
      div.append(small, b);
      return div;
    })
  );
  const c = perfEl('hist'),
    g = c.getContext('2d');
  g.clearRect(0, 0, c.width, c.height);
  const max = Math.max(1, ...s.histogram);
  g.font = '12px system-ui';
  g.textAlign = 'center';
  s.histogram.forEach((n, i) => {
    const x = 35 + i * 130,
      h = (n / max) * 125;
    g.fillStyle = '#9f8de2';
    g.fillRect(x, 140 - h, 90, h);
    g.fillStyle = '#e7eaf4';
    g.fillText(String(n), x + 45, Math.max(12, 135 - h));
    g.fillText(['≤1.25×', '≤2.25×', '≤3.25×', '≤4.25×', '>4.25×'][i], x + 45, 162);
  });
  perfEl('memory').textContent =
    s.heapBytes === null
      ? 'JS heap estimate unavailable in this browser.'
      : `Approximate JS heap: ${(s.heapBytes / 1048576).toFixed(1)} MiB (page-wide, not retained memory).`;
}
function perfTick(t) {
  perfToken = null;
  perfStats.frame(t);
  if (t - perfLastUI >= 250) {
    perfLastUI = t;
    perfDraw();
  }
  perfToken = perfScheduler.request(perfTick);
}
function perfMeasure() {
  if (perfToken === null) perfToken = perfScheduler.request(perfTick);
}
function perfReset() {
  perfStats.reset();
  perfNext.reset();
  perfProbeGeneration++;
  if (perfProbeFrame !== null) perfScheduler.cancel(perfProbeFrame);
  perfProbeFrame = null;
  perfBaseline = { ...perfScheduler.metrics };
  perfLastUI = 0;
  perfDraw();
}
function perfStop() {
  for (const p of perfPacks) p.remove();
  perfPacks = [];
  if (perfToken !== null) perfScheduler.cancel(perfToken);
  perfToken = null;
  perfStats.discontinuity();
  perfEl('status').textContent = 'Stress instances removed; sampling stopped.';
  perfDraw();
}
function perfStart() {
  perfStop();
  perfReset();
  const count = Number(perfEl('count').value);
  for (let i = 0; i < count; i++) {
    const pack = document.createElement('rip-pack');
    pack.setAttribute('heading', `Instance ${i + 1}`);
    pack.config = {
      cards: perfCards,
      pauseOffscreen: perfEl('offscreen').checked,
      effects: { sound: false, debris: false },
      visualEffects: { glow: {}, particles: perfEl('particle').checked ? { count: 18 } : false },
    };
    perfRoot.append(pack);
    perfPacks.push(pack);
    pack.reveal();
  }
  perfEl('status').textContent =
    `Running ${count} instances; reveal transitions settle before hovering.`;
  perfMeasure();
}
perfEl('start').onclick = perfStart;
perfEl('stop').onclick = perfStop;
perfEl('reset').onclick = perfReset;
perfEl('hz').onchange = () => {
  perfStats.refreshHz = Number(perfEl('hz').value);
  perfReset();
};
perfEl('export').onclick = () => {
  const blob = new Blob([JSON.stringify(perfSnapshot(), null, 2)], { type: 'application/json' }),
    url = URL.createObjectURL(blob),
    a = document.createElement('a');
  a.href = url;
  a.download = 'packanimator-performance.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
document.addEventListener('visibilitychange', () => perfStats.discontinuity());
window.addEventListener('pagehide', perfStop);
perfProbe.addEventListener('tearprogress', () => {
  if (perfToken === null) perfDraw();
});
window.performanceLab = { snapshot: perfSnapshot, start: perfStart, stop: perfStop };
perfDraw();
