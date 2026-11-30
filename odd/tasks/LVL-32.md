# LVL-32: a tenancy's door leads into the host building's circulation

## Outcome
A door, doorless opening or open side through a wall that states `beyond: "host"` is taken as a
way on into the circulation of the building that hosts this one (a corridor, a lobby, a protected
stair the plan does not draw). A tenancy up on a mezzanine, entered from the terminal's
circulation, is no longer called a floor no stair joins to the ground, and its door is no longer
called not a way out. Every answer that rests on it says it was taken as the host's circulation.

## Design
- `types/floorplan.ts`: `host` joins `BEYOND_WALL` (C33, with a note under C23). Optional, never
  defaulted, so a plan that states none reads as before.
- `geometry/rules/graph.ts`: `host` is read as `common` everywhere (a way on, never an exit, never
  a route), and the graph keeps which openings and edges were marked host (`FloorGraph.host`).
  `exposure.ts` counts it with the parts that are not an outside wall.
- `geometry/rules/check.ts`: the floor is checked from those ways as for `common`
  (`way_out_through_common_parts`), with `host: true` on the notice and its own sentence
  (`check.wayOutThroughHost`) when every way on is a host one.
- `packages/rules` catalogue: `floor/not-checked-way-out-host`, its lines and fragment row.
- Left out: a named host building (`beyondBuilding`) and a tool argument that sets `host`.

## Done
- `geometry/__tests__/hostWayOut.test.ts`: a floor up at 6.5 m with a host door is checked from it,
  gives no `no_stair`, says the host sentence; an unmarked door still says no way out.
- Tolerance, ownWords and contract tests pass; typecheck, lint, build.
