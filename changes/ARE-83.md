# 2026-11-29: beds counted, beds in the unit mix and the area per bed (ARE-83)

## For people

- Grid counts the beds in a plan: each bed drawn is one bed, and a bedroom with no bed drawn holds
  one. The flat schedule gives each flat's beds, and the unit mix each type's beds and the beds of
  all flats, with the area per bed (ARE-83).
- The area answers and the comparison of options give the area per bed, and the support area per
  bed (the net of the rooms that hold no bed), with no figure given, from the beds counted once
  the plan draws a bed. The
  comparison says each option's beds beside its bedrooms (ARE-83).

## For agents

- `grid_schedule of=flats`: each row has `beds`, each mix row `beds` and `perBed` (null with no
  bed), `total` has `beds` and `perBed`; the text adds "; N beds, A per bed" to the mix lines and
  the line of all flats, and the CSV a `beds` column after `bedrooms`. Where a bed is counted the
  rules gain the bed count's rule.
- `grid_areas` and `grid_compare`: with no `beds` figure given (in the call or the brief) and a bed
  drawn in the plan, the beds counted in the plan give a `people` ratio of kind `beds`, `from: "counted"`, worded "counted from
  the beds drawn and the bedrooms". A whole-building ratio of beds also has `per.support`. The
  rule of the area per person says the counted beds are used.
- `grid_compare`: each option has `beds`, and its line says "N bedrooms, M beds".
- No new code in the record.
