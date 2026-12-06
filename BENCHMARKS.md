# Beta.2 performance and comparison protocol

The purpose is to find engineering bottlenecks, not produce a marketing ranking. PackAnimator is a material-interaction system; a tween engine that moves rectangles does not simulate a tearing wrapper. Treat equivalent transforms, end-to-end reveals, arbitrary tear paths, and feature coverage as separate comparisons. No third-party performance result is assumed from documentation or package size.

## Beta.2 candidate results — Acer Chromebook Plus 515

The following results are transcribed from maintainer-supplied console output for the beta.2 candidate on an Acer Chromebook Plus 515. The full transform workload used 32, 128 and 512 elements with a requested duration of 1,500 ms, three measured trials per case and endpoint verification. The full pack workload used 1, 4 and 8 simultaneous packs, three trials per case and two reveal cycles per trial. Browser/GPU version, exact working-tree commit and raw environment metadata were not present in the pasted logs; retain the original JSON exports before publication. These charts are preliminary, not cross-device performance guarantees.

### Matched animation workload

![Completion overhead at 512 elements, comparing PackAnimator Timeline, GSAP, Anime.js, Motion and native WAAPI.](docs/benchmarks/timeline-performance.svg)

[PNG version](docs/benchmarks/timeline-performance.png)

Median completion wall time (ms):

| Implementation | 32 elements | 128 elements | 512 elements |
|---|---:|---:|---:|
| PackAnimator Timeline | 1518.1 | 1520.2 | 1521.0 |
| Native WAAPI | 1518.1 | 1522.1 | 1557.2 |
| GSAP | 1501.8 | 1503.2 | 1505.4 |
| Anime.js | 1501.1 | 1505.1 | 1522.9 |
| Motion | 1522.6 | 1531.1 | 1534.9 |

All 45 full transform trials passed endpoint verification. PackAnimator recorded no long tasks in its nine full trials; the five engines achieved approximately 60 Hz median callback cadence at each tested load. This is not evidence of universally superior animation performance.

### Internal renderer scaling

![Median trial p95 synchronous cut-update cost for SVG and Canvas at one, four and eight packs.](docs/benchmarks/renderer-cut-performance.svg)

[PNG version](docs/benchmarks/renderer-cut-performance.png)

![Median frame callback cadence for SVG and Canvas at one, four and eight packs.](docs/benchmarks/renderer-frame-cadence.svg)

[PNG version](docs/benchmarks/renderer-frame-cadence.png)

| Packs | SVG median trial p95 (ms) | Canvas median trial p95 (ms) | SVG median callback Hz | Canvas median callback Hz |
|---:|---:|---:|---:|---:|
| 1 | 4.0 | 16.3 | 60.0 | 60.0 |
| 4 | 7.8 | 39.0 | 60.0 | 51.5 |
| 8 | 13.1 | 74.8 | 55.2 | 35.9 |

SVG recorded zero long tasks across its nine full pack trials. Canvas recorded 17 at four packs and 107 at eight packs. All workloads returned DOM-node and scheduler counts to baseline. SVG is the default; Canvas remains an optional backend with a measurable redraw/scaling bottleneck. These figures are the median of trial-level percentiles, not pooled percentiles.

### Lifecycle measurements

![Post-GC retained JavaScript heap relative to warm-up after 100 and 200 cycles per renderer.](docs/benchmarks/lifecycle-memory.svg)

[PNG version](docs/benchmarks/lifecycle-memory.png)

Across 200 measured lifecycle cycles per renderer, DOM node, document, event-listener and pending scheduler counts returned to their respective baselines. Net post-GC JavaScript heap changes were +16,664 bytes (SVG) and +17,888 bytes (Canvas). Embedder heap increased by 40,064 and 34,200 bytes respectively from warm-up through the final batch. This does not establish leak-free behavior or measure GPU memory.

