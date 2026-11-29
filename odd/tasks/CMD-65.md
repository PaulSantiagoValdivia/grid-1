# CMD-65: move a flat, a building or a selection by an offset

## Outcome

An agent asked to "move the twelve villas 12.25 m back" or "shift flat 3 one metre east" makes
one call, `grid_move` (or `grid edit move` from the command line), and the parts land where they
were asked to go: their walls, with every door and window in them, their rooms, their items and
columns, and (for a building) its stairs, ramps, bays, notes, sketch lines and context shapes.
Nothing else in the plan moves, no id changes, and the answer is the one every change gives: what
moved, the check after it, the revision. Before, the only way was to retype every room or edit
the file's coordinates by hand.

## Design

- `packages/cli/src/edit/move.ts`: `moveParts(survey, request)` returns a `Patch`, so the loaded
  plan is never changed in place and `writeChange` writes, checks and answers it as every edit.
  - What moves is given by `ids`: each a building's id (its parts, found by `buildingParts`), a
    flat's id (its rooms) or a room's id. An id that is none of them is refused with what the
    plan has.
  - For rooms and flats, the walls moved are the sides of the rooms (outline and holes). A wall
    that is also a side of a room left where it is would tear that room, so the move is refused
    naming the wall and the room; the agent adds that room or moves the building. Items and
    columns standing in the moved rooms (their place inside the room's outline, on its floor)
    move with them.
  - For a building, everything on its floors moves; a stair or ramp from another building is
    refused by name, as moving it would leave one end in the air.
  - Openings and opening patterns are placed along their wall, so they move with it untouched.
  - Walls move through the patch's wall ends (`wallWithEnds`, so a wall placed by its face keeps
    its face) and a curved wall's centre; items through the patch's items; columns, bays, stairs,
    ramps, notes, sketch lines and context shapes through the patch's `parts`, each point field
    moved by the core's `movedBy` rule (`edit/buildingParts.ts`). `PartList` gains the three lists
    the patch could not reach yet (`annotations`, `sketch`, `context`).
  - How far: `by` ("dx,dy", east and north, each with its unit if wanted), or `to` a line: one
    or two of `west=`, `east=`, `south=`, `north=` (one per axis), which puts that side of the
    moved walls' box on that line. One of `by` and `to`. A move of nothing is refused.
  - The answer says what moved and how far, and warns when a moved building's walls' box now
    overlaps another building's (as `grid_place_building` does). The plot, north, the site's
    things, types and views are the whole plan's and never move.
- `packages/cli/src/mcp/moveTool.ts`: the `grid_move` tool, listed right after the buildings'
  tools; `grid edit move` is its verb (`command/edit.ts`), made from its arguments.
- Words: the answer's sentences live beside the change as the building edits' do; their count is
  added to `ownWords.test.ts`. No new message code, tolerance or plan convention.
- Out of scope, said in the report: moving to a set-back line by name, turning, and the rooms
  text read-back of unit and place lines (another change owns rooms text).

## Done

- `packages/cli/src/edit/__tests__/move.test.ts`: a building moved by an offset and to a line
  (walls, openings, items, stairs, notes moved; other building untouched; ids kept); a flat moved
  with its items and columns; a room selection that shares a wall with a room left behind is
  refused naming both; an unknown id, both `by` and `to`, and a zero move refused; a curved wall
  and a face-placed wall moved; the plan as loaded is unchanged.
- `packages/cli/src/mcp/__tests__/move.test.ts` through the tool server, and `grid edit move`
  through the command: the file written, the check after it, the revision.
- Tool list tests (`tools.test.ts`, `toolList.test.ts`, `server.test.ts`), `everyPath.e2e.test.ts`,
  `ownWords.test.ts`, then typecheck, lint, build and the scoreboard (not written).
