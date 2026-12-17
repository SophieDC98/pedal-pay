# Low-poly forest

Status: built. See [Look](../adr/look.md).

## What it does

The CO2 forest on the year overview, as optional low-poly 3D instead of the
flat drawing: red trees, grey boulders and small bushes, pebbles, grass and
flowers, flat-shaded with a light and soft shadows.

## Why it is interesting

It makes the reward of a year's biking feel more alive, in the VIVES colours.

## What it would touch

The year overview only. It rides on top of the flat forest as a progressive
enhancement, so the flat drawing stays as the fallback and the screen-reader
summary.

## Open questions

- Whether the ~600 kB Three.js dependency is worth it for a decorative corner,
  given the app is otherwise dependency-free.
- How WebGL behaves on locked-down work PCs (the fallback covers the misses).
