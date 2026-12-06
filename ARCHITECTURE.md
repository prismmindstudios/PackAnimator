# PackAnimator architecture — beta.1

## Beta verification boundary

The runtime API is feature-frozen for beta.1. `scripts/check-package.js` verifies the installed tarball rather than relying on self-reference imports. `scripts/check-frameworks.js` builds real consumer fixtures in a disposable directory; framework runtimes remain outside the package. Heading changes are presentational and do not recreate the controller. Configuration identity changes remain an explicit reset boundary.

## Optional adapters

`src/canvas-renderer.js` implements the existing renderer contract, draws full-surface foil on Canvas 2D, and delegates legacy seam/profile and host behavior to SVG. `src/adapters.js` owns custom-element mounting and teardown and accepts framework APIs by injection. Both are explicit package subpaths, import-safe without DOM globals, and excluded from the default browser bundle.

## Studio

`demo/studio-model.js` is a pure allowlisted configuration model. `demo/studio.js` owns UI state, preview remounts and optional diagnostics; it uses existing public library APIs. `scripts/build.js` embeds both with the browser bundle and sample artwork in `studio.html`. No Studio code enters the distributed runtime. See [STUDIO.md](STUDIO.md).

## Boundaries

- Core entry (`src/index.js`): import-safe in Node and browsers; no registration side effect. DOM-dependent operations still need a browser.
- Browser entry (`src/browser.js`): registers the native `rip-pack` element. `src/rip-pack.js` is browser-only but does not register until asked.
- Controller (`pack-animator.js`): gesture state, reveal orchestration and DOM host. Foil surface geometry and drawing are separated into `foil-geometry.js` and `foil-renderer.js`.
- Physics, timeline, scheduler, materials and acoustic parameter mapping: reusable numeric and scheduling primitives. A custom clock enables deterministic timeline/scheduler tests. Browser Web Audio is required for audio playback.
- Effects and presentation: composable effects share a frame loop, but EffectManager and CardPresentation require DOM containers. Core default renderer is SVG/CSS; no WebGL requirement.
- Host: provides predetermined card records and controls application state. No selection, payment or valuation functionality is included.

Freeform mode uses a 2D cell adjacency graph (`surface-tear.js`). Cut edges remove graph adjacency; connected regions are flood-filled and represented as polygons. `surface-renderer.js` draws masked cuts and animates clipped regions. The optional `renderSurface` contract carries topology independently of the DOM. `profile` retains alpha.3 bounded geometry. The controller still owns input, audio and reveal. See [FREEFORM.md](FREEFORM.md) for scope and limitations.

The alpha.4 appearance module computes deterministic optical and cut-edge geometry separately
from the tear graph. SVG appearance is clipped by the original cut mask and region clips;
no rendering option changes connectivity, tear resistance, or the opening threshold.
See [APPEARANCE.md](APPEARANCE.md).

## Lifecycle and compatibility

Mount the component, assign configuration, register custom effects, then listen to the event lifecycle. Reconfiguration remounts the controller, so custom effects need to be added again. Reset cancels the reveal timeline and clears particles and tear progress. Disconnect destroys the controller. The shared scheduler pauses on hidden documents and uses logical time; native audio and CSS clocks are separate. Off-screen suspension affects sustained effects, not finite reveals. Consumers should call destroy on standalone controllers and managers.

The component uses static internal HTML and CSS and puts card names into textContent. Host-supplied artwork URLs may cause network requests; only use trusted URLs or validate against application policy. Inline style and script usage may need CSP adaptation. The library does not provide telemetry or choose collectible outcomes.

## Review findings and follow-up

- Fixed import-time use of HTMLElement/customElements on the root entry. Component-only imports still require the browser; SSR hosts must load them on the client.
- Preserve the existing algorithms rather than mixing this package change with a physics refactor. Verify byte identity against 0.0.11 for physics, audio, effects, timeline, material, presentation, scheduler and diagnostics modules.
- Current seam is horizontal. Geometry and foil surface rendering are separated; freeform tearing and a fully replaceable host remain future reviewed releases.
- Shared scheduler remains a module-instance singleton. Do not mix the standalone browser bundle and modular build on the same page.
- Existing controller constructors assume valid markup and some invalid options can fail during mounting. A comprehensive malformed-input, lifecycle and accessibility audit remains needed.
- Existing compact source is formatting debt. Run the formatter in an isolated change; rebuild all distributions and rerun tests before merging.
- No claim of full security, WCAG compliance or production readiness is made. Cross-browser and real-device checks remain release gates.

## Alpha.2 renderer boundary

The controller retains the DOM host, pointer capture, accessibility, audio, effects and timeline. The surface geometry module produces independent polygon and polyline snapshots; the configured foil renderer consumes them and owns the surface visuals, lighting and debris nodes. See [RENDERERS.md](RENDERERS.md) for the contract and migration scope.
