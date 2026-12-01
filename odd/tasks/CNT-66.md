# CNT-66: clinical beds with clear zones at their sides and foot, and a clearance table per bed

## Outcome

An agent laying out a ward, an intensive care unit or an emergency department places its beds
from the library by name, and asks once how much clear floor each bed has round it:

- The library holds a clinical bed (`clinical-bed`, also found as `hospital-bed`), a pendant or
  boom zone (`pendant`, also found as `pendant-zone`, a new fixture kind `pendant` hung from the ceiling) and a clinical cot (`clinical-cot`). Each keeps
  clear floor at both its sides and at its foot (its front), so the drawing's check names whatever
  stands in that floor, and `grid_measure what=fit name=clinical-bed` tries the bed with its zones.
  Their sizes are Grid's own, and the clear zones' default figures are Grid's own figures in the
  tolerance table, never a code's or a health guide's.
- A library entry may now state `clearSides` (back, left, right) as an item does, and fills an
  item placed from it the same way it fills `clearance`; an office's own library file may too.
- The brief takes the person's own figures `bed_side_clear` and `bed_foot_clear` (metres, at
  least), for every bed or for the rooms, uses or fact named, and its lines say which bed side is
  short of them.
- `grid_measure what=beds` gives every side of every bed (head, left, right and foot) in every
  room (bay), on every floor, in one call: the clear floor square out from that side over its whole
  length to the nearest wall face, room edge, column or other item standing on the floor, what
  bounds it and the way it faces, set against the person's figure from the brief when it gives one,
  else the bed's own clear zone (from its library entry or as stated on it), and whether it is
  short. A bed whose side is bounded by another bed says so, so a shared gap is plain.

## Design

- `packages/floorplan/src/types/floorplan.ts`: `LibraryItemSchema` gains `clearSides`, the same
  shape as an item's; `LIBRARY_VALUES` gains `clearSides`, so `withLibrary` fills it and
  `statedItem` keeps it out of the file. No new convention: C30's text says entries may now hold it.
- `packages/floorplan/src/geometry/tolerances.ts` and `docs/tolerances.md`: five limits, Grid's own
  default clear zones: a clinical bed's sides and foot, a cot's sides and foot, a pendant zone's.
- `packages/floorplan/src/library/builtIn.ts`: the four entries, in a block of their own at the
  end; their zones read from the table. `library/index.ts`: `libraryFootprint` counts the side
  and back zones too.
- `packages/cli/src/quantities/bedClear.ts`: the table. Each side is measured exactly, not by
  rays: every edge of the room's outline (its holes too) and of each other standing thing on the
  floor (items not hung above the cut, rugs and points left out, and columns) is cut to the strip
  square out from the side, and the nearest point of what is left is the clear floor. A bay is the
  room the bed stands in, a zone counted in its room.
- `packages/cli/src/brief/brief.ts` and `lines.ts`: the two figures, scoped like the other room
  figures; their lines measure through the same table. `lines.ts` also gives the figure that holds
  for a room, for the table.
- `packages/cli/src/mcp/readTools.ts`: `what=beds` on `grid_measure`, taking `room` for one bay
  and `all` to list the sides that are not short. No new tool, so `serveTools.ts` is untouched.
- Sentences in `messages/en.ts` and `es.ts` (`beds.*`); the library listing names the side zones.

Decisions taken alone:

- The pendant is a kind of its own (`pendant`, an equipment fixture, with its words in the message
  files): as `equipment` it would have become what `item x equipment` places, which must stay
  sizeless. Its entry is named `pendant`, as every equipment kind's is, and `pendant-zone` too.
- A pendant zone is hung (its underside above the plan's cut), so it never stands in a bed's
  clear floor; its own zones are at its sides and front, and it is placed beside a bed's head.
- The head of a bed is measured and listed, set against a figure only when the bed keeps one there.
- A side bounded by another bed is measured to that bed, not to half the gap: the figure is the
  person's to share out, and the line names the other bed.

## Done

- `library.test.ts`: the new entries' sizes and zones, `clearSides` filled from an entry and kept
  out of the file, an office entry with `clearSides`, the clear zones' checks naming what stands in
  them, `libraryFootprint` with side zones.
- `bedClear.test.ts`: a bay with a bed against a wall, a neighbour bed and a column; each side's
  clear floor exactly, what bounds it, its way, the person's figure winning over the bed's own,
  scope to a room, a curved room edge, a bed in no room.
- Brief tests: the two figures read, refused out of range, and their lines met and missed.
- `grid_measure what=beds` through the tool server: the text and data, `room`, `all`, a refusal of
  an argument it does not take.
- Checks: typecheck, lint, build, the touched test folders, ownWords, tolerances and the contract
  tests, and the scoreboard (no figure written).
