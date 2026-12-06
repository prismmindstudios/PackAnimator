# Full-surface freeform tearing — alpha.3.1

## Enable the interaction

```js
const animator = new PackAnimator(root, {
  tearMode: 'freeform',
  tearSegments: 48,
  persistentTearing: true,
});
```

The same option works in the native component's `config` property and JSON
attribute. Serve the repository root over HTTP (`php -S 0.0.0.0:8000`) and open
`index.html`, then select **Try freeform tearing**, or open
`demo/freeform-lab.html` directly. Compare the SVG and wireframe packs. The
classic standalone demo continues to use the default `seam` mode.

## How to tear

Start anywhere on the wrapper or in the surrounding stage. Drag vertically,
horizontally, diagonally, around a curve, or reverse direction. The full SVG
stage captures the gesture, but only the segment inside the 204 × 290 foil
can cut material or generate new tearing sound. A swipe entirely outside
the foil leaves it sealed. Controls and the surrounding page are not part
of the gesture capture area. Lift the pointer and start
another cut; existing cuts persist until reset by default. Connecting cuts, or
joining opposite boundaries, can detach a region. A closed interior loop can
also detach a region. Small isolated cuts remain visible but do not by
themselves open the pack. The accessible open button always works.

## Topology and completion

The DOM-independent `SurfaceTear` class (root entry or `packanimator/surface`)
represents the material as a rectangular grid. `trace(from, to)` clips a pointer
segment to the full foil, then traverses adjacent grid vertices in both axes.
Cut edges remove adjacency between neighboring cells. A flood fill identifies
connected regions; snapshots include independent cut edges and each region's
nonoverlapping polygon runs and centroid. The default SVG adapter masks narrow
slits through the artwork and clips the actual regions for the removal
animation. Debris originates on sampled cut edges.

Opening occurs when the total area outside the largest connected region reaches
5% of the wrapper (including closed loops or multiple detached regions). The
progress meter is a capped cut-length hint, not a percentage of wrapper area:
without sufficient separation it never reaches 100%, even for long scribbles.
`tearThreshold` and `bidirectionalTearing` continue to apply to `seam` and
`profile`; full-surface mode allows all directions and uses its topology rule.
`persistentTearing: false` clears unfinished cuts and resistance on release.

The simulation uses material resistance as required edge traversals (fractional
values round up to whole passes in this mode). Retracing a severed edge produces
no new tear audio. The default SVG adapter varies slit width with flexibility;
advanced continuous deformation, curling and per-fragment materials are future
work. Mesh resolution uses `tearSegments` (8–200), capped at 96 columns in this
mode to bound cost; rows follow the wrapper aspect ratio. Geometry is quantized
and diagonal cuts have small stair steps. Motion along the exact perimeter
cannot sever an internal adjacency. A long swipe with sparse pointer events is
interpolated between events; it cannot recover unsampled physical motion.

## Migration from alpha.3

- `seam`: unchanged horizontal tear; still the default.
- `profile`: the alpha.3 `freeform` behavior (sampled path in y=140–275).
- `freeform`: full-surface 2D tearing with a topology-based reveal. Custom
  renderers must implement the optional `renderSurface(geometry, opening)`
  capability described in [RENDERERS.md](RENDERERS.md).

`traceFreeformTear`, `resolveFreeformPath`, `freeformTearBounds`, and the optional
`seamPath` input to `computeFoilGeometry` retain their alpha.3 meaning and remain
available through `packanimator/geometry` for the profile mode. No runtime
dependencies have been introduced.

This is a discrete mesh-based approximation, not a continuous fracture solver.
Individual fragments are animated at completion; tiny detached scraps remain
in place until a sufficiently large separation triggers the reveal. Rendering
caps independently animated pieces at 32 by grouping excess tiny regions.
