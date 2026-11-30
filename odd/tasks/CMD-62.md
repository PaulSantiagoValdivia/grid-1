# CMD-62: Grid ids in the DXF, and handles that stay put

## Outcome

- Every thing in a DXF's model space that draws a part of the plan says which part: its kind and
  Grid id, as extended data (XDATA) under the application name `GRID`. A program can match a
  line, a block or a text back to the plan.
- A handle is worked out from what the thing is (its floor, part, id and entity type), never from
  how many things were written before it. After an edit, an unchanged part keeps its handle, so
  two exports can be compared or merged by handle.
- The same plan still gives the same bytes.

## Design

All in `packages/floorplan/src/geometry/export/dxf.ts`.

- XDATA, not new attributes: it works on every kind of entity (walls, room outlines and hatches
  have no attributes) and leaves the blocks' attributes as they were. Form: `1001 GRID`, then
  `1000` the kind (`wall`, `room`, `door`, `window`, `opening`, `item`, `column`, `grid`,
  `site`, `sketch`, `note`, `floor`), then one `1000` per id. `GRID` is in the APPID table.
- Straight walls that touch stay one outline and one hatch. Each ring lists the walls that have
  a face along it, and a hatch the walls of all its rings. A wall with no face on any ring goes
  with the first. A format limit of 16 KB of XDATA per entity: past it, a `1070` says how many
  ids are not listed.
- Handles: a 48-bit hash of a key, above a floor value; a clash takes the next free number.
  The key is the floor, the part's kind and ids (or what else names the thing: a table record's
  name, a block's own key, a dimension's ends), the entity type, and its number among those with
  the same key. Nothing depends on a running count. `$HANDSEED` is past the highest.
- A dimension's block is `*D<n>` with `n` from its key, so an unchanged dimension names the same
  block.
- Not changed: dimensions, labels and the sheet carry no XDATA (they are no part). Block
  contents carry none (a block is shared by many parts). Grid's DXF reader is not changed.

## Done

- Tests in `export/__tests__/dxfIds.test.ts`, failing before: every part's entities name it;
  after adding a window, renaming a room and adding a room elsewhere, unchanged parts keep their
  handles and handles are unique; the same plan gives the same bytes; the reader's structural
  check covers XDATA.
- The golden file is regenerated in this change, its diff being handles, APPID and XDATA.
- `docs/commands.md` says what is written; `changes/CMD-62.md`.
- Type check, lint, the touched tests, the tolerances test and the scoreboard.
