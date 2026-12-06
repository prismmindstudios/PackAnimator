# PackAnimator 0.1.0-beta.2

Experimental framework-independent browser animation library. Predetermined fictional collectibles only; no payments, random selection or runtime dependencies. RipLab is the planned PHP reference application. MIT licensed (Copyright (c) 2026 Sherif Ramadan). This is a private release candidate pending final publication checks.

## Performance benchmarking (beta.2)

**Competitive animation timing — measured on an Acer Chromebook Plus 515.** PackAnimator Timeline sustained approximately 60 requestAnimationFrame callbacks per second at 512 animated elements, with zero observed long tasks in all nine full transform trials. All five implementations passed the endpoint checks in all 45 full transform trials.

![Median completion overhead above a 1500 ms transform-and-opacity animation at 512 elements: GSAP 5.4 ms, PackAnimator Timeline 21.0 ms, Anime.js 22.9 ms, Motion 34.9 ms, native WAAPI 57.2 ms. All median callback rates approximately 60 Hz.](docs/benchmarks/timeline-performance.svg)

*Beta.2 candidate; medians of three measured trials per workload. Callback frequency is not displayed FPS. Completion overhead includes setup and scheduling. This matched transform workload compares the Timeline subsystem, not complete pack-opening libraries. Results are device- and workload-specific.*

[Full benchmark results and methodology](BENCHMARKS.md) · [PNG chart](docs/benchmarks/timeline-performance.png) · [Transcribed benchmark data](docs/benchmarks/chromebook-beta2-summary.json)

Run `npm run benchmark -- --quick --output /tmp/pack-smoke.json` for a smoke test, or `npm run benchmark:compare -- --output /tmp/pack-comparison.json` on a network-enabled development machine.

## Beta release hardening

The planned alpha feature set is frozen for beta.1. Heading and callback updates preserve the current pack; replacing its configuration intentionally resets it. Run `npm run build` followed by `npm run test:package` to test a locally installed tarball. Run `npm run test:frameworks` for real React/Vue consumer tests (requires registry access and Python Playwright Chromium). See [release gates](RELEASE-CHECKLIST.md) for remaining work. The package remains private pending explicit publication approval.

## Optional renderer and framework adapters (alpha.6)

Use the [Canvas comparison laboratory](demo/canvas-lab.html) over HTTP and see [adapter integration](ADAPTERS.md) for native, React and Vue examples. SVG remains the default; Canvas supports full-surface freeform with SVG fallback for seam/profile.

## PackAnimator Studio (alpha.5)

Run `npm run build` and open [Studio](studio.html) directly or over HTTP. Configure gestures, materials, finishes, sound, effects, artwork and card layouts, preview one or more packs, and import/export JSON or integration code. See the [Studio guide](STUDIO.md). Specialist labs remain available.

## Surface appearance (alpha.4)

The full-surface SVG renderer now shades cut edges with deterministic curl bands and creases,
adds material-dependent pointer-responsive spectral reflections, and flexes fragments during
reveal. Open the [Freeform and Surface Appearance Laboratory](demo/freeform-lab.html) to compare
materials and tune the visual settings. See [appearance API](APPEARANCE.md). Set
`material: { preset: 'foil', appearance: false }` to retain the alpha.3.1 visual style.

## Freeform tearing

Enable `tearMode: 'freeform'` to draw cuts anywhere on the foil, including vertical, curved and branching paths. Opening requires a meaningful disconnected material region. The original seam mode remains the default; `tearMode: 'profile'` preserves alpha.3's bounded tear mode. See [freeform geometry and migration](FREEFORM.md) and the [freeform laboratory](demo/freeform-lab.html) (HTTP).

## Pluggable foil surface rendering

See [Renderer architecture and API](RENDERERS.md) for the new renderer factory, geometry snapshots and lifecycle. Compare the default and wireframe adapters in [the renderer laboratory](demo/renderer-lab.html) served over HTTP.

## Alpha integration and distribution

Open `index.html` for the offline documentation hub and links to all six standalone demos (including Studio). Read [API reference](api.html) and [architecture notes](ARCHITECTURE.md). For source builds, serve the repository root (e.g. `php -S 0.0.0.0:8000`).

The package root now imports safely in Node without a browser global; browser-specific constructors and scheduling still require suitable browser APIs. This is import safety, not server-side rendering of cards. The package is ESM-only. The root no longer auto-registers `rip-pack` or exports the component class. Choose one browser entry per page:

