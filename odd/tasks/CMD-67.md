# CMD-67: grid_add_room adds outdoor and roofed outdoor rooms

## Outcome

An agent adding a lanai, porch, deck or terrace with `grid_add_room` (or `grid edit add-room`)
gets outdoor space (C26): listed apart from the net and gross areas, roofed or open, with open,
railed or post edges, and not a walled room counted inside.

## Design

- Files: `packages/cli/src/edit/addRoom.ts`, the tool's arguments in `mcp/editTools.ts`, its
  sentences in the message files, `docs/tool-server.md`, tests in
  `packages/cli/src/edit/__tests__/addOutdoorRoom.test.ts`.
- Arguments: `outdoor` (one of `OUTDOOR_KINDS`), `roofed` (`yes` or `no`, as `conditioned` is, so the command line can say no; left out, the kind's usual
  answer applies and nothing is written), `edge` (`open`, `railing` or `posts`; left out, `open`,
  as rooms text has it) and `railing_height`. `roofed`, `edge` and `railing_height` are refused
  without `outdoor`. A railing needs its height, as in rooms text: Grid chooses none.
- Edges follow rooms text (WRT-76). Open: dividing lines (0 thick, 0 high) on the room's faces.
  Railing: walls marked `railing`, as thick as rooms text's inside walls (`ROOMS_WALLS.inside`).
  Posts: open edges plus square columns (C25) just inside them, at the outer corners and no
  farther apart than `porchPostSpacing`, `porchPostSize` wide; none where they meet the building's
  wall, which carries the roof there. No new figure. A column takes no phase, and the answer
  says so in a plan with phases.
- Sizes: `size centre` measures to the centre line of the new edge, which for an open edge is
  the line itself.
- The wall between: it is cut as before. With one side outdoor it is an outside wall (LVL-12),
  with both indoor an inside wall, with both outdoor it keeps its kind. `in_the_way` and
  `opening_width` work as before. `door_width` is refused for outdoor space: its far side has no
  wall to hold a door.
- No schema change and no new message code. A loaded plan is never changed: the edit returns a
  patch.

## Done

- Tests that fail before: roofed porch with open edges (marks, walls, areas listed apart, outside
  wall kept, no new drawing problem), railing, posts, refusals, rooms text round trip, the
  `grid edit add-room` path through the same arguments, and an indoor room unchanged.
- The existing add-room tests, tool list tests, ownWords, tolerances and contract tests pass;
  typecheck, lint, build and the scoreboard (not written).
