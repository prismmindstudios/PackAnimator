# Alpha.2 — pluggable foil surface renderers

PackAnimator separates material geometry and particle simulation from the surface
renderer. The default is `SVGFoilRenderer`; existing callers do not need to change.

```js
import { PackAnimator } from 'packanimator';
import { SVGFoilRenderer } from 'packanimator/renderer';

const animator = new PackAnimator(root, {
  renderer: (context) => new SVGFoilRenderer(context),
});
```

A factory is called once per controller and must return a fresh instance. The same
option works through the `rip-pack.config` JavaScript property. Functions cannot be
represented in the JSON `config` attribute. The factory receives `{ root, stage,
svg }`, the existing DOM host elements. Never remove the transparent SVG hit area
or change its coordinate system. Renderers should not add competing gesture handlers.

## Full-surface topology (alpha.3.1)

Custom renderers may additionally implement `renderSurface(geometry, opening)`.
It is required only when `tearMode: 'freeform'` is selected. A renderer lacking
this method is rejected rather than silently drawing the wrong geometry. The
snapshot contains `bounds`, `edges`, `regions` (each with `cells`, `centroid`, and
`polygons`), `detachedFraction`, `separated`, and `progress`. Polygons within a
region form a union of nonoverlapping grid runs. `opening` is true during the
removal/reveal lifecycle, even when the accessible open button was used with no
cuts. `beginReveal` can animate the regions; `setVisible` and `destroy` retain
existing responsibilities. The SVG and reference wireframe adapters support
this mode. The old `render(geometry)` contract is unchanged for `seam` and
`profile`.

## Contract

| Method | Purpose |
|---|---|
| `configure({theme, material})` | Set surface art, color and reflectivity. |
| `render(geometry)` | Draw upper/lower polygons, separate edge polylines and underside polygons. |
| `setPointer({x,y,glow} or null)` | Update pointer light; null hides glow without moving reflection. |
| `beginReveal({duration,reducedMotion})` | Optional hook after tear completion; default SVG uses host CSS. |
| `setVisible(visible)` | Hide the foil at the reveal cue; true restores/cancels any opening animation during reset. |
| `renderParticles(particles, opacity)` | Paint current debris snapshot; empty array clears it. |
| `destroy()` | Release all renderer-owned nodes, timers and other resources. |

All methods are synchronous. The controller owns input, time, progress, material
resistance, card effects, audio, controls and scheduling. Renderer implementations
must not update simulation state or emit controller lifecycle events. Use the
provided coordinate space (380 × 420; fixed straight seam at y=126). Geometry
snapshots contain `progress`, `upper`, `lower`, `edges`, and `folds`. The polygons
are closed by the renderer, not by duplicated closing vertices. Each disconnected
tear has a separate polyline and underside polygon. Treat snapshots as read-only.
The controller creates new snapshots on geometry changes; it does not share its
mutable tear or particle arrays with adapters.

`computeFoilGeometry` is available independently from `packanimator/geometry` and
the root package, with no DOM dependencies. It retains the original lift and curl
formulas. It does not model arbitrary tear paths yet. All subpaths are ESM with
TypeScript declarations.

## Reference adapter

`demo/wireframe-renderer.js` extends the SVG adapter for lighting, debris, and
visibility, but draws the supplied polygons directly rather than using foil art
clipping. It preserves the existing opening CSS and removes its own layers on
cleanup. This is a deliberately simple example, not a production canvas backend.

Run `php -S 0.0.0.0:8000` from the repository root, then visit
`http://localhost:8000/demo/renderer-lab.html` to compare the two surfaces.

## Scope

Alpha.2 introduces the **foil surface** adapter, not a fully DOM-independent
PackAnimator controller. The existing pointer input SVG, card effects, presentation,
accessibility controls and CSS-based reveal remain part of the host. A later
Canvas/WebGL surface can consume the geometry and implement the optional opening
hook without changing the tear mathematics; a full replacement host, freeform
tearing, and GPU adapters remain separate future work. The default adapter keeps
existing `animator.svg`, `animator.$()` and other host diagnostics working.

Custom adapters are trusted application code; errors are not swallowed. A factory
must clean up if it throws while creating an instance. Do not share one renderer
instance across packs. Reset restores foil visibility and clears particle visuals;
destroy is terminal. Switching a renderer requires remounting the pack.

## Optional Canvas renderer (alpha.6)

The explicit `packanimator/canvas` subpath exports `CanvasFoilRenderer`. It consumes the same freeform surface snapshots and uses Canvas 2D for the material, with an SVG gesture/debris host. Seam and profile continue through the SVG renderer. See [ADAPTERS.md](ADAPTERS.md) and the [comparison lab](demo/canvas-lab.html). The default bundle remains unchanged; Canvas is imported separately from the modular package (not combined with the standalone bundle).