[Download the transcribed summary data](docs/benchmarks/chromebook-beta2-summary.json). It is a secondary record of the supplied console output, not the original benchmark JSON. Direct pack-opening competitor comparisons and other subsystem workloads remain outstanding.

## Reproduce

On a clean checkout, run `npm ci --ignore-scripts`, `npm run build`, activate the Python environment and install `tests/requirements.txt`. Install a Playwright browser if needed (`python -m playwright install chromium`). On Chromebook, `CHROMIUM_PATH` may identify a compatible system Chromium. Close other demanding apps and keep the device powered and cool.

```sh
npm run benchmark -- --quick --output /tmp/pack-smoke.json
npm run benchmark -- --output /tmp/pack-internal.json
npm run benchmark -- --lifecycle --output /tmp/pack-lifecycle.json
npm run benchmark:compare -- --quick --output /tmp/pack-comparison-smoke.json
npm run benchmark:compare -- --output /tmp/pack-comparison.json
```

`--browser firefox` or `--browser webkit` selects a different installed browser. `--headed` measures a visible browser where the environment supports it. Do not compare headed, headless, software-rendered, hardware-accelerated or different-device results as if they were the same configuration. Record the GPU/driver and power mode manually for publication. A smoke run is only a functional check, never a publication-grade result. The full run discards a warmup per case, collects three trials with rotated order, and uses fresh pages. Record the git SHA and clean/dirty working-tree state, browser/version, device/GPU, and dependency tree. Raw JSON includes fixture hash, environment, version, dependency versions and every trial. A failed case produces incomplete results and fails the command; do not interpret partial data as a complete comparison.

Third-party code installs into a disposable directory using exact direct versions (GSAP 3.13.0, Anime.js 4.0.2, Motion 12.23.0, esbuild 0.25.5). The transitive dependency tree is recorded, not lockfile-pinned; save the tree with results. No dependencies are added to the root manifest or distributed runtime. No network access is allowed inside benchmark pages. Each comparator is bundled separately and only its own bundle is loaded for its cases. Per-bundle minified and gzip bytes (including the fixture adapter and bundled dependencies) are recorded; these are not complete product download sizes. No vendor assets are redistributed. The external runner requires registry access; benchmark smoke CI checks functional execution, not a minimum FPS on variable shared runners.

## Executable workloads

| Workload | Implementations | Target counts | Definition |
|---|---|---|---|
| Equivalent DOM transform + opacity | PackAnimator Timeline, native Web Animations API (WAAPI), GSAP, Anime.js, Motion | 32, 128, 512 | Same DOM rectangles, one linear 48 px translation and opacity 1 to 0.4 over 1500 ms; verify every endpoint. Quick mode uses 32/128 and 500 ms. |
| Internal freeform cut + reveal | PackAnimator SVG, PackAnimator Canvas 2D (pixelRatio 2) | 1, 4, 8 | Same mesh resolution 48, same cut path, same foil preset, no external artwork, audio/hover/debris disabled, 20 synchronous updates paced by rAF then a separating cut and simultaneous reveal/reset. Full run uses 2 cycles per trial; quick uses 1. |

The pack workload calls the geometry and rendering pipeline directly (white-box fixture), not real pointer events. It does not measure input-to-photon latency. Canvas and SVG have different optical implementations; do not claim pixel identity. Transform tests compare the same end state and duration, not identical internals. A browser's native compositor path is a legitimate optimization. The core standalone bundle is loaded in all cases; optional Canvas is linked from the same checkout, and third-party code is loaded only in third-party cases. Separate startup/bundle-size tests are required to compare import costs.

## Measurements and interpretation

