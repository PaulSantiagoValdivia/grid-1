# 2026-11-30: first layouts of big briefs in rows, wings and courts, and options side by side (CMD-72)

## For people

- A brief of more than ten rooms, up to 200, now gets a first layout instead of a refusal: rooms
  in bars along corridors, as rows, wings round a central hall or a court, over several floors
  when asked. Several options of one brief can be written at once, each into its own file with
  the brief and its met and missed lines, and printed side by side on one A3 page at one scale,
  with floors alike drawn once and the site's name and address in the title block (CMD-72).

## For agents

- `grid_write_rooms` with `layout` takes `arrangement` (`rows`, `wings`, `court`), `floors` (a
  whole number, 1 to 50) and `options` (2 to 4); each is refused without `layout`. A brief past
  `layoutRooms` rooms, or one given `arrangement` or `floors`, is laid out in bars, up to
  `layoutWingRooms` (200) rooms. `options` writes `<plan>-option-a.json` and on, each with the
  brief beside it and its change in its own log, and leaves the plan unchanged; the answer is the
  first option's, its `layout.options` lists every option. `layout` adds `arrangement`,
  `floors`, `addedRooms` and `options` (null unless options were written).
- `grid_sheet` takes `layout: options` and `options` (up to 4 plan files; the option files beside
  the plan when left out): one A3 page, written as `<plan>-options.pdf`, `.svg` and `.png`, with
  `scale`, `paper`, `svg`, `png` and `options` (each `label`, `file`, `drawn`, `met`, `missed`,
  `notPrinted`) in the answer; every other layout answers `options: null`. Refused with no option
  to print, `options` with another layout, `sheet` words with options, and options too large for
  their panels at 1:1000.
- New limits `layoutWingRooms`, `layoutYard` and `layoutOptions` in the tolerance table.
- No new code in the record.
