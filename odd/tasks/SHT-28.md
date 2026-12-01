# SHT-28: one floor on one page, with the person's words and the key

## Outcome

`grid sheet --floor <id>` and `grid_sheet layout=drawing floor=<id>` give one page: the floor as
large as the paper allows at a stated scale, with the person's words for that floor (the
paragraphs under `floors` in the sheet words) and the drawing's key on the same page. The notes
on the plan stay on; there is no list of room areas. A plan of six floors no longer needs
a sheet of twenty-odd pages to read one floor with its words.

## Design

- `drawingSheet.ts`: a drawing for one floor asked for by name (`request.floor`) is the map.
  Its foot gains the floor's own words (before Grid's notes) and the key the floor's picture
  would carry, drawn in the foot beside the title block, wrapped to the foot's width. Every
  floor of a drawing without `floor` is drawn as before.
- The key is the one `planPicture` makes (uses, finishes, phases, tags, points); it is not
  drawn or worded again. The foot's height counts it, so the scale and paper that fit take
  it into account.
- `sheetFile.ts` (`makeDrawing`) hands the sheet words' `floors` to the drawing.
- Tool and command help say so.

## Done

- Tests in `packages/cli/src/sheet/__tests__/drawingSheet.test.ts`: a floor's words and its key
  are on the page of a drawing with `floor`, neither is on a drawing of every floor.
- ownWords, tolerances; typecheck, lint, build, scoreboard.