```js
// Core: safe to import during SSR.
import { Spring, Timeline } from 'packanimator';

// Browser-only: auto-registers the native component.
// Invoke from a client-side mount hook in an SSR application.
await import('packanimator/browser');

// Alternatively, explicit registration in the browser:
const { registerRipPack } = await import('packanimator/component');
registerRipPack();
```

For a page without a bundler, serve `dist/packanimator.browser.js` via HTTP and use `<script type="module" src="./dist/packanimator.browser.js"></script>`. This single-file ESM build includes the MIT notice and registers the component. Do not mix it with the modular browser entry in the same document: they contain separate scheduler and component identities. Standalone HTML demos remain available for direct offline use.

Install locally using the generated tarball (`npm install ./packanimator-0.1.0-beta.2.tgz`). The name has not been checked successfully against the registry and no package has been published. `private: true` intentionally blocks accidental publication; remove only after the release checklist is complete. `npm pack` creates a tarball without publishing it. The package tarball contains the library, declarations, browser bundle and legal documents; the separate source ZIP includes all labs, examples and tests.

### Code quality

`npm install` installs development-only ESLint, Prettier and TypeScript. Run `npm run lint`, `npm run check:types`, `npm run format:check` and `npm run test:unit`. `npm run format` applies the agreed style; do this in a dedicated formatting change, then rebuild and retest. Existing compact source has not yet been reformatted; formatting checks are advisory in CI until the baseline is clean. The registry was unreachable during preparation, so lint and format have not been executed and a lockfile has not been generated. The dependency-free build still works with Node alone.

## Quick start

Open `effects-lab.html` directly for a standalone effect editor, or `rip-atlas.html` for the two-pack demo. The laboratory supports hover, glow, tilt, holographic reflections, orbiting particles, reduced motion, preview enable/disable, live diagnostics and JSON export. Copy may require a secure browser context; use manual selection or Save JSON when clipboard access is denied.

For source development use `php -S 0.0.0.0:8000` and visit `http://localhost:8000/demo/` or `http://localhost:8000/demo/effects-lab.html`. Run `npm run build` (Node 18+, no npm install required) to regenerate all six standalone HTML files. The build also regenerates `src/template.js` from markup and CSS.

## Performance and scheduling (new in 0.0.11)

Open `performance-lab.html` directly, or serve `demo/performance-lab.html`. Choose 1, 4, 8, 16 or 32 independent pack instances and Start / rebuild. Enable particles for more render work. By default effects outside the viewport are paused; disable that option to stress all instances while viewing the dashboard. Scroll down to test suspension and return. Stop & remove destroys the stress packs and stops the sampling loop; the independent gesture probe remains available. Reset measurements clears the rolling history and Export JSON saves a snapshot. Reduced-motion OS preferences remain respected. The lab's own sampling and dashboard updates contribute some overhead.

- `FrameScheduler` multiplexes one-shot requests from the library's effect loops, timelines and foil debris onto one native `requestAnimationFrame` callback per shared module instance. It cancels the native request when no work remains; time spent with `document.hidden` is excluded from its logical clock. CSS transitions, Web Animations and audio use their native clocks, and may finish while hidden. Other applications' animation callbacks and browser painting are outside this scheduler.
- `FrameLoop.pause()` / `resume()` retain active elapsed time and phase; `stop()` followed by `start()` resets statistics. `EffectManager` uses IntersectionObserver when available to suspend non-reduced animated effects that leave the viewport. Off-screen detection is asynchronous and applies to sustained effects, not finite reveal timelines. The Effects Laboratory explicitly opts out so edits render even when its preview is scrolled off-screen. Browsers without IntersectionObserver keep effects active.
- `FrameDiagnostics` collects the most recent 600 positive frame intervals and gesture measurements by default. P50/P95 use nearest rank, FPS is 1000 divided by mean interval, histogram buckets are multiples of a selected refresh interval, and missed refresh slots are estimated using rounded interval/budget minus one. These are callback cadence metrics, not measured display/GPU drops. Choose the target refresh rate manually. The gesture probe records `performance.now() - event.timeStamp` after the synchronous tear handler and samples the next animation callback; it excludes input hardware latency, compositor presentation and audio output. The next-frame statistic uses the first event in a frame. Unsupported or incompatible timestamps are skipped. Heap measurements use nonstandard `performance.memory` if exposed, and are approximate page-wide heap usage, not proof of a leak or per-instance memory. The lab is not a full profiler.

