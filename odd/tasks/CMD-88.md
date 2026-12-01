# CMD-88: a wall rebuilt in place as work, keeping the rooms on it

## Outcome

An agent renovating a building says "take the rear wall down and rebuild it at 0.30 m" in one
call, `grid_rebuild_wall wall=w-rear thickness=0.3` (or `grid edit rebuild`), and nothing else:

- The wall stands before the work and after it. Its old self is kept beside it as `<id>-before`,
  to be demolished, at its old thickness; the wall with its id is new, at the new thickness. Its
  centre line stays, or the face toward a named room stays (`keep`), the extra thickness going the
  other way.
- The rooms on it stay existing, with their ids and their walls as written: they are in every
  check, every area and both states, never split into a room and its old self. The doors and
  windows in it stay existing too, in the wall as it is rebuilt.
- Plans draw the wall new, with its old faces dashed under it, as every demolished wall is drawn.
- The comparison of the plan before and after its work (`grid_diff since=phase`) reads one wall
  taken down and rebuilt, at the new thickness, not a wall removed and one added; the work's
  take-off (`grid_takeoff for=change`) lists it as walls taken down to be rebuilt and walls
  rebuilt, by thickness, with no floor to make good where it stood.
- A plan drawn by hand the same way (a demolished wall, and a new wall in its place: the same ends
  along one line, the old centre line inside the new wall) reads the same: a room or a door on
  either stands before and after the work. So does a plan written from a before and an after
  (`grid_phase_from`) where only a wall's thickness changed: its rooms stay existing.

## Design

- `packages/floorplan/src/geometry/rebuilds.ts` (new): `wallRebuilds(plan)` pairs each wall to be
  demolished with the new wall in its place, one to one, by place alone (no new field: a plan
  needs nothing but phases): both straight and solid, on the same floor, their ends within
  `rebuiltEnds` of each other along one line, either way round, and each one's centre line inside
  the other's thickness. `rebuildsInPlace` is the test on two records, so a raw plan can ask it.
  `withRebuilds(plan, state)` points every room and opening that stands in a state at the wall of
  the pair that stands then (an opening's offset turned when the two run opposite ways).
- `geometry/phases.ts`, two small edits: `planInState` passes its result through `withRebuilds`;
  `phaseClashes` reads a wall's rebuild as the wall itself standing in the other state, so an
  existing room or door on a rebuilt wall is no clash. Nothing else in the module changes.
- `geometry/tolerances.ts` and `docs/tolerances.md`: `rebuiltEnds`, 0.01 m.
- `packages/cli/src/edit/rebuild.ts` (new): `rebuildWall(plan, request)`, the patch: the wall
  takes the new thickness and phase new (and its new ends, when a face is kept); its old self is
  added as `<id>-before`, demolished, as its file states it; its doors and windows that state no
  phase state existing. Refused: a wall that is not there, curved, virtual, already to be
  demolished or new, a base's wall (the fit-out's base is read-only), or a thickness the same as
  it is with no other change. The patch says it is the work already (`work: true`, a new optional
  field of `Patch` in `edits.ts`), so `phasedPatch` leaves it as it is.
- `edit/phases.ts`, two small edits: `phasedPatch` returns a patch marked `work` as it is, and a
  room on a wall that rebuilds another is not "on a new wall", so a later edit of a room on a
  rebuilt wall does not split it.
- `edit/phaseMarks.ts`: `phasedPlanFrom` keeps a room or a door existing when the only walls of it
  that changed are rebuilt in place.
- `cli/src/quantities/change.ts`: a demolished wall that is rebuilt is taken off under
  `demolish:wall:<kind>:<t>:rebuilt` ("Walls taken down to be rebuilt") with no floor made good,
  and its new self under `new:wall:<kind>:<t>:rebuilt` ("Walls rebuilt in place"); the keys
  start as before, so a rates file's shorter keys still price them. Holes are the openings kept
  in it.
- `cli/src/versions/diff.ts`: the comparison by phase reads a rebuilt wall's old self under the
  wall's id (as `roomsAsTheyStood` does for rooms), so it is one wall that changed, and the run
  carries `rebuilt`; the answer says each wall taken down and rebuilt, from what thickness to what.
- `cli/src/mcp/phaseTools.ts`: the tool `grid_rebuild_wall` (in `PHASE_TOOLS`, which `serveTools.ts`
  already registers); `command/edit.ts`: the verb `rebuild`. Words in `messages/en.ts` where the
  module's neighbours keep theirs.
- How it combines with a fit-out restating a base wall with a phase (another change): the pairing
  reads the merged plan, so a base wall restated demolished and a new wall of the fit-out in its
  place read as a rebuild with no more work; the tool refuses a base wall until that change lets
  a fit-out restate one, when it can write the restatement instead of `<id>-before`.
- No new field and no new convention: naming the wall a new wall replaces (`replaces`) would be
  one, and is left to a person (see the report).

## Done

- `packages/floorplan/src/geometry/__tests__/rebuilds.test.ts`: the pairing (same place, shifted
  within the thickness, reversed, not paired when off its line, shorter, curved or on another
  floor); `planInState` keeps a room on a rebuilt wall in both states; `phaseClashes` and
  `validatePlan` find nothing.
- `packages/cli/src/edit/__tests__/rebuild.test.ts`: the patch, the kept face, the refusals; the
  tool end to end on a project: the rooms stay existing, `grid_check` has no phase clash,
  `grid_diff since=phase` says rebuilt, the take-off lines, and a later split of a room on it.
- `phasedPlanFrom` with a wall thickened: its rooms stay existing.
- Checks: typecheck, lint, build, the touched test folders, ownWords, tolerances, contract and
  tools tests, scoreboard (no figures written).
