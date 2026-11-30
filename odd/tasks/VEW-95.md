# VEW-95: list what an elevation leaves out

## Outcome

An elevation answer (`grid_view kind=facade`) lists the parts the plan states that the drawing
does not draw, as a section lists what it took. An agent describing the picture no longer calls it
complete while a stated material, a dormer, a floor below the ground or the site's fences, trees
and neighbours are missing from it. A plan that states none of these gets no list.

## Design

- `packages/floorplan/src/geometry/facadeLeftOut.ts`: `facadeLeftOut(plan, facade)`, pure, reads
  the plan and the worked-out facade and never changes either. Each entry has a `kind`, the `ids`
  it is about, its English `words` and the same sentence by key and values (`said`), as a section's
  assumption does. Kinds: `material` (walls, doors and windows this side shows whose type states a
  material: the elevation draws no material), `dormer` (dormers stated on a roof: the elevation
  does not draw them), `below-ground` (floors whose top is at or under the ground, never seen),
  `site` (the site's fences, trees and other things) and `context` (neighbouring shapes).
- Sentences are in `messages/en.ts` (source) and `es.ts` (draft), key `drawing.facade.leftOut.*`.
- `readTools.ts` facade answer: one line "Stated in the plan and not drawn here: ..." after the
  roof line, and `facade.leftOut` in the data. Nothing is added when the list is empty.
- No tolerance is needed, no new convention and no new message code in the record.

## Done

- `geometry/__tests__/facadeLeftOut.test.ts`: each kind is listed, a plan stating none lists
  none, the plan is not changed.
- The facade view's answer test shows the line and the data.
- ownWords, tolerances and the typecheck, lint, build and scoreboard.