```js
import { FrameLoop, getFrameScheduler, FrameDiagnostics } from './src/index.js';
const loop = new FrameLoop((dt, elapsed) => { /* update */ });
loop.start();
loop.pause();
loop.resume();
loop.stop();
const scheduler = getFrameScheduler();
console.log(scheduler.pending, scheduler.metrics);
const diagnostics = new FrameDiagnostics({refreshHz: 60});
```

`pack.config = {...options, pauseOffscreen: false}` opts out of intersection-based suspension. Material profiles, audio synthesis, body integration, springs, oscillators, and card presentation mathematics are preserved. Tear geometry is no longer rebuilt for pointer updates that do not tear new segments; the material effort and audio updates still run synchronously.

### Browser matrix

`PACK_BROWSER=chromium npm test` (default), `PACK_BROWSER=firefox npm test`, and `PACK_BROWSER=webkit npm test` select the Playwright engine. Install each engine with `python -m playwright install <engine>`; Linux may need `--with-deps`. GitHub Actions has separate jobs for each engine. The CDP touch-swipe test is Chromium-specific and skips on the other engines; a portable touch-button test runs on all three. WebKit automation is not a substitute for Safari on a physical iOS device. Package remains private pending name availability and release verification.

## Materials and acoustics (new in 0.0.10)

Open `material-lab.html` directly, or serve `demo/material-lab.html`. Select foil, paper, plastic or cardboard, adjust deformation and acoustic settings, apply to reset the live pack, then opt into sound and tear. Preset selection and Restore preset also reset the live pack. Audio-test buttons use the current sliders even before applying settings to the pack. The slow, rapid and paused synthetic input patterns exercise the same audio module as actual swipes; their waveform comes from a live Web Audio analyser. Exported JSON is a partial `PackOptions` object, with sound off by default unless explicitly enabled by the host.

```js
import { resolveMaterial, materialPresets, tearSoundParameters } from './src/index.js';
pack.config = {
  ...options,
  material: {
    preset: 'foil',
    resistance: 1,
    flexibility: 1,
    reflectivity: 0.8,
    roughness: 1.1,
    audio: { lowpass: 7000, brightness: 1500 }
  },
  effects: { ...options.effects, sound: true },
  audio: { volume: 0.14, attack: 0.003, hold: 0.045, release: 0.012 }
};
```

`material` may be a preset name or override object. `resolveMaterial()` validates the profile and merges nested audio properties without mutating presets. Resistance 1 preserves immediate tearing. Values above 1 accumulate traversed seam distance per segment, so a resistance of 1.8 requires roughly two complete traversals; no pressure sensing or material fracture simulation is involved. With persistent tearing disabled, both tear state and effort clear on release. Flexibility scales the geometric lift and curl, roughness scales jagged edges, and reflectivity scales the pointer-following wrapper highlight (not the baked artwork). All profiles are artistic approximations and do not change the card physics. Explicit `audio` options override profile audio defaults.

Audio uses one looping filtered noise buffer per initialized engine. Speed response is smoothly compressed with `v/(v+420)` in SVG units/second. The base hold is extended by at most 55 ms according to newly torn fraction and velocity. No new audio triggers on intact-material-free retracing; incomplete gestures release the gain on pointer-up, and completed gestures decay on the audio clock without replay. `tearSoundParameters()` exposes the pure target calculation; `TearAudio.lastParameters` reports accepted modulation targets, not measured output latency. `grains` retains its legacy meaning as the count of accepted updates. The revised response is intended to sound less abrupt during a fast swipe, but perceptual quality has not been evaluated on real hardware. First-touch audio may still depend on browser autoplay/resume policy. Sound remains opt-in. The laboratory is not a recording or spectrogram tool.

## Timeline and presentations (new in 0.0.9)

Open `timeline-lab.html` directly, or serve `demo/timeline-lab.html` with the development server. Compare sequential (2530 ms) and overlapping (1580 ms) choreography, change easing, pause/resume, cancel, replay, or complete instantly in reduced-motion mode.

```js
import { Timeline, Easing } from './src/timeline.js';
const tl = new Timeline({reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches});
tl.add(p => { element.style.opacity = String(p); }, {duration: 600, easing: 'easeOutCubic'});
tl.add(p => { element.style.transform = `translateY(${20*(1-p)}px)`; }, {at: 100, duration: 700});
tl.cue(() => console.log('Reveal complete')); // defaults to the current end (800 ms)
const {status, elapsed} = await tl.play();
```

