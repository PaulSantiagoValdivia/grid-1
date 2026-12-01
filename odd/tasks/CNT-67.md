# CNT-67: fixture set-out from the wall faces

## Outcome

A person who asks for the fixtures set out from the walls, so a plumber can mark them on site,
gets it three ways:

- `grid_schedule of=setout`: a set-out table per room. For each fixture, its centre line from
  the nearer wall face to its left or right, and its front from the wall face behind it (with
  the gap between its back and that face), measured along the fixture's own axes; and its
  outlet's point, measured from the same two faces, when Grid knows one. As text or CSV.
- `grid_schedule of=fixtures` gives each row its position on the plan, its turn and the wall it
  backs onto (or none), in the text, the data and the CSV.
- `grid_view kind=plan marks=[setout]` and `grid draw --marks setout` draw those set-out
  dimensions on the plan: each fixture's centre line, a dimension from the side face to it and a
  dimension from the face behind it to its front.

Before, the schedule gave a fixture's size and room but not where it stands, and no drawing
dimensioned a fixture.

## Design

- `packages/floorplan/src/geometry/setOut.ts` (new, pure): `itemSetOut(plan, floor?)` casts a
  ray from the fixture's middle along its own axes (left, right, back) and takes the first wall
  face each meets, on the fixture's floor, over the whole wall (an opening in it does not end
  the face). Virtual walls and walls to be demolished are not faces. It returns one row per
  item with: the wall behind and the gap to it (`backsOnto` when the gap is within the new
  tolerance `setOutBacksOnto`), the side face and the centre line's distance from it, the front's
  distance from the face behind, and the outlet. Rows for every fixture and piece of furniture;
  points are left out.
- The outlet "when known": Grid's plan holds no outlet field, and a new field would be a new
  convention in `types/floorplan.ts`, which this change does not take. So the outlet is the
  waste Grid's own symbol draws, for the kinds whose symbol draws one: a shower's (its middle)
  and a bath's (at its left end, as the symbol places it). Every other kind has none, and the
  answer says the point is where the symbol draws it, to be checked against the maker's sheet.
- `geometry/drawingMarks.ts`: `DrawingMarksAsked.setOut` and `DrawingMarks.setOut`: for each
  fixture on the floor drawn (group `fixture`), the centre line and the two dimensions in plan
  metres, from `itemSetOut`. `packages/viewer/src/picture/drawingMarks.ts` draws them in the
  dimensions' colour, with ticks and the figure as a dimension writes it; `planSvg.ts` asks the
  core when `setOut` is set.
- CLI: `setout` joins `MARK_WORDS` (`command/section.ts`), so `grid draw --marks` and
  `grid_view marks` take it; `grid_schedule` (`mcp/readTools.ts`) takes `of=setout`, and its
  `of=fixtures` rows gain `at`, `turn` and `backsOnto`. The set-out's words are in the message
  files (`en.ts`, `es.ts`). The table is worked out in `packages/cli/src/quantities/setOut.ts`.
- Only fixtures in the set-out table and marks (a plumber's and fitter's list); every item in
  of=fixtures' position and backs-onto columns.
- No new message code and no new convention. One new tolerance, `setOutBacksOnto`, in the
  table and `docs/tolerances.md`.

## Done

- `packages/floorplan/src/geometry/__tests__/setOut.test.ts`: a WC and a shower in a room,
  turned and unturned: the centre line from the side face, the front from the back face, the
  wall backed onto, a fixture standing off the wall, and the shower's outlet.
- `packages/floorplan/src/geometry/__tests__/drawingMarks` coverage of `setOut` marks, and a
  viewer test that the marks are drawn.
- `packages/cli/src/mcp/__tests__/setOut.test.ts`: `grid_schedule of=setout` text and CSV,
  `of=fixtures` with position, turn and backs onto, and `grid_view marks=[setout]`.
- ownWords, tolerances and contract tests; typecheck, lint, build and scoreboard once at the end.
