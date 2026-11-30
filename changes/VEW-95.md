# 2026-11-30: an elevation lists what the plan states and it does not draw (VEW-95)

## For people

- An elevation now says which parts the plan states that the drawing leaves out (materials, dormers, floors below the ground, the site's things and the shapes round the plan), so a picture is not taken for the whole building (VEW-95).

## For agents

- `grid_view kind=facade` adds one line for each kind of stated part it does not draw (a material on a wall, door or window type, a dormer, a floor below the ground, a site thing, a context shape), after the roof line, and `data.facade.leftOut`: a list of `kind`, `ids` and `words`. A plan that states none of them gets neither. No new code in the record.