All time values are milliseconds (unlike the physics module's seconds). `add(update, {at, duration, easing})` registers a render callback receiving eased progress and `{progress,elapsed,duration}`. `at` defaults to the current timeline end, so omitting it creates a sequence; explicit offsets allow overlaps. Zero-duration `cue` callbacks fire once in chronological order (registration order breaks ties). `play()` returns a promise, resolves to `{status:'completed'|'cancelled',elapsed}`, and returns the active promise when called during playback. Callback errors reject the promise. `pause()` freezes the last rendered time; `resume()` continues from it; `cancel()` stops future callbacks but does not roll back already applied visual changes. Replay invokes tracks again from zero; callers should restore initial visuals before replay. Reduced motion samples tracks at their final values in chronological order without requesting frames. External CSS animations, independent effect loops and other asynchronous work are not automatically paused. The pack controller uses the timeline for reveal cues and cancellation on reset/destroy, while keeping the existing CSS and debris choreography; full pack pause and scrub are not yet exposed.

```js
pack.config = { ...options, presentation: 'fan' };
pack.setLayout('stack'); // switch before or after reveal; no reset required
```

`showcase` is the backward-compatible default; `stack`, `fan` and `grid` add an interactive miniature collection underneath the full-size inspection card. Choose any thumbnail to change the current card, or use the existing previous/next controls. All artwork remains predetermined. No thumbnails appear before the reveal; one-card packs omit the selector; packs above seven cards use a grid to prevent excessive overlap. The current release is a selection/layout foundation, not a physical drag-through deck or a full-size simultaneous 3D presentation. The new layout controller and geometry helper are independently importable from `./src/presentation.js`.

## Web Component integration

```html
<script type="module" src="./src/browser.js"></script>
<rip-pack id="pack" heading="Atlas Collection" sound="false"></rip-pack>
<script type="module">
  import { GlowEffect, ParticleEffect } from './src/effects.js';
  const pack = document.querySelector('#pack');
  pack.config = {
    theme: {wrapperImage:'./assets/atlas-wrapper.svg',cardBackImage:'./assets/card-back.svg'},
    effects: {glow:true,debris:true,holographic:true,hover:true,sound:false},
    visualEffects: {hover:{amplitude:4,frequency:.55},glow:{color:'#a78bfa',intensity:.65},particles:false},
    cards: [{id:'AT-001',name:'Phoenix Dragon',image:'./assets/phoenix.svg'}]
  };
  pack.use(new ParticleEffect({count:18,color:'#a78bfa'}));
  pack.addEventListener('reveal', e => console.log(e.detail.cardIds));
</script>
```

`config` may be a JSON attribute; a JS config property takes precedence. `wrapper`, `card-back`, `sound`, `heading` override relevant settings. Configuration changes remount/reset the component; install custom effects after assigning config. Relative assets resolve against the containing document. Events: tearstart, tearprogress, tearend, tearcomplete, reveal, cardchange, reset. Methods: reveal(), reset(), showCard(index), setLayout(layout), use(effect), removeEffect(name). Disconnect cleans up the controller. Legacy `PackAnimator` custom-markup API remains available. The controller supplies artwork and state; plugins start at reveal. Reset stops effects but retains their registration. `effects.glow` remains the tear-guide glow, not card glow. Default hover and holographic behavior preserved; optional card glow and orbit particles off in pack demo unless configured. `effects.hover:false` suppresses default hover and `effects.holographic:false` suppresses default tilt and holographic registration. Explicit plugins may override these defaults. In `visualEffects`, use an options object to configure or `false` to disable. The laboratory exports this schema with explicit false entries.

## Standalone effects

```js
import { EffectManager, HoverEffect, GlowEffect, TiltEffect } from './src/effects.js';
const manager = new EffectManager(document.querySelector('#art'));
manager.use(new HoverEffect({amplitude:6,frequency:.55}))
       .use(new GlowEffect({color:'#e6bf68',intensity:.6}))
       .use(new TiltEffect({stiffness:120,damping:18}));
manager.start();
// manager.remove('glow'); manager.stop(); manager.reset(); manager.destroy();
```

Target should be an ordinary dedicated HTML container, not a void element (`img`); wrap an image in a div. Set `touch-action:none` only on the intended interactive region if necessary. Renderer owns the target's inline transform while active and restores inline styles on stop/destroy; use a wrapper to avoid conflicting stylesheet transforms. Effects render via a decorative, pointer-transparent overlay. `EffectManager` owns one logical FrameLoop per target, multiplexed by the shared scheduler. Off-screen effects suspend by default, with an opt-out for previews. Stop removes visual effects; it does not freeze a timeline. Reset also recenters input and resets stateful effects. Destroy removes event listeners and overlays. In reduced motion, static glow/holography remain, motion/particles are suppressed and the frame loop stops. The foil debris loop also uses the shared scheduler. Custom effects must honor `context.reduced` themselves.

## Custom effect contract

```js
const subtleDrift = {
  name: 'drift',
  update({elapsed,reduced}, frame) {
    if (!reduced) frame.x += 3 * Math.sin(elapsed * 2);
  },
  reset() {}, // optional
  destroy() {} // optional
};
manager.use(subtleDrift);
```

Each effect receives `{dt,elapsed,pointer:{x,y},reduced}` and a new frame with x/y translations (px), rx/ry rotations (degrees), glow/glowColor, shine, hx/hy (%), particles (`{x,y,color,opacity}` percentages). Translation/rotation channels can be additive; glow and holographic channels use last-writer-wins semantics. Names are unique per manager; registering an existing name replaces it. Use fresh instances per manager for stateful effects. `reset` and `destroy` are optional lifecycle hooks. Built-in effect parameters are clamped to reasonable ranges; see `src/index.d.ts` and `src/effects.js`. This is an experimental plugin contract. The separate timeline scheduler can coordinate render callbacks and cues.

## Modules

- `src/scheduler.js`: shared logical clock, frame multiplexing and visibility management.
- `src/diagnostics.js`: bounded timing samples, percentiles and estimated missed refresh slots.
- `demo/performance-lab.js`: stress instances, timing probe, dashboard and export.

- `src/materials.js`: material presets, validation and seam effort accumulation.
- `demo/material-lab.js`: live material editor, synthetic audio experiments and JSON export.
- `src/timeline.js`: timeline, easing and cues.
- `src/presentation.js`: card layout geometry and DOM selection controller.
- `demo/timeline-lab.js`: timeline laboratory and playback controls.
- `src/effects.js`: effect classes, composition, shared loop and DOM renderer.
- `src/physics.js`: unchanged body integrator, spring and oscillator mathematics; updated FrameLoop scheduling.
- `src/tear-audio.js`: continuous gesture-reactive noise with smoothly saturating speed response, material-specific filters and coverage-dependent tail. Opt-in. `grains` is a historical counter name for accepted modulation updates.
- `src/pack-animator.js`: gesture input, tear geometry, reveal lifecycle and effect integration.
- `src/rip-pack.js`: native component, Shadow DOM, event forwarding.
- `src/template.js`: generated; edit markup/CSS instead.
- `demo/lab.js`: live controls and JSON export.
- `src/index.js` / `src/index.d.ts`: SSR-safe core exports and TypeScript declarations. `src/browser.js` registers the Web Component; `src/rip-pack.js` allows explicit registration in a browser.

## Testing

```sh
python3 -m venv .venv
source .venv/bin/activate
pip install -r tests/requirements.txt
python -m playwright install chromium
npm run build
npm test
```

Prior v0.0.11 validation: 25 Node unit tests and 28 Chromium browser tests passed; JavaScript syntax and TypeScript declarations passed. Firefox and WebKit installation attempts failed because browser download hosts could not be resolved; these engines are configured in CI but not verified. Browser tests load standalone HTML in memory and verify ES modules via Blob URLs. They test logic/rendering, not physical touch latency or perceptual audio quality. Actual iOS, Firefox, Chromebook and HTTP deployment testing remain outstanding for this release. `tsc --noEmit --strict --lib es2022,dom src/index.d.ts` checks the declarations. Diagnostics report average FPS and callback duration, not full GPU/rendering cost. GitHub Actions is configured but not run remotely.

A brief headless Chromium stress run with 32 animated packs, 18 decorative particles per pack, off-screen pausing disabled and a 60 Hz target produced 56.9 mean callback FPS and 16.8 ms P95 across 146 sampled intervals (including reveal). Removing the stress packs left zero queued scheduler callbacks. This is an environment-specific smoke test, not a device benchmark or a memory-leak proof.

## Roadmap

- Future acoustic work: compare real wrapper recordings and measure device latency; perceptually calibrate the material presets.
- v0.0.11: shared scheduler, visibility-aware effects, performance lab and configured cross-browser matrix (Firefox/WebKit results pending).
- v0.1.0-alpha.1: MIT governance, package preparation, SSR-safe imports and documentation hub. See RELEASE-CHECKLIST.md for outstanding publication gates.
