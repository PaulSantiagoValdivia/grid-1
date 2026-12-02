# VEW-97: set the 3D export's origin and scale

## Outcome

An agent exporting a GLB says where the model's zero is and how big it is, and the file says so.

- `origin` is one of `plan` (the plan's own (0, 0), as before), `centre` or `corner` (the middle,
  or the lowest x and y, of the ground floor's footprint), `door` (the middle of the front door:
  the widest door in an outside wall of the ground floor, the lowest id among equals) or a point
  `x,y` in plan metres. Up is always the ground floor's level: that level is height 0.
- `scale` is `1:50` (a model at one fiftieth) or a factor (`0.02`, `2`). One node, the model's
  root, carries it as its scale, so a table-top model at 1:50 is one option and the parts keep
  their true sizes in their meshes.
- The root node and the asset's extras carry `gridExport`: the origin as asked and as worked out,
  the ground level and the scale, so a reader can undo both.
- Left out, both do nothing and the file is the same bytes as before.
- OBJ, DXF and IFC refuse both by name: they hold no root node to carry them.

## Design

- `packages/floorplan/src/geometry/export/placement.ts`: `readModelScale`, `resolvePlacement`
  (the ask read against the plan, `PlacementRefused` with the way to fix it) and the types.
  Pure; the origin and offset work stays in `origin.ts`, which is not touched.
- `gltf.ts`: `BuildingGlbOptions.placement`; the root (or, for one floor alone, the floor node)
  takes translation `(at - point) * scale` and scale `scale`, the saved-view cameras move with it,
  and `gridExport` goes into the asset and root extras. No placement, no change.
- `planExport.ts`: `PlanExportOptions.placement` passed on for GLB.
- CLI: `--origin` and `--model-scale` (the DXF's `--scale` keeps its meaning), `grid_export`
  `origin` and `modelScale`. The ask is read and resolved before anything is written.
- The limits of a scale are a range constant beside the DXF's.

## Done

- `geometry/__tests__/placement.test.ts`: scale words, each origin, refusals, the node's
  translation, scale and extras, cameras, one floor alone, a far plan, no ask = same bytes.
- CLI tests: option parsing and refusals for other formats; the tool takes the arguments.
- typecheck, lint, build, the tolerance, own-words and contract tests.