- rAF callback cadence: mean, p50/p95/max frame interval and estimated callback FPS. Not displayed/compositor FPS; a compositor animation can keep running when JS stalls.
- Synchronous cut update: p50/p95/max CPU-side elapsed milliseconds across all packs in one update, including mesh trace, pointer lighting and render. It excludes deferred paint and GPU work.
- Reveal wall time includes the intentionally programmed 1480 ms reveal. Report duration, do not treat shorter animation as intrinsically better.
- Long tasks (50 ms threshold) when supported; unavailable is null, not zero.
- DOM node count including open shadow roots, before/active/after; scheduler pending callbacks and destroyed controller state after teardown. These are leak indicators, not heap or GPU-memory measurements.
- The `--lifecycle` scenario warms up 10 cycles, then runs two 100-cycle mount/reveal/reset/unmount batches with reduced motion. Chromium uses CDP to collect garbage and sample JS heap and DOM counters before and after each batch; non-Chromium browsers record the cleanup invariants without CDP counters. To complete beta.2, inspect retained objects with DevTools heap snapshots if growth persists and record after idle. Compare retained objects, JS heap, DOM nodes, detached trees and GPU/canvas allocation where available. Do not force GC during timing trials.

## Direct pack-opening comparison gate

Recover the original shortlist and verify the precise release/commit, license, supported gesture API and comparable workload before running. These fixtures are **not implemented in this patch**. Direct competitors are not interchangeable with the transform engines above. Freeze the source versions and dependencies before measuring. Use same artwork dimensions, visible card count, viewport, renderer quality, reduced-motion and audio settings wherever supported. Run native gesture input (outside-in, pause/retrace, arbitrary curve if supported), button-triggered one-card reveal, 1/4/8 simultaneous packs, repeated reset and teardown. Record setup and reveal timing separately, same rAF/long-task statistics, and package bytes (minified and gzip, separately including peer dependencies and assets). Keep different feature/effect sets in separate columns. If an equivalent path is unavailable or project cannot be installed, mark N/A with reason, never assign zero FPS.

| Earlier shortlist | Initial verified context / next action |
|---|---|
| `pack-opener-js` | PixiJS-based interactive web/React Native package; candidate 0.6.2, verify documented lifecycle and assets. https://www.jsdelivr.com/package/npm/pack-opener-js |
| OpenPack | Locate exact project and pin revision; earlier shortlist name is ambiguous. Candidate https://github.com/Luango/openpack (application, not necessarily a standalone library). |
| `card-pack-animations` | Vanilla `createRipTimeline` and React `PackRip`; match trigger-to-reveal and cleanup rather than claiming equivalent arbitrary geometry. https://github.com/briamkin/card-pack-animations |
| `react-cards-opening` | React card opening/reveal components; match reveal and teardown on same React version. https://github.com/BetterTyped/react-cards-opening |
| Pack Cards | Candidate `luapip/pack-cards`; verify source, version, asset requirements and gesture controls. |
| `cardpack-webgl` | Candidate `2manslkh/cardpack-webgl`; verify source and GPU setup. Do not infer performance from renderer type. |

Subsystem shortlist: GSAP, Anime.js, Motion One (modern Motion), React Spring, Three.js, PixiJS, Matter.js, Tone.js, XState and Theatre.js. The first three have executable transform adapters. React Spring requires a matched spring/React host workload; Three.js and PixiJS matched render workloads; Matter.js matched physics bodies; Tone.js matched procedural audio; XState matched state transitions; Theatre.js matched timeline/keyframes. These are additional planned comparisons, not measured results. Select only relevant equivalent scenarios and document any unsupported feature. References: https://gsap.com/docs/v3/GSAP/gsap.to()/ ; https://animejs.com/documentation/ ; https://motion.dev/docs/animate .

## Acceptance and reporting

Before accepting beta.2, run the full internal and external comparison on the maintainer's Chromebook and review all trials. Aim for p95 single-pack synchronous update below 16.7 ms at 60 Hz and stable cleanup; this is an initial target, not an asserted result. Multi-pack budgets and relative regression thresholds should be established from repeatable beta.1/beta.2 results on the same device. Retain raw data and clearly distinguish headless CI smoke, real-device performance and capability comparisons. Complete direct comparator fixtures/results or explicitly defer each with a reason and maintainer approval. Do not claim superiority from any single metric. No npm publication during beta.
