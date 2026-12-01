# 2026-12-01: volumetric modules, placed, stacked, scheduled and written into the IFC (LVL-33)

## For people

- A plan can hold volumetric modules, boxes made in a factory, each with its own walls, floor and
  ceiling: two side by side keep two walls and the joint between them is a gap, not one thick wall
  and not floor area. `grid_place_modules` places a row of them with a joint, stacked on the
  floors named; `grid_schedule of=modules` gives the module count and the schedule by type with
  each type's gross and net area; the IFC writes each module as one assembly of its parts
  (LVL-33).

## For agents

- New plan fields `moduleTypes` (each `id`, `name`, `width`, `length`, `height`,
  `wallThickness`, `floorThickness`, `ceilingThickness`, `joint`) and `modules` (each `id`,
  `type`, `at`, `turn`, `floor`, `label`), C23 reopened. A plan of modules alone is no longer
  `plan/empty`.
- New tool `grid_place_modules` (73 tools): `group`, `type`, `count`, `x`, `y`, `join`, `joint`,
  `turn`, `floors`, and for a new type its sizes. It answers with `modules`, `group`, `type`,
  `first`, `last` and `total`, and is refused when a module would stand closer than its type's
  joint.
- `grid_schedule of=modules`: `rows` (each type with `width`, `length`, `height`, the three
  thicknesses, `joint`, `count`, `grossEach`, `netEach`, `gross`, `net` and its `floors` with
  their module ids), `floors`, `total`, `leftOut` and `rule`; text or CSV.
- The IFC writes one `IFCELEMENTASSEMBLY` (assembly place `FACTORY`) per module, its floor, four
  walls and ceiling aggregated in it, with a `Grid_Module` property set.
- Seven new codes, below. New tolerances `moduleOverlap` and `moduleJointShort`.

## Codes

| `plan/module-too-large` | A module is too large, or too far out, for Grid to build | a module's place and its type's sizes in metres, within the largest Grid accepts |
| `plan/module-duplicate-id` | A module has an id another part of the plan has too | an id of its own on every module |
| `plan/module-unknown-floor` | A module is on a floor the plan does not have | a floor of the plan |
| `plan/module-unknown-type` | A module is of a type the plan's module types do not hold | a module type of the plan, by its id |
| `plan/module-no-inside` | A module's walls, floor and ceiling leave no room inside it | walls thinner than half the module's width and length, and a floor and ceiling thinner than its height together |
| `plan/modules-overlap` | Two modules overlap, so one of them is misplaced | modules that do not share floor |
| `plan/module-joint-narrow` | Two modules stand closer than the joint their types state | a gap at least as wide as the joint between modules |
