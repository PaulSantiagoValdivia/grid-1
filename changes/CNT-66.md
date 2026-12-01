# 2026-12-01: clinical beds with clear zones, and the clear floor round every bed (CNT-66)

## For people

- The library holds a clinical bed (`clinical-bed`, also `hospital-bed`), a pendant or boom zone
  (`pendant`, also `pendant-zone`) and a clinical cot (`clinical-cot`), each keeping clear floor at both its
  sides and at its foot at Grid's own figures, so a ward or an intensive care unit is furnished
  by name and the check names whatever stands in a bed's clear floor (CNT-66).
- `grid_measure what=beds` gives every side of every bed in every bay in one call: the clear
  floor at its head, its left, its right and its foot, what bounds it, and whether it is short of
  your own figure from the brief (`bed_side_clear`, `bed_foot_clear`) or of the bed's own.

## For agents

- Plan format (C30): a library entry may state `clearSides` (`back`, `left`, `right`), as an
  item does, and fills an item placed from it; `fromLibrary` may list `clearSides`. Optional and
  never defaulted; version 1.
- Grid's library: `clinical-bed` and `hospital-bed` 1.00 × 2.20 m, `clinical-cot` 0.50 × 0.90 m
  and `pendant` (also `pendant-zone`) 0.60 × 0.60 m (a new kind, `pendant`, a fixture, hung 1.60 m up), each with `clearance` and
  `clearSides.left`/`right` from the tolerance table's `clinicalBedSideClear`,
  `clinicalBedFootClear`, `clinicalCotSideClear`, `clinicalCotFootClear` and `pendantZoneClear`.
  `grid_measure what=library` lists the side zones (`clearSides` in its data), and
  `what=fit name=…` tries an entry with its side and back zones too.
- `grid_measure what=beds` (with `room` for one bay): `answer.beds[]` (`id`, `library`, `bay`,
  `room`, `floor`, `sides[]` of `side`, `way`, `clear`, `bound` `{kind, id}`, `figure`, `from`
  `person`/`item`/`library`, `short`), `answer.short`, `answer.noRoom`, `answer.northStated` and
  `answer.brief`.
- The brief takes `figures.bed_side_clear` and `figures.bed_foot_clear` (metres, at least; scoped
  by `rooms`, `uses`, `fact` or `routes`); their lines are missed per bed side short, open when no
  bed stands in a room they are for.
- No new code in the record.
