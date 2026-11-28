# 2026-11-28: columns in sections and elevations (VEW-90)

## For people

- Sections and elevations now draw the plan's columns. A column the section line crosses is cut
  solid with the walls and slabs, from its floor up to the underside of the slab or flat roof over
  it, and a column through floors is cut once, whole; a column beyond the line is drawn seen. An
  elevation shows the columns that stand clear of the walls, such as a porch's or an open ground
  floor's, and leaves out those the walls hide. Sheets draw the same sections and elevations
  (VEW-90).

## For agents

- `grid_view kind=section` lists cut columns in `section.cut` with `kind: "column"` and counts
  them in its text ("It cuts 4 walls, 2 columns and 1 room"); `kind=facade` adds
  `facade.columns`, the ids of the columns seen. In the core, `SectionPart` and `SectionFace` take
  the kind `column`, `FacadeFace` the kind `column` with its `column` id, and `Facade` its
  `columns`. No new code in the record.
