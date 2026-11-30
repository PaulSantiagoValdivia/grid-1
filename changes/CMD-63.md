# 2026-11-29: tools point to the take-off for columns and parking bays (CMD-63)

## For people

- An agent asking how many columns or parking bays a plan has is now sent to the quantities tool, which counts both, and the guide for agents has a section on structure and the site (CMD-63).

## For agents

- `grid_areas`, `grid_find`, `grid_count` and `grid_describe` name `grid_takeoff` for parking bays and columns in the first sentence of their descriptions, which `tools/list` shows, and `grid_takeoff`'s own says it counts both. On a plan that draws either (on the `floor` asked for), the four answers' text has one more line saying what `grid_takeoff` counts. Not in CSV, with `state`, nor in `grid_describe` with `as=rooms`, `length=line` or `walk`, or `for=person`. No data field changes. The guide (`grid://guide`) has a new section, Structure and the site. No new code in the record.
