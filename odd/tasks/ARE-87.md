# ARE-87: count and find openings by kind, type and side

## Outcome

A door's kind (garage, sliding, roller) and the type it takes are fields an agent can ask for,
find by, count by and colour by, and openings are counted by the side of the building they face.
Six garage doors are one count of "garage", not six widths to add up by hand; sixty dock doors
given a door type are one group under that type's name; the docks on each side of a warehouse are
one count by side, with the ids of each group ready for a coloured view. A question about openings
by their wall already works (`wall`) and now sits beside the side.

## Design

- `packages/cli/src/quantities/query.ts` is the one place the three query tools ask from, so the
  change is three entries of `GRID_FIELDS` and their values, and no new tool:
  - `opening kind`: the kind the opening states (`single`, `sliding`, `garage`, `roller`, `fixed`
    and the rest), as the plan states it or its type fills it; none when it states none.
  - `opening type`: the name of the door or window type it takes, else the type's id; none when it
    takes none. Doors read `types.doors`, windows `types.windows`.
  - `side`: the way the outside face of the wall it is in faces (`north`, `south-east`, ...), from
    `planFacing` in the core, which turns the plan's own north; none for an opening in a wall with
    no outside face. Asked of a plan with no north, it is the top of the drawing, as `grid_measure
    what=facing` says.
- A person's wording is read too: `door kind`, `window kind`, `door type` and `window type` name
  the same fields (`fieldOf`), because `type` alone is a room's.
- The facing is worked out once per question, only when the field is asked for.
- Decision: no new tolerance (the facing already holds its own), no new message code, no new
  convention. The new `about` sentences are English in `query.ts`, so its count in `ownWords`
  moves.
- Docs: the fields page lists the three fields (`docs/tool-server.md`), and the tool texts of
  `grid_count` and `grid_find` name an example each.

## Done

- A test builds a warehouse with garage, roller and sliding doors of two door types on three
  sides and checks `grid_fields`, `grid_find` by kind and type, `grid_count` by `opening kind`,
  `opening type` and `side`, the colour view of a count, and that a plan with no types or kinds
  answers "not stated".
- The plan the reading is made from is never changed (the frozen plan is read only).
- `ownWords`, `tolerances` and `contract` tests, then typecheck, lint, build and scoreboard.
