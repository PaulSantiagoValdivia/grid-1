# 2026-12-01: stairs marked UP and DN with their risers, and the opening drawn upstairs (VEW-98)

## For people

- A stair now reads as one stair on both floors: the floor it rises from writes "UP" and its
  riser count by its foot, the floor it arrives on writes "DN" and the count, and that upper floor
  draws the edge of the opening the stair leaves in its slab with a guard line along every side
  but the one people step off (VEW-98).

## For agents

- Drawings of a plan that states stairs carry the marks: text "UP 14" or "DN 14" by the stair's
  end (`data-part="stair-word"`) and the opening's guard (`data-part="stair-guard"`) on the upper
  floor. `PlanStair` gains `marks`. No tool's answer changes and no new code in the record.
