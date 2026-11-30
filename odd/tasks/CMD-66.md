# CMD-66: say in every verdict when the outside outline moved

## Outcome

When a write or an edit changes the outside outline of the building or its overall size, the
answer says so in its verdict: which sides went out or in and by how much, and the overall size
before and after, to the outside faces of the walls. It says so with or without a brief beside the
plan. A change that leaves the outside as it was adds nothing.

## Design

- Core: `packages/floorplan/src/geometry/outsideChange.ts`. `outsideChange(before, after, options)`
  returns sentences (`Said`, worded in `messages/en.ts` and `es.ts`). Pure: it changes neither plan.
- The outline is the one slabs and roofs use (`slabOutline`) of the building alone
  (`buildingPlan`, so a walled balcony or garden is no growth), after the work in a plan with phases.
- Floors are paired by id, then by level. For each, the box round the outline gives the sides that
  moved (`diffMovement`) and the overall size, east to west by north to south. A box that stayed
  with floor added or taken away (`areaReported`) is said as a change within the same size. Floors
  with the same sentence share it. An outline Grid can work out on one side only is said as not told.
- Floors added or removed that change the size round all floors are said once.
- A mirror or a turn of the whole plan says only a change of overall size.
- Rooms text and a scan written again may draw from another origin: the earlier plan is first laid
  on the later one by the offset most rooms of the same id and size moved by; no offset on a tie,
  or when any such room stayed where it was.
- Callers: every change through `writeChange` (the edit tools and `grid edit`), `grid write` and
  `grid_write_rooms` with their dry run, a scan written again, `grid tidy` and `grid_tidy`, and the
  change log's verdict, which `grid_undo` and `grid_restore` answer with. The sentence is added at
  the end of the verdict, so no field and no message code is new.
- Not changed: `grid_compare` and `grid_diff`, which answer no write; rooms text (`rooms/`).

## Done

- Core tests: grown to a side, pulled in, a notch within the same size, nothing said for inner
  changes, a walled balcony, a turn, a shifted origin, floors, plans left unchanged.
- Command tests: an edit, a rooms write and its dry run, tidy and undo say it, with no brief.
- Type check, lint, build, the covering test folders, `ownWords`, `tolerances`, the scoreboard.
