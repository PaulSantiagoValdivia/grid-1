# WRT-91: room edits along straight walls on a plan with curved walls

## Outcome

On a plan that holds curved walls (a bay window, an apse, a round pavilion), the room edits work
along its straight walls and carry a curved wall that lies wholly on one side of the change,
instead of refusing because some wall of the plan is curved:

- `grid_stretch` moves a curved wall whose two ends are both beyond the line whole, its ends and
  its centre by the same distance, its sweep and its doors and windows as they were. "Make the
  house 30 cm deeper to the south" works with a bay on the south front, and a stretch to the
  east carries an apse or a round pavilion on the east. A curved wall with one end each side of
  the line is still refused by name: it cannot be stretched.
- `grid_move_room_side` moves a straight side that has a curved wall in it (a bay between two
  pieces of the front) or ending on it at both ends (an apse on a nave's east wall), carrying the
  curve whole with the side. A side that is only a curved wall, or a curved wall with only one
  end on the side, is still refused by name. A bay in line with a side is part of that side when
  the side is named by its compass word, so "the south side" of a room with a bay is one side,
  listed facing the way its chord faces.
- `grid_split_room` splits a rectangle that has a curved wall on one side (a bay) when the new
  wall stays clear of the curve: the curve goes with the part on its side of the new wall. A new
  wall that would land on or cross the curve is refused by name.
- `grid_merge_rooms` already took out a straight wall on a plan with curves (CNT-22); it is
  checked again on rooms text plans with bays and apses.

Nothing changes on a plan with no curved wall, and no loaded plan is changed in place: every
edit stays a patch.

## Design

- `packages/cli/src/edit/edits.ts`: `curveCarried(wall, v)`, a curved wall moved whole (its ends
  rounded as the edits round every end, its centre moved by the same distance, its sweep kept),
  used by the stretch and the side move. `moveRoomSide` keeps the curved walls out of the side's
  own walls (whose straight axis it moves along): a curved wall with both ends on the moving side
  is carried with it, one with a single end on it is refused as before, and a side with no
  straight wall is refused as before. The side's ends take in the curve's ends, so a bay at a
  corner is still within the side.
- `packages/cli/src/edit/sideNames.ts`: a curved wall's pieces are one group whose way out is its
  chord's normal (not its first piece's), and a curved group whose chord lies in line with a
  straight group facing the same way joins it. A whole circle, with no chord, stays a group of its own.
- `packages/cli/src/edit/stretch.ts`: a curved wall with both ends beyond the line is carried;
  with one end beyond, refused as before.
- `packages/cli/src/edit/seat.ts`: a wall's change may move its arc too (`wallAfter`), and the
  openings on a curved wall carried whole keep their offsets, so no straight axis is asked of it.
- `packages/cli/src/edit/split.ts`: the room's outline is read with each curved wall's pieces
  taken as its chord, so a rectangle with a bay is a rectangle with that wall on one of its sides;
  the curve's reach (its stations and its extreme points) must lie wholly on one side of the new
  wall's body, else the split is refused naming it; each part lists the curved wall when the
  curve lies on its side.
- No new message code, no new tolerance and no new convention: the refusals use the words the
  edits already have (`edit.curved.refused`), and the closeness checks reuse the edits' own.
- Decision: the stretch decides by the curve's two ends, not by its bulge: a curve is rigid, so
  what matters is whether the walls joined at its ends all move or all stay.

## Done

- `packages/cli/src/edit/__tests__/curvedSides.test.ts` (new), through the tool server's bench
  and plans written from rooms text: a house with a curved bay stretched to the south and moved
  south by its living room's side (the bay and its window carried whole), a nave with an apse
  stretched east and its east side moved (the apse carried), a round pavilion stretched west, a
  room with a bay split clear of the bay (the bay stays with its part) and refused when the new
  wall would cross it, merges on the same plans, and the refusals that remain (a curve across the
  stretch line, a curve with one end on a moved side). Each fails before the change.
- `packages/cli/src/edit/__tests__/curvedEdits.test.ts` still passes.
- Checks: typecheck, lint, `npx vitest run packages/cli` (with the agreed worker limits), the
  tolerances test, the words test, the contract test, and the scoreboard.
