# LVL-35: curved and spiral stairs, goings questioned, and the ways between floors that are not a flight

## Outcome

An agent can state the ways between floors a building really has, instead of forcing them into a
straight stair, a flat room or a room the size of a pole:

1. **Curved and spiral stairs** (built first). A stair may be an arc round a centre: `arc` with
   `centre` and `sweep` (degrees, counter-clockwise positive, as a curved wall's), its walking
   line from `run[0]` to `run[1]` along that arc, its radius the distance from the centre to
   `run[0]`. A sweep may pass a whole turn (a spiral that turns more than once between two
   floors), up to three turns. Grid lays it out as one curved flight: radial riser lines, an
   outline that is a ring's sector as wide as the stair, the going measured on the walking
   line. The plan draws its treads, the break line on the tread at the plan's cut and the arrow;
   the section cuts each tread where it lies; the 3D model and the IFC export build each tread
   as a wedge. `grid_add_stair` and `grid_change_stair` take `centre`, `sweep`, and the start
   as `run`'s one point (its head worked out from the sweep) or its foot and head, and answer with what
   Grid worked out. A stair said as a 100-riser straight run or a run of 30-degree chords is no
   longer the only way to state a museum's spiral.
2. **Goings questioned.** A stair whose going on its walking line is shorter than Grid's own
   least drawn going (`stairGoingLeast`, Grid's own size, not a code figure) is worth a look:
   `stair/going-short`, a warning that names the going and asks whether it is a ladder or an
   escalator, which are kinds of their own. A ladder with 5 cm treads, or an escalator drawn as
   a stair with 0.12 m goings, no longer passes without a word.
3. **Kinds of way between floors** (next, as time allows): a stair's `kind`, `ladder` or
   `escalator`, each with its own symbol and none questioned for its going; then ramps drawn in
   the section and in 3D, ramps for people beside those for vehicles, poles, and lifts with a
   car size and a door set against the person's figures.

What is not done in this change is listed in the report and here at the end, as it stands when
the change is finished.

## Design

- `packages/floorplan/src/types/floorplan.ts`: `StairSchema` takes `arc` (`StairArcSchema`:
  `centre`, `sweep`, never 0, at most `STAIR_SWEEP_MAX` degrees either way). A curved stair's
  `run` has two points. No new numbered convention: stairs (LVL-3) have none, and the field is
  described where the schema states it. Optional and never defaulted (version 1).
- `packages/floorplan/src/geometry/stairs.ts`: `layOut` lays a stair with `arc` as one curved
  flight (`StairFlight.curve`: centre, radius, start angle and sweep, in radians). Riser lines
  are radial, left edge to right edge looking up; the outline is the sector of the ring
  between radius ∓ half the width, traced with no piece turning more than the curved walls' `arcStep`.
  The walking line (`line`) is the arc traced the same way, so every reader that draws a line
  draws the curve. Its end must lie where the sweep takes its start (`stair/arc-ends-apart`,
  an error that leaves it out, within the curved walls' `arcEnds`); a radius under half the
  width leaves it out too (`stair/arc-too-tight`). The going check is in `planStairs` for every
  stair, curved or straight.
- `packages/floorplan/src/geometry/stairSymbol.ts`: a curved flight's cut: the treads below the
  plan cut drawn, those above dashed, the break line across the tread the cut falls on, and the
  walking line split there.
- `packages/floorplan/src/geometry/stairSection.ts` and `section.ts`: a curved flight is read as
  its treads, each a short straight flight of one tread (`flightPieces`), so the section's
  straight-flight reading cuts each tread where it lies. Straight flights are read as before.
- `packages/floorplan/src/geometry/scene3d.ts` needs nothing: it builds a tread between each two
  riser lines, which for a curved flight is a wedge. `export/ifc.ts` names a curved stair's
  type (`CURVED_RUN_STAIR`, or `SPIRAL_STAIR` for a sweep of a whole turn or more).
- `packages/floorplan/src/geometry/tolerances.ts` and `docs/tolerances.md`: `stairGoingLeast`
  (Grid's own size, not a code figure), `ladderRung` and `escalatorTruss` (drawing sizes). A
  curved stair is traced with the curved walls' `arcStep` and its ends held to their `arcEnds`.
- Messages (`messages/en.ts`, `es.ts`) for the new codes, their catalogue entries
  (`packages/rules/src/result/catalogue.ts`) and their rows in `changes/LVL-35.md`.
- `packages/cli/src/edit/stairs.ts` and `packages/cli/src/mcp/stairTools.ts`: the curved
  stair's arguments. The rooms text reader (`packages/floorplan/src/rooms/`) is owned by
  another change: a curved stair is written through the tools and the plan file, and rooms
  text's `stair` line and its read-back of a curved stair are left for that change (said in
  the report).
- `docs/plan-file.md` (the stair's fields) and `docs/tool-server.md` where the stair tools are
  described.

## Done

- `geometry/__tests__/stairs.test.ts` (or a new `curvedStairs.test.ts`): a quarter-turn and a
  spiral of a whole turn laid out with the risers, radial riser lines on the walking line's
  radius, the going on the walking line, the outline a ring's sector; an end off the arc and a
  radius under half the width left out with their codes; a 5 cm going questioned, a 0.25 m one
  not.
- The plan symbol of a curved stair cut at the plan's cut height, the section through a spiral
  holding tread pieces at rising heights, and the 3D model's blocks one per tread.
- `cli/src/mcp/__tests__/stairTools.test.ts`: `grid_add_stair` with `centre`, `sweep`,
  a foot writes the stair with its `arc`; `grid_change_stair` keeps the arc when
  the width changes.
- Every test fails before the change and passes after it. Typecheck, lint, build, the
  tolerances, own words and contract tests, and the scoreboard with no count worse.

## As finished

Built: curved and spiral stairs (plan file, layout, plan symbol, section, 3D, IFC, both stair
tools), the short going questioned (`stair/going-short`, written by a change and never a
refusal: `edit/fit.ts` lets it through as it does a fixture's fit), and the `ladder` and
`escalator` kinds (plan file, symbol, section, 3D, both stair tools). `grid_add_ramp`'s
description names people's ramps.

Left for later:

- Rooms text: a `stair` line with an arc or a kind, and its read-back. `rooms/` is another
  change's; until then a plan with a curved stair reads back in Grid's own terms (`raw`) on its
  floors, and a ladder or an escalator reads back as a stair.
- Ramps drawn in a section and built in 3D; ramps for people beside vehicles' (a width under
  1 m in the tool, an entrance ramp from the ground up a plinth, outdoor steps).
- Poles, and lifts with a car size and a door set against the person's figures.
- The IFC export names a ladder or an escalator as a stair of its shape.
