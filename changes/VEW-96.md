# 2026-11-30: point at several parts in the preview and hand them to the agent (VEW-96)

## For people

- In Grid's preview, in 2D and in 3D, a shift-click adds a wall, room, door, window or fixture to what you have selected, and a second shift-click takes it out again. The agent is told every selected part on its next turn, so you can point at several parts and say "make these bigger". Selecting never changes the plan.

## For agents

- `grid_preview` with no argument but `plan` returns `selection`: every part the person selected, in the order picked, each with `id`, `kind`, `name` and `floor`, and says each one in its text. `selected` stays the part picked last. `grid_preview_sync` takes `add` (a shift-click) beside `select` and `pick`. The record `<plan>.preview.json` holds `selection`; a record from before it is read as a selection of one. No new code in the record.
