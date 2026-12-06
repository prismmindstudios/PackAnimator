# Changelog

## 0.1.0-beta.2 (benchmark and audit candidate)

- Add controlled SVG/Canvas and equivalent DOM animation benchmark workloads.
- Add optional isolated GSAP, Anime.js and Motion comparison runner.
- Record per-trial frame cadence, wall time, long tasks and resource cleanup checks.
- Define direct pack-library comparison, accessibility and security release gates.
- Preserve the alpha feature freeze and private package guard.

## 0.1.0-beta.1 (release candidate)
- Freeze the alpha feature set and retain the existing public entry points and default SVG backend.
- Preserve controller state when a heading or callback changes; normalize optional adapter values.
- Validate the installed npm tarball, public ESM imports and consumer TypeScript declarations.
- Add real React 18/19 and Vue 3 lifecycle and SSR integration gates using isolated consumer projects.
- Update release criteria and documentation; keep publication disabled pending approval.

## 0.1.0-alpha.6 (release candidate)
- Add optional Canvas 2D freeform renderer with existing geometry, lighting and fragment animation.
- Add native mount lifecycle and injected React/Vue adapter factories.
- Keep default SVG rendering, core exports and standalone browser bundle unchanged.
- Add renderer comparison and integration documentation.

## 0.1.0-alpha.5 (release candidate)
- Add standalone PackAnimator Studio with live material, gesture, effect, audio and artwork configuration.
- Add editable card collections, multiple preview instances, opt-in diagnostics and independent timeline experimentation.
- Validate Studio-compatible JSON imports and export portable configuration and integration code.
- Preserve the core runtime, specialist laboratories and zero runtime dependencies.

## 0.1.0-alpha.4 (release candidate)
- Add deterministic two-sided cut-edge fold bands, shadows and crease highlights to the full-surface SVG renderer.
- Add material-specific spectral lighting, pointer response, and flexible fragment reveal animation.
- Add typed appearance controls and a renderer-independent appearance module.
- Expand the Freeform Laboratory with material and appearance settings and JSON configuration.
- Preserve the existing mesh topology, opening condition, gesture capture, audio and wireframe reference.

## 0.1.0-alpha.3.1 (release candidate)
- Capture full-surface gestures from the surrounding stage, while clipping cuts and lighting to the foil; test outside-in mouse and touch gestures.
- Replace bounded freeform interaction with full-surface, bidirectional 2D mesh cuts, disconnected region detection and independent SVG piece removal.
- Preserve alpha.3 bounded behavior as `tearMode: 'profile'`; classic `seam` remains the default.
- Expose typed surface snapshots and optional `renderSurface()` renderer capability, with default and wireframe support.
- Add navigation and updated laboratory instructions, location-aware debris, and regression coverage. No new runtime dependencies.

## 0.1.0-alpha.3 (release candidate)
- Add opt-in freeform tear paths with bounded horizontal coverage, vertical variation, persistent cuts and renderer-independent geometry.
- Preserve the default horizontal seam and existing renderer contract.
- Add a freeform laboratory, geometry and browser regression tests; update CI action runtimes.

## 0.1.0-alpha.2 (release candidate)
- Extract deterministic foil geometry into a DOM-independent module.
- Add per-instance renderer factories, SVG default adapter, typed renderer and geometry subpaths, and a wireframe reference adapter and laboratory.
- Preserve the DOM host, accessible controls, gesture and material behavior, procedural audio and timeline.
- Separate particle simulation from visual nodes and restore build regression tests.
- No new runtime dependencies; cross-browser verification required before merge.

## Unreleased — alpha.1 compatibility maintenance
- Provision a virtual PulseAudio output for headless Firefox CI; preserve real-time audio assertions and production autoplay protections.
- Expose `TearAudio.status` and `lastError`; `unlock()` returns a non-rejecting readiness promise, with graph cleanup on initialization failure. Bound the Material Laboratory startup wait and report errors.
- Replace fixed visibility-transition waits with condition-based browser assertions and improve diagnostic messages. Browser-matrix confirmation remains required.

## 0.1.0-alpha.1 (release candidate)
- Adopt MIT licensing with copyright notice for Sherif Ramadan; add inclusive governance and security documents.
- Split SSR-safe root, explicit browser component and auto-registering browser entry. Direct imports of `src/rip-pack.js` now require explicit registration.
- Add typed package subpaths, a self-contained ESM browser bundle and npm package allowlist. Keep private until release gates are met.
- Add ESLint, Prettier, EditorConfig and quality CI configuration; full formatting baseline and registry validation pending.
- Add documentation hub, API reference, architecture notes, provenance review and release checklist.
- Add packaging and registration regression tests. No changes to the physics, effects, materials, audio, timeline or scheduler algorithms.

## 0.0.11
- Add shared FrameScheduler for effects, reveal timelines and foil debris, with document visibility suspension and idle cleanup.
- Add off-screen effect suspension using IntersectionObserver, with phase-preserving pause/resume and opt-out.
- Avoid rebuilding tear geometry when no new segments tear; retain synchronous audio and gesture logic.
- Add bounded frame diagnostics and standalone Performance Laboratory with stress tests, histogram, gesture timing, optional heap estimates and JSON export.
- Add a Chromium/Firefox/WebKit CI matrix and scheduler, visibility, cleanup and portable touch tests.
- Preserve the material profiles, audio synthesis, spring and body mathematics, and presentation strategies.

## 0.0.10
- Add material presets and validated overrides for foil, paper, plastic and cardboard.
- Add traversal-based tear effort, configurable curl, roughness and reflection. Preserve default foil gestures.
- Refine continuous noise with smoothly compressed velocity, adjustable filters and a bounded coverage-dependent hold.
- Add standalone Material & Acoustics Laboratory with live preview, waveform, synthetic gesture tests and JSON export.
- Add five Node unit tests and three Chromium browser tests. Preserve physics, effects, timeline and presentation modules unchanged.
- Extend public exports and TypeScript declarations.

## 0.0.9
- Add renderer-independent Timeline with millisecond tracks, cues, five easing functions, overlap, pause/resume, cancellation and replay.
- Replace reveal timers with timeline cues; cancel on reset/destroy.
- Add CardPresentation with showcase, stack, fan and grid selectors and a setLayout API.
- Add standalone timeline laboratory with playback controls, easing and reduced motion.
- Preserve physics, effects and audio modules byte-for-byte; add 7 unit and 3 browser tests.
- Add exports and TypeScript declarations for timeline and presentation APIs.

## 0.0.8
- Add EffectManager with named plugins and shared frame loop per target.
- Add hover, glow, tilt, holographic and orbiting particle effects.
- Integrate effects into PackAnimator and rip-pack, with JSON visualEffects settings and plugin lifecycle methods.
- Add standalone developer laboratory with live editing and configuration export.
- Preserve v0.0.7 tearing audio and physics primitives unchanged; preserve default hover parameters.
- Add effect unit tests, plugin and laboratory browser tests, and public TypeScript declarations.

## 0.0.7
- Continuous gesture-reactive audio in place of noise grains.

## 0.0.6
- Web Component, reusable physics and gesture-reactive granular audio.
