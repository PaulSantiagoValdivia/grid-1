# CMD-61: a diff picture fit to send to a client

## Outcome

`grid_diff`'s picture can be sent to a client as it is, without the answer's text beside it.
Today it is a floor in four colours with a key and nothing else: no title, no scale, no north; a
room only renamed reads "Study: 7.20 m² to 7.20 m²"; a room added carries no label; a room that
moved has no arrow; and a plan only mirrored or turned gets no picture, so it looks like no
change. After this change the picture has:

- a title: the plan's name, the floor drawn, what it is compared with (a marker by its name, a
  commit, a version, the plan before its work) and when that version is from;
- the changes numbered on the drawing at the parts they are about, and listed under it with the
  same numbers as the answer's list of changes, so a reader keys one to the other;
- the issues marked on the drawing at their parts and listed under it, numbered as the answer's
  issues;
- a room only renamed captioned from its old name to its new one ("Office to Study: 7.20 m²"),
  and a room whose size did not change no longer said as "7.20 m² to 7.20 m²";
- a room that moved as it was drawn with an arrow from where it stood to where it stands and the
  distance;
- every room added labelled with its name and area;
- a plan mirrored or turned said in the title band, and drawn even when nothing else changed;
- a scale bar, and the north arrow when the plan states its north ("North not stated" in the
  band when it does not).

## Design

Kept to the diff picture's code and its tool.

- `packages/floorplan/src/geometry/diff/building.ts`: the marks gain `addedRooms` (a label for
  each room added, as `changedRooms` has) and `moves` (each room that moved, by later id, with
  how far east and north). A changed room's label names its old name when it was renamed and
  leaves out the size when it kept it. The words are new `drawing.comparison.*` keys in
  `messages/en.ts` and `messages/es.ts`.
- `packages/viewer/src/picture/comparison.ts`: `comparisonPicture` takes optional `heading`
  (what it was compared with and when, as a kind and a name, worded by the picture in its
  language), `changes` and `issues` (each numbered, with its text and the parts it is about) and
  `turn` (the plan's turn id). It draws the numbers at the parts' places, the arrows of the moves,
  the added rooms' labels, the scale bar and the bands under the drawing: the title, the key, the
  changes and the issues. All of it comes from the core; the picture works out no change itself.
- The scale bar is drawn in the band under the drawing, in pixels, so it never covers the plan; its
  length is the site plan's round length (`roundLength`, already exported), so no new tolerance.
- `packages/cli/src/mcp/diffTools.ts` and `src/draw/views.ts`: the tool numbers the changes and
  issues the way its text does (alike lines grouped as `alikeTexts` groups them, at most
  `DIFF_LINES_SHOWN`), passes them with the heading and the turn, and draws a picture for a plan
  only mirrored or turned. The picture's line in the answer says what it now holds.
- Decisions: numbered changes keyed to the list rather than two drawings side by side (one
  drawing stays readable at the tool's width and the list numbers already exist); no new
  convention in `types/floorplan.ts`; no new tolerance. The answer's change lines stay in English
  on a picture in another language (they are English in the answer too); their arrow, which the
  picture's fonts lack, is written `to`.

## Done

- `packages/viewer/src/picture/__tests__/comparisonClient.test.ts`: the title (and the later
  version when it is not the plan now), the scale bar, the north arrow or "North not stated", the
  numbers and the issue marks with their lists, the rename caption, the added room's label and
  the core's `addedRooms`, the move arrow and distance and the core's `moves`, the mirror line,
  and the same in Spanish; each fails before the change.
- `packages/cli/src/versions/__tests__/diffPicture.test.ts`: what the picture is told numbers
  the changes and issues as the answer does and names the marker and its time; `grid_diff` on a
  plan only mirrored returns a picture (`diff.test.ts`'s mirror case now expects one).
- Checks: typecheck, lint, build, the folders touched plus `packages/cli/src/mcp`,
  `packages/cli/src/command`, `packages/cli/src/sheet`, the scoreboard (same as stored) and the
  bundle under its cap.
