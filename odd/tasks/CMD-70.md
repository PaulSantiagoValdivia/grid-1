# CMD-70: the DXF in the plan's own units

## Outcome

A DXF is written in the units the plan is shown in, so a CAD program opens it at the right size
with nothing to scale:

- A plan shown in millimetres, centimetres or metres is written in those: a 12 m wall is 12000
  units in a millimetre plan, 1200 in a centimetre plan and 12 in a metre plan. A plan shown in
  inches or in feet and inches is written in inches (`$INSUNITS` 1).
- The header records the unit (`$INSUNITS`, `$MEASUREMENT`, `$LUNITS`, `$LUPREC`), and the `GRID`
  dimension style reads and prints in it: `12000` on a millimetre plan, `12'-6"` on a feet and
  inches plan. A dimension's text in the drawing says the same.
- `dxf-layers.json` takes `"units"`: `mm`, `cm`, `m`, `in` or `ft-in`. It wins over the plan's
  display. With neither, the file stays in metres as before.
- Text and dimension sizes, dash lengths, the view and the layouts are rescaled with the drawing,
  so the sheet still prints at the same sizes and scale. Grid ids and the handles of the parts
  are unchanged (they never depended on the unit).

## Design

- `geometry/export/dxfProfile.ts`: `DXF_UNITS`, the optional `units` of a profile, read by
  `readDxfProfile` (every wrong value named, never repeated).
- `geometry/export/dxf.ts`: the drawing is worked out in metres as before; the unit is applied
  where a number is written. `Out` carries a factor (`k`, units per metre): `point` and a new
  `len` multiply by it. Model space and its blocks are written with the factor, paper space
  (millimetres on the sheet) with 1. The line types, text style, dimension style, the model
  extents and the viewport's model height are scaled where they are written. The measured text
  of an opening's attributes and of a dimension is worked out by `showLength` in the unit.
  `DxfOptions.units` and `toDxfFloors`' `units` carry the plan's display; the profile's wins.
- `export/planExport.ts`: passes the plan's `display.length` as the unit.
- Decision: the sheet (paper space) stays in millimetres numbers for every unit; the viewport's
  model height carries the unit, so the scale printed is right. Keys of handles and block names
  are worked out from metres, so no handle moves.
- Docs: `docs/commands.md` describes the unit and the key.

## Done

- A test per unit: the coordinates of a known wall, `$INSUNITS`, the dimension style's units
  and a dimension's text; the profile key read and refused; metres output byte-identical.
- ownWords, tolerances and contract tests; typecheck, lint, build, scoreboard.
