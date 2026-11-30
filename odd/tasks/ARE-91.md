# ARE-91: named site datums, and floors set against the person's flood level

## Outcome

A plan can name the levels a site is designed against: the street's crown, the design flood
level, the finished grade, or any other level the person works to, each with its own name ("Base
flood elevation", "Crown of Collins Ave"). The person's figures are kept as they gave them: Grid
never supplies a flood level or any other figure for a datum, and checks nothing against a code.

- An agent writes them in one call, `grid_set_datums`: each datum's kind, level and name, the
  levels either from the ground floor's finished floor (the plan's 0) or in the person's own
  survey reference ("NAVD88") with the ground floor's level in it. The same call sets a floor's
  finished floor or a building's pad against a datum ("the ground floor 1 ft above the flood
  level", "tower A's pad 0.3 m above the crown") instead of the agent working it out by hand or
  writing it into a floor's or a room's name.
- Every floor's finished floor is said against every datum (above or below it, by how much),
  in the plan's own units, in the tool's answer and in `grid_measure what=site`.
- `grid_check` notes a floor whose finished floor is below the person's own flood level
  (`floor/below-flood-level`), with by how much: worth a look, never a finding against a rule.
- The elevations draw each named datum as a dashed line across the facade, marked at its level
  with its name, in the plan's units, beside the floor marks.

A plan that names no datum reads, measures, checks and draws exactly as before.

## Design

- `packages/floorplan/src/types/floorplan.ts` (C7 widened, as CNT-49, VEW-86 and LVL-30 widened
  it; no new convention number): `site.datums`, each `{ id, kind, level, name? }` with `kind` one
  of `street-crown`, `flood`, `grade`, `other` and `level` in metres from the ground floor's
  finished floor, the datum every other site level uses; and `site.datumReference`, `{ name,
  zero }`, the person's own reference and the ground floor's finished floor in it, used only to
  say levels in it. Both optional and never defaulted. Ids are one set; a second id is refused.
- `packages/floorplan/src/geometry/datums.ts` (new, its own module so the ground's own levels
  stay apart): `planDatums` reads the datums with their names and their level in the reference;
  `floorsAgainstDatums` gives each floor's finished floor (from `floorElevations`, so a building's
  pad counts) against each datum; `belowFlood` the floors under the highest flood datum by more
  than the new tolerance `datumLevel` (0.005 m), with the datum and the depth.
- `packages/cli/src/edit/datums.ts` (new): the change. Datums replace the list; a reference and
  its zero are set (a new zero keeps the datums where they are in the reference); a floor against
  a datum sets its `elevation`, except the floor at the plan's 0, which stays the plan's 0: the
  datums and the reference's zero move under it instead, and the answer says the site's other
  levels are still measured from that floor; a pad against a datum sets the building's `pad`.
- `packages/cli/src/quantities/datums.ts` (new): the datums and every floor against them in
  words (through the message files) and as data, in the plan's units (`levelText`). Its lines
  are added to `siteAnswer`.
- `packages/cli/src/mcp/datumsTool.ts` (new): `grid_set_datums`, registered in `serveTools.ts`
  after the site's tools (registration only), listed with the write tools.
- `packages/rules/src/result/inspect.ts`: a `datums` stage giving `floor/below-flood-level` per
  floor; its catalogue entry and its words in `en.ts` and `es.ts`.
- `packages/viewer/src/picture/datumLines.ts` (new): a datum's dashed line and its level mark;
  `planFacade` carries the plan's datums, and the facade picture adds their marks on the left
  and frames them.
- Decisions taken: the comparison is with the highest flood datum when several are named (the
  strictest the person gave); a floor at the plan's 0 is never given an elevation of its own
  (C5 measures every elevation from it); the reference only changes what is said, never a stored
  level; rooms text has no datum line yet (its compiler is another change's).

## Done

- `packages/floorplan/src/geometry/__tests__/datums.test.ts`: datums read, floors against them
  with a pad, the highest flood datum, the tolerance; schema refusals.
- `packages/cli/src/edit/__tests__/datums.test.ts` and `packages/cli/src/mcp/__tests__/datumsTool.test.ts`:
  set by reference, a floor and a pad against a datum, the ground floor moving the datums, refusals
  (an unknown datum, a reference with no zero), the answer in feet on a plan shown in feet.
- `packages/rules/src/result/__tests__/`: the note for a floor below the flood level, none above it.
- `packages/viewer/src/picture/__tests__/datumLines.test.ts`: an elevation draws each datum's line
  and mark in the plan's units; a plan with no datum draws as before.
- ownWords, tolerances and contract tests; typecheck, lint, build, scoreboard.
