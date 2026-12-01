# 2026-11-30: the DXF in the plan's own units (CMD-70)

## For people

- A DXF is written in the units the plan is shown in: a millimetre plan opens in millimetres (a 12 m wall is 12000), a centimetre plan in centimetres, a feet and inches plan in inches, and its dimensions read in the same unit (`12000`, `39'-4 1/2"`), so nothing has to be scaled after opening it. `dxf-layers.json` takes `"units"` (`mm`, `cm`, `m`, `in`, `ft-in`) to choose another. A plan with no stated unit is still written in metres (CMD-70).

## For agents

- `grid_export` and `grid export` of a DXF write the plan's `display.length` as the file's unit (`$INSUNITS`: 4 for `mm`, 5 for `cm`, 6 for `m`, 1 for `ft-in`, written in inches), with the `GRID` dimension style and the dimensions' text in it; `dxf-layers.json` `units` (`mm`, `cm`, `m`, `in`, `ft-in`) wins over the display, and a value it does not know is a problem of the profile. Grid ids and the parts' handles are unchanged. No new code in the record.
