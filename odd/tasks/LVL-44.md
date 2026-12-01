# LVL-44: each flight of a stair in its own flat or in the common parts

## Outcome

A house split into a ground-floor flat and a duplex above it is measured as it is lived in. The
stair room on the ground floor is in the common parts (it is in no flat), and the stair rooms of
the first and second floors are listed in the duplex: the private flight from the first floor up
is the duplex's. Today the three stair rooms read as one stair, counted once on the ground floor,
so the duplex's flight sits in the common parts' figure and in no flat's.

When this is done:

- A stair or lift room over one below is counted with it only when both are in the same flat, or
  both are in the common parts. A stair room in another flat than the room below it, or in the
  common parts over a flat's, is a stair of its own: its floor is counted on its own floor, in
  its own flat, and the rooms over it in the same flat are counted with it. Two stacked stairs of
  different owners are never read as one core.
- A note says so for each such room, naming both rooms, both floors and who each is in.
- `grid_areas` on a plan that lists flats gives `stairs`: each stair room on the floors asked
  for and each stair the plan states (`stairs`, its flights), with the flat it is in (or the
  common parts), its floor in square metres, and where the net counts it (the room, its floor
  and its flat) or that it is in no net figure. The text lists them under the flats.
- A plan with no flats, or with every stair room of a stack in one flat or in none, measures as
  before.

## Design

- `packages/floorplan/src/geometry/areas.ts`: `stairStacks` takes who each room is in (its flat,
  from `planFlats`, keyed by floor and id, or null for the common parts). A join of LVL-3's way-out
  check between two rooms of different owners is not a stack: the upper room keeps its floor, and
  is marked `ownStair` with the room below it does not count with. Nothing else of the stacking
  changes, so the stair layout (`stairs.ts`) is not touched.
- The same file gives `stairs` (`StairShareFigure`) on `PlanAreaFigures`, only on a plan that
  lists flats: each `stair` room (lifts are stacked by the same rule but not listed) and each
  laid-out stated stair, by the room it leaves from. A stated stair adds no floor of its own,
  so it is counted where its room is.
- The flat rule (`FLAT_AREA_RULE`, `areas.rule.flat`) says a stair room of another owner than the
  one below is a stair of its own; `docs/areas.md` says it in the flats paragraph.
- New words in `messages/en.ts` and `es.ts` (`areas.stairOwn.*`, `areas.owner.*`,
  `tool.areas.stairs.*`). No new message code, no new convention: the flats list (C18) is how a
  plan says who a room is in.
- `packages/cli/src/quantities/areas.ts` passes `stairs` through; `mcp/readTools.ts`'s
  `grid_areas` adds it to the data and the text on a plan that lists flats, and its output schema.

Decision: once split, the building's net holds both stairs, each on the floor it rises from. This
is what two stacked stairs are, and it keeps the flats and the common parts adding up to the net.

## Done

- `packages/floorplan/src/geometry/__tests__/stairFlats.test.ts`: three stacked stair rooms, the
  lowest in no flat and the two over it in a duplex: the first-floor room counts in the duplex on
  its floor, the top one counts with it, the note says so, `stairs` lists each piece and a stated
  stair with its flat; every room in one flat, or no flats, measures as before.
- `packages/cli/src/quantities/__tests__` (or `mcp/__tests__`): `grid_areas` answers `stairs` and
  its lines on such a plan.
- vitest on the folders changed, `ownWords`, tolerances and the result contract; typecheck, lint,
  build and the scoreboard once at the end.
