# 2026-12-01: named flows between rooms, drawn with arrows and kept apart (CMD-99)

## For people

- Clean, dirty, staff, material and other named flows can be drawn through a building by naming
  the rooms and doors they pass (CMD-99). Grid finds the door between two rooms, draws the flow as
  an arrowed line through each room and door in a colour and dash of its own kind, and keys it on
  the drawing ("clean flow", "dirty flow"). `grid check` names every door that flows of different
  kinds pass through, so a clean and a dirty flow sharing a door are found without reading the
  drawing.

## For agents

- New tool `grid_draw_flow`, after `grid_annotate`: `kind` (clean, dirty, staff, material,
  patient, visitor, waste, goods, or a word of your own) and `through` (rooms and doors by id, in
  order, on one floor; the door between two rooms named one after another is found, the first by
  the plan's order when several join them, said so), `name` (its id, `flow-<n>` when left out; the
  same name draws it again) and `remove` (flows taken out by name first). It answers with each
  flow's rooms and doors (`drawn`, `flows`, each `{ name, kind, floor, rooms, doors }`) and the
  doors flows of different kinds pass through (`shared`, each `{ door, flows }`).
- A flow is a route on the drawing whose category is `flow-<kind>`: rooms text writes it as
  `route flow-clean x,y x,y ...`, and `grid_annotate`'s routes of such a category are flows too.
  The plan file gains no field.
- `grid_check`: a new warning, `plan/flows-share-door`, on each door or doorless opening the
  lines of flows of two or more kinds pass through (within the new tolerance `flowAtDoor`,
  0.05 m, of its width on the wall's axis), naming the flows by kind. A change may add it without
  being refused.
- The 2D pictures draw a flow as a part of its own (`data-part="flow"`, `data-flow` its kind) in
  its kind's colour and dash, and a drawing that shows one carries the key.
- The library exports `planFlows`, `sharedFlowDoors`, `flowIssues`, `flowKindOf`,
  `flowCategory`, `flowItems`, `openingAxisSpan` and `FLOW_KINDS` from `@ongrid/floorplan/geometry`.

## Codes

| `plan/flows-share-door` | Flows of different kinds pass through one door | each kind of flow through doors no flow of another kind passes |
