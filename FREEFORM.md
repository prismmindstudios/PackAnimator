# Freeform tearing — alpha.3

The default `tearMode: 'seam'` preserves the alpha.2 interaction. Enable the new mode explicitly:

```js
const animator = new PackAnimator(root, {
  tearMode: 'freeform',
  tearSegments: 64,
  persistentTearing: true,
  bidirectionalTearing: true,
});
```

The same option works in the `rip-pack.config` property and JSON config attribute.
Serve the repository root over HTTP and open `demo/freeform-lab.html` for a comparison of the standard and wireframe adapters.

## Geometry and semantics

The material's existing horizontal extent is divided into fixed-width cells. A pointer segment is clipped to that extent and to a vertical strip (material y = 140–275). As the gesture tears cells, each cell's two seam vertices receive sampled vertical coordinates. Already recorded vertices never move as a result of retracing. Unrecorded vertices interpolate between recorded neighbors or extend the nearest sample. Rendering still uses the existing polygon and polyline contract, including disconnected tear edges and underside folds. No runtime dependencies are added.

The geometry subpath exposes `traceFreeformTear`, `resolveFreeformPath`, `freeformTearBounds` and `computeFoilGeometry`. The trace function updates caller-owned torn, effort and path arrays; the geometry and interpolation functions produce new snapshots. `seamPath` is optional, with one finite coordinate or null per vertex. The original geometry input is unchanged when it is omitted.

Progress and material resistance use horizontal cell coverage, not total drawn arc length. Vertical-only gestures are ignored. A resistant material can accumulate effort at different heights within the same cell; the crossing that completes that cell fixes its path. The existing audio update receives only newly torn cells, with the speed of the clipped pointer motion. Retracing does not replay tearing sound. Reset, nonpersistent tearing, accessible opening and reveal continue to follow the controller lifecycle. Existing debris originates at the original seam height in this initial implementation.

## Scope

This is a single-valued, sampled path across the material, not arbitrary polygon cutting. It supports curves, diagonals, either travel direction, and disconnected partial cuts. It does not implement loops, holes, branching cuts, multiple independent tears at the same x coordinate, or a physical fracture simulation. Quantization can extend a cut to a cell boundary; resolution is controlled by `tearSegments` (8–200). Very steep movements are represented approximately. A later geometry milestone can extend the renderer contract for general topology if needed.
