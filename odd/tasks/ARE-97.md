# ARE-97: the headroom bands of an area answer can be set per call, and the answer names them

## Outcome

- `grid_areas` takes `headroom`: the heights, in metres, of the bands under a sloped ceiling a
  person wants, such as `[1.8]` for an area that leaves out floor under 1.80 m. Left out, the
  bands are Grid's own two, `headroomLow` and `headroomFull`, as before.
- Every area answer that gives floor by headroom says which heights it used, in its text and in
  its data (`headroomHeights`), and its rule sentence names those heights, not Grid's two.
- Each room's, floor's and the whole plan's `headroom` list has one entry per height asked for,
  lowest first.
- The useful area of a plan built in Spain keeps reading Grid's own `headroomLow`, whatever
  bands a call asks for.
- The plan's place does not set the bands: Grid has no figure for a place, and the plan file
  has no field for one, so a person gives the height in the call. (Left for a person: a plan
  field would be a new convention in the plan's schema.)

## Design

- `geometry/roofs.ts`: `headroomBands(heights?)` returns the heights given, sorted and without
  repeats, else Grid's two; `roomHeadroom` takes the same optional `heights` as its last
  argument. Section drawing and the work measures call both as before.
- `quantities/areas.ts`: `AreasRequest.headroom`, passed to `roomHeadroom` and to `addBands`;
  `PlanAreas.headroomHeights` names what was used. A room's headroom also carries `low`, the
  floor with at least `headroomLow` over it, only when the call's heights leave that band out,
  so the Spanish useful area (`localAreas.ts`) does not move. The measure's rule is said from
  the messages with the heights used.
- `mcp/readTools.ts`: the `headroom` argument (1 to 4 heights, 0.5 to 6 m), the answer's line
  and rule. New words in `en.ts` and `es.ts`; no tolerance literal.
- Kept apart from how an outdoor share counts toward gross area (another change).

## Done

- A test that fails before: a roof room asked with `[1.8]` gives one band at 1.80 m, its area
  matches a hand figure, the text and data name 1.8 m, and the default call is unchanged.
- Refusals: a non-ascending-free list is sorted; a height out of range is refused by name.
- Checks: typecheck, lint, build, the changed folders' tests, ownWords, tolerances and contract
  tests, scoreboard (no figure moves).
