# Alpha.4 — Material surface appearance

The default SVG renderer adds optically shaded cut edges and spectral reflections in
`tearMode: 'freeform'`. `seam` and `profile` retain their original rendering behavior.
The wireframe renderer remains unshaded. The alpha.3.1 mesh, region separation, cut mask,
and gesture capture are unchanged; visual settings never change connectivity or sound.

```js
const options = {
  tearMode: 'freeform',
  material: {
    preset: 'foil',
    appearance: { curl: 0.85, crease: 0.8, holographic: 0.7 },
  },
};
```

All three optional settings accept a finite number from 0 to 1. `curl` controls the width
of shaded fold bands and the simulated flex of independently animated fragments (scaled by
material flexibility). `crease` controls contrast of the ridges surrounding cuts.
`holographic` controls the strength of a moving spectral gradient, scaled by reflectivity.
Paper and cardboard are matte by default; foil is iridescent; plastic has a subtler sheen.
The optical model is artistic, not calibrated diffraction or physical fracture mechanics.
`appearance: false` restores alpha.3.1 surface rendering, including fragment movement.
Setting all three values to zero removes the new visual effects. The legacy reflection and
tear edge remain visible. This setting is independent of the revealed-card holographic effect.

## Renderer-independent helpers

```js
import { resolveMaterial } from 'packanimator/materials';
import {
  resolveSurfaceAppearance,
  computeSurfaceLighting,
  computeCutDeformation,
} from 'packanimator/appearance';
const finish = resolveSurfaceAppearance(resolveMaterial('foil'));
const lighting = computeSurfaceLighting(snapshot.bounds, finish, pointer);
const deformation = computeCutDeformation(snapshot.edges, finish);
```

`computeCutDeformation` returns independent fold and shadow polygons and crease polylines
along the mesh edges. The input is never mutated. The renderer batches paths into a bounded
number of SVG nodes per piece, and clips them to material and region geometry. The rainbow
band follows the pointer, retains its last direction on release, and returns to the neutral
position on reset. Reduced motion disables fragment animation; static shading remains.
No per-frame autonomous animation or runtime dependencies are added.

The surface laboratory is at `demo/freeform-lab.html` (serve the repository over HTTP).
It exposes presets and appearance sliders, a classic-appearance comparison switch,
and copyable JSON. Applying a setting resets both sample packs. Material resistance still
applies; paper, plastic and cardboard can require additional passes to tear.

## Limitations

The mesh is still discrete. The new fold strips depict a local curl without changing the
cut topology or simulating a deformable 3D sheet. Fragment flex is an affine animation,
not an actual three-dimensional bend. The spectral band is a stylized reflection, not
physical diffraction. Continuous curved boundaries, physically based foil deformation,
and GPU rendering remain future extensions.
