# 2026-11-29: elevations and sections at a stated scale, with a planner's title and a scale bar (VEW-92)

## For people

- Elevations and sections can be drawn at a stated scale, 1:50, 1:100 or 1:200, so every drawing
  of a set prints at the same size a metre; each carries its title, such as "North (front)
  elevation 1:100", and a scale bar. The sheet writes each elevation's title under it. A tower's
  elevation or section is framed shorter, so its words stay readable (VEW-92).

## For agents

- `grid_view kind=facade` and `kind=section` take `paper_scale` (`1:50`, `1:100` or `1:200`):
  laid out at the sheet's pixels for that scale, so every drawing at one `paper_scale` has the
  same `pxPerMetre`; the picture carries its title and a scale bar under it, and the text a line
  "Drawn at 1:100: 1 m = … px … Title: …". Not with `width` or `aspect`; a drawing too large at
  that scale is refused with the scales that fit.
- The facade answer has a "Title: …" line: the way the side faces by the stated north, "(front)"
  where the plan's front faces it, or the side of the drawing when no north is stated.
- A facade or section left to its own shape is framed at most `drawingReadableSide` (1600 px)
  tall, a new limit in the tolerance table.
- No new code in the record.
