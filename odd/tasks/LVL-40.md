# LVL-40: a floor slab that cuts into the storey below

## Outcome

A split-level house can state each level's elevation so that a floor's slab, where it stands,
lies inside the height of a storey below it: the living room's slab 1.35 m up, over a garage that
states (or is given) 2.60 m. Today nothing says so when the walls do not show it (a room that
states its own height, a storey whose walls stop under the slab), and a section labels the garage
2.60 m and draws it up through the living room, though only 1.25 m is left under the slab.

When this is done:

- `grid check` names it: for each floor whose slab lies over rooms of a lower floor of its
  building, inside their height, one warning on the upper floor (`floor/slab-in-storey`) naming
  both floors, where the slab stands and its underside, and each room under it with the clear
  height left under the slab and the height it would have had.
- A section gives such a room the height it really has: up to the underside of the slab over it,
  not its storey's or its own stated height, and says so in what it lists under the drawing, so a
  person and an agent read 1.25 m, not 2.60 m.

A plan whose floors stack one on the other (by `level`, or by elevations that leave each storey
under the slab over it) reads exactly as before. Walls stated floor to floor, into the slab, are
still not said: the slab must reach into the room by more than its own thickness to count.

## Design

- New `packages/floorplan/src/geometry/slabInStorey.ts`: `slabsInStoreys(plan, slabs)` takes the
  slabs to set against the rooms (each floor's top, thickness and pieces on plan) and gives, per
  pair of floors of one building (CNT-6), the rooms of the lower floor under the upper floor's
  slab: a room's shape (`tryRoomShape`) overlapping the slab's pieces by more than `stackShift`
  across (the width of a shared wall's strip is not an overlap), whose top (its floor level, its
  own offset and its stated height, else its storey's clear height less the offset) passes the
  upper floor's floor level by more than `sameFloorLevel`. The clear height is the slab's
  underside less the room's floor. Voids, open-air outdoor space and stair and lift rooms (they
  open the slab over them) are not rooms with a ceiling, and are left out.
  `slabInStoreyIssues(plan, spaces)` is the check: the slabs from each floor's outline (the one
  `stacking.ts` reads), less its void rooms, at its floor level, its `slab` else
  `SLAB_THICKNESS`; one issue per pair, the rooms named up to three and the rest counted.
  Only run when some floor states its elevation: by `level` alone floors stand on each other.
- `validate.ts`: one line beside `stackingIssues`, under the same conditions.
- `section.ts`: the slabs from `planEnvelope` (as built, its openings cut, sunken parts too). A room
  under one is given the clear height left (`height`), with `slab: { floor, height }` (the floor
  over it and the height it had) on `SectionRoom`, and one listed `room-height` note per section.
  The CLI's section answer passes the new field on. The viewer labels `height` as before, so the
  label follows.
- Words: `issue.floor/slab-in-storey`, its parts and its `line.*` entries in `messages/en.ts` and
  `es.ts`; the section's note under `drawing.section.taken.roomSlab.*`. Catalogue entry in
  `packages/rules/src/result/catalogue.ts`, row in `changes/LVL-40.md`.
- No new tolerance (reuses `stackShift`, `sameFloorLevel`), no new convention, no schema change.
  `floor/walls-past-floor` is kept as it is: it is about walls, this about rooms; both may be said.
- Docs: `docs/plan-file.md`, beside VEW-33's paragraph.

## Done

- `slabInStorey.test.ts`: a split-level chalet (a garage at 0.00, 2.60 m high, a living floor at
  1.35 m over half of it): the check names both floors, the garage and 1.10 m clear (1.35 less a
  0.25 m slab), once, on the living floor; the same with the garage's room stating 2.60 m and its
  walls stopping under the slab (where no other check spoke before); a house stacked by level, walls
  stated floor to floor into the slab, and two halves of a split level sharing a wall say nothing.
- The section through the chalet labels the garage at its clear height under the slab, with
  `slab`, and lists the note; a section through a stacked house is unchanged.
- `npm run typecheck`, `npm run lint`, vitest on `packages/floorplan/src/geometry`, the CLI's
  `mcp` folder, ownWords, tolerances and contract tests, `npm run build`, `npm run scoreboard`.
