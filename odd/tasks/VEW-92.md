# VEW-92: elevations and sections at a stated scale, with a planner's title and a scale bar

## Outcome

An agent drawing a set of elevations and sections of one building can draw every one of them at
the same paper scale, so they can be laid side by side and measured against each other, each
titled the way a planner titles it, and a tall building's drawing stays readable:

- `grid_view kind=facade` and `kind=section` take `paper_scale`: `1:50`, `1:100` or `1:200`. Every
  picture drawn at the same paper scale has the same pixels per metre, whichever side or cut, the
  same as the sheet's elevations and sections at that scale (one picture pixel is 0.6 pt on the
  paper, so 1:100 is about 47.2 px a metre). The answer says the scale and the pixels per metre.
  `paper_scale` does not go with `width` or `aspect`; a drawing too large for a picture at that
  scale is refused, naming the scales at which it fits.
- At a paper scale the picture carries a band under the drawing: its title and a scale bar. An
  elevation is titled by the way its side faces by the plan's stated north, and as the front when
  the plan's front faces it: "North (front) elevation 1:100". With no north stated it says it is
  the drawing's side: "Elevation of the drawing's north side 1:100". A section is "Section A–A
  1:100". The facade answer's text gives the same title.
- The sheet's elevations page writes each elevation's title under it, as it writes each section's
  name, so a person reading the sheet sees "West elevation" and not only the drawing's side.
- A facade or section left to its own shape (no width, height or scale asked) keeps its longer
  side to `drawingReadableSide` pixels, so a tower's section is no longer three thousand pixels
  tall with text a reader shrinks to a few pixels: it is framed shorter, its text at its usual
  size against the picture.

## Design

- `packages/viewer/src/picture/sideTitle.ts` (new): `elevationTitle(plan, facade, words, scale?)`
  and `sectionTitle(label, words, scale?)`, from the facade's compass (`planFacade`'s `compass`,
  the stated north) and the plan's front (`planFacing(plan).front`, the outside face of the wall
  or opening the plan names; the side whose direction is closest to that face's outward way). The
  words are Grid's own, in `packages/floorplan/src/messages/en.ts` (and `es.ts`).
- `packages/viewer/src/picture/scaleBand.ts` (new): the band under a drawing at a paper scale, a
  title and a scale bar (1, 2 or 5 times a power of ten metres, as the sheet's), in pixels, as a
  `PictureKey`. `facadePicture` takes `heading: { scale }` and gets it as its key (it has none
  today); `sectionPicture` takes the same and puts it above its own key. Nothing changes when it
  is left out, so the sheet and every other caller draw as before.
- `packages/cli/src/draw/views.ts`: `facadeView` and `sectionView` take a paper scale and size the
  picture from its framing at that scale (`sideDrawingSize` in `packages/cli/src/sheet/sideDrawings.ts`,
  the sheet's own sizing, exported), so one rule gives a picture's pixels on the sheet and in
  `grid_view`. The pen set is the one for that scale (`paperScale`).
- `packages/cli/src/mcp/readTools.ts` and `sectionAnswer.ts`: the `paper_scale` argument (one
  entry in grid_view's arguments, checked with the other size arguments) and the words in the
  answers. Decision: only the three scales the card names; the sheet keeps its own wider list.
- Readable height: `facadePicture` and `sectionPicture` cap the height they take from the
  drawing's shape at `limit('drawingReadableSide')` (1600 px, a new limit in
  `geometry/tolerances.ts` and `docs/tolerances.md`) when neither width nor height is asked.
  Decision: framed, not split: a split drawing needs a match line and a second picture the
  answer cannot carry today; framing shorter keeps the text at its size.
- `packages/cli/src/sheet/sideDrawings.ts` and `pdf.ts`: each elevation's title under it on the
  elevations page, in the room a section's name takes (`SECTION_NAME_PT`).
- Docs: `docs/tool-server.md` (grid_view's `paper_scale`), `docs/tolerances.md`; fragment
  `changes/VEW-92.md`. No new message code; no new convention in `types/floorplan.ts`.

## Done

- Viewer tests: an elevation's title from a stated north and front ("North (front) elevation
  1:100"), from no north, a section's title; the band and its scale bar are drawn only when asked;
  a tall section left to its shape is at most `drawingReadableSide` tall.
- Tool tests: two sides of one house at `paper_scale=1:100` have the same pixels per metre (they
  differ without it), the answer names the scale and the title; refused with width or aspect and
  when too large; a section at 1:100 has the same pixels per metre as the facades.
- Sheet test: the elevations page's text holds each elevation's title.
- `npm run typecheck`, `npm run lint`, `npm run build`, the tests of `packages/viewer/src/picture`,
  `packages/cli/src/sheet`, `packages/cli/src/mcp`, `packages/cli/src/command`, `packages/cli/src/draw`,
  the tolerance and own-words tests, and the scoreboard unchanged.
