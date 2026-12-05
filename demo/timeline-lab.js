import { Timeline, Easing } from '../src/timeline.js';
const $tl = (id) => document.getElementById(id);
const cardTL = $tl('sample-card'),
  foilTL = $tl('foil-sample');
let currentTL = null,
  revisionTL = 0,
  rafTL = null,
  clipsTL = [];
$tl('reduced').checked = matchMedia('(prefers-reduced-motion: reduce)').matches;
function configTL() {
  const parallel = $tl('mode').value === 'overlap';
  return [
    { name: 'Foil removal', at: 0, duration: 680 },
    { name: 'Card emergence', at: parallel ? 150 : 680, duration: 600 },
    { name: 'Card rotation', at: parallel ? 680 : 1280, duration: 750 },
    { name: 'Glow activation', at: parallel ? 1080 : 2030, duration: 500 },
  ];
}
function resetVisualTL() {
  foilTL.style.transform = 'none';
  foilTL.style.opacity = '1';
  cardTL.style.opacity = '0';
  cardTL.style.transform = 'translateY(24px) scale(.82) rotateY(0deg)';
  cardTL.style.filter = 'none';
}
function setButtonsTL(state) {
  $tl('pause').disabled = state !== 'playing';
  $tl('resume').disabled = state !== 'paused';
  $tl('cancel').disabled = !['paused', 'playing'].includes(state);
}
function drawTL(time) {
  $tl('elapsed').textContent = Math.round(time);
  const duration = Number($tl('duration').textContent);
  for (const { track, fill, head } of clipsTL) {
    const p = Math.max(0, Math.min(1, (time - track.at) / track.duration));
    fill.style.width = p * 100 + '%';
    head.style.left = Math.min(99.7, (time / duration) * 100) + '%';
  }
}
function refreshTL() {
  const config = configTL(),
    duration = Math.max(...config.map((t) => t.at + t.duration));
  $tl('duration').textContent = duration;
  $tl('tracks').replaceChildren();
  clipsTL = [];
  for (const track of config) {
    const line = document.createElement('div');
    line.className = 'track';
    const label = document.createElement('div');
    label.className = 'track-label';
    for (const txt of [track.name, `${track.at}–${track.at + track.duration} ms`]) {
      const span = document.createElement('span');
      span.textContent = txt;
      label.append(span);
    }
    const rail = document.createElement('div');
    rail.className = 'rail';
    const clip = document.createElement('div');
    clip.className = 'clip';
    clip.style.left = (track.at / duration) * 100 + '%';
    clip.style.width = (track.duration / duration) * 100 + '%';
    const fill = document.createElement('div');
    fill.className = 'fill';
    clip.append(fill);
    const head = document.createElement('div');
    head.className = 'playhead';
    rail.append(clip, head);
    line.append(label, rail);
    $tl('tracks').append(line);
    clipsTL.push({ track, fill, head });
  }
  $tl('example').textContent =
    'const timeline = new Timeline();\n' +
    config
      .map(
        (t, i) =>
          `timeline.add(render${i + 1}, {\n  at: ${t.at}, duration: ${t.duration},\n  easing: '${$tl('easing').value}'\n});`
      )
      .join('\n') +
    '\nawait timeline.play();';
  drawTL(0);
}
function stopTL() {
  revisionTL++;
  currentTL?.cancel();
  currentTL = null;
  if (rafTL !== null) cancelAnimationFrame(rafTL);
  rafTL = null;
}
function resetTL() {
  stopTL();
  resetVisualTL();
  refreshTL();
  setButtonsTL('idle');
  $tl('status').textContent = 'Ready';
}
function playTL() {
  resetTL();
  const revision = revisionTL;
  let rise = 0,
    rotation = 0;
  const transform = () => {
    cardTL.style.transform = `translateY(${24 * (1 - rise)}px) scale(${0.82 + 0.18 * rise}) rotateY(${180 * rotation}deg)`;
  };
  const renders = [
    (p) => {
      foilTL.style.transform = `translate(${100 * p}px,${-150 * p}px) rotate(${45 * p}deg)`;
      foilTL.style.opacity = String(1 - p);
    },
    (p) => {
      rise = p;
      cardTL.style.opacity = String(p);
      transform();
    },
    (p) => {
      rotation = p;
      transform();
    },
    (p) => (cardTL.style.filter = `drop-shadow(0 0 ${20 * p}px rgba(198,166,255,${0.8 * p}))`),
  ];
  const timeline = new Timeline({ reducedMotion: $tl('reduced').checked });
  currentTL = timeline;
  window.labTimeline = timeline;
  configTL().forEach((t, i) => timeline.add(renders[i], { ...t, easing: $tl('easing').value }));
  setButtonsTL('playing');
  $tl('status').textContent = 'Playing';
  const tick = () => {
    if (revision !== revisionTL) return;
    drawTL(timeline.elapsed);
    if (['playing', 'paused'].includes(timeline.state)) rafTL = requestAnimationFrame(tick);
  };
  timeline.play().then((result) => {
    if (revision !== revisionTL) return;
    drawTL(timeline.elapsed);
    setButtonsTL(result.status);
    $tl('status').textContent =
      result.status === 'completed' ? 'Completed' : 'Cancelled — current frame retained';
  });
  tick();
}
$tl('play').onclick = playTL;
$tl('pause').onclick = () => {
  if (currentTL?.pause()) {
    setButtonsTL('paused');
    $tl('status').textContent = 'Paused';
  }
};
$tl('resume').onclick = () => {
  if (currentTL?.resume()) {
    setButtonsTL('playing');
    $tl('status').textContent = 'Playing';
  }
};
$tl('cancel').onclick = () => currentTL?.cancel();
$tl('reset').onclick = resetTL;
for (const id of ['mode', 'easing', 'reduced']) $tl(id).onchange = resetTL;
resetTL();
