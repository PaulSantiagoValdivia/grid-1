# CMD-76: rooms and room blocks that repeat, as types counted per floor

## Outcome

An agent asked "how many module types are there and how many of each on each floor" or "the
studios by size per floor" makes one call and gets Grid's own answer, the same on every call:
`grid_schedule of=types` groups the rooms, and the blocks of rooms (a flat, a unit placed by a
`place` or `repeat` line of rooms text), that are the same in size, use, openings and finishes into
types, each with its name, how many there are on each floor, where each one is (its label or id)
and its net area. Before, an agent made the types up from room names, differently every time.
`grid_count by=type` (or `by=repeat type`) and `grid_areas by=type` count and measure by the same
types.

## Design

- `packages/cli/src/quantities/repeats.ts` (new, pure): `planRepeats(survey, stated)`.
  - A room's print: its use, its net area, its side lengths in order of length (so a room
    mirrored or turned is the same room), its openings (door, window or opening, kind, width,
    height, sill) in a fixed order, and its finishes (floor, walls, ceiling, skirting). Two rooms
    are the same type when their uses, finishes and opening kinds are equal and every length and
    area differs by no more than a new tolerance, `repeatSame` (1 cm; an area by that times the
    room's half perimeter). The rooms are met in one order (floors, then ids), and each joins the
    first type it matches, so the types are the same on every call.
  - A block: a flat the plan lists (CNT-4), or a unit placed by a `place` or `repeat` line of
    the rooms text the plan was last written from (`written.text`, WRT-87): the unit's room ids
    are read from its `unit ... end` lines, and a plan room whose id is `<local id>-<label>`
    (with a copied floor's id in front) is that placement's. A room in a flat is in no unit
    block. A block's print is its rooms' prints; two blocks are the same type when their rooms
    pair one to one. Blocks are matched by their rooms' types, so a mirrored flat is its type's.
  - Names: a block type is named after its flat type, else its unit; a room type after its use
    (else "room"). When one name holds several types they take A, B, C… by how many there are
    (most first), then by area, then by first id. Deterministic, never invented by the agent.
  - Each type: its kind (flat, unit or room), name, count, each floor's count with its labels,
    its net area each and in all, and for a block its rooms' types.
  - Rooms counted in no net (a zone, a void, outdoor space, a stair over the lowest of its shaft)
    are in no type, as `grid_areas` counts them; a room Grid cannot draw is left out and named.
- `quantities/query.ts`: one field more, `repeat type` (a room's block type, else its room
  type), read through `repeats.ts`; and `type`, which means the room type the plan states,
  means `repeat type` on a plan where no room states a room type (before, every room was "not
  stated"). Kept to two small additions, apart from other fields being added there.
- `mcp/readTools.ts`: `grid_schedule of=types` (text and CSV), and `grid_areas by=type`, which
  adds the net by type to its answer. The words are in the message files (`en.ts`, `es.ts`).
- No new convention in `types/floorplan.ts`: the types are worked out, never stored.

## Done

- `quantities/__tests__/repeats.test.ts`: the hotel fixture (twelve guest rooms written as units,
  the end rooms narrower) gives two unit types with their counts and labels, the same on every
  call and with the rooms in another order; a copied floor counts per floor; a mirrored room is
  its type's; a room with a wider window or another finish is another type; flats group by their
  rooms; a plan with no rooms text groups single rooms.
- `mcp/__tests__`: `grid_schedule of=types` answers text, CSV and data; `grid_count by=type`
  groups by repeat type on a plan with no room types and by room type on one with; `grid_areas
  by=type` gives the table.
- Tolerance table and its doc page updated (`tolerances.test.ts`); ownWords and contract tests;
  typecheck, lint, build and the scoreboard (no count should move).
