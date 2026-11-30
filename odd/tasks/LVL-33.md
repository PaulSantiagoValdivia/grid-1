# LVL-33: a volumetric module, a factory-made box placed, stacked, scheduled and exported

## Outcome

An agent drawing a modular building (a school, a block of flats or a tiny house made of
factory-made boxes) places each box as one part, a module, instead of drawing it as rooms whose
walls Grid then merges with the neighbour's:

- A plan MAY hold `moduleTypes`, each a box made in a factory: its outside `width` and `length`,
  its `height` from the underside of its floor to the top of its ceiling, the thickness of its own
  walls, floor and ceiling, and the `joint` it keeps from the next module. A plan MAY hold
  `modules`, each one box of a type, placed by its middle (`at`), turned (`turn`) and standing on
  a floor (C5). A module above another stands on the floor above it: modules stack by floor.
- Two modules side by side keep two walls, each its own, and the joint between them is a gap:
  never one thick wall and never floor area. A module's gross area is its outside footprint and
  its net area the floor inside its own walls.
- `grid_place_modules` places a row of modules of a type with the joint between them, on one
  floor or stacked on several, and states the type when it is new.
- `grid_schedule of=modules` gives the module count and the module schedule by type: each type
  with its size, its count, its gross and net area each and in all, and its modules by floor;
  the count on each floor; and the totals. Two agents asking the same plan get the same count.
- The checks say when two modules on a floor overlap and when two stand closer than the joint
  their types state; a module whose type is not in the plan, whose floor is not, or whose walls
  leave no floor inside is left out and said.
- The IFC export writes each module as an assembly (`IfcElementAssembly`) holding its four
  walls, its floor and its ceiling, so a supplier's tool counts modules, not walls.

## Design

- No new convention number: the brief gives none and says to ask for one rather than take one.
  The module reopens C23 ("a plan that is part of a larger building"), as LVL-23 reopened it for a
  building's pad, since a module is a part a building is made of. Named for a person to decide.
- `packages/floorplan/src/types/floorplan.ts`: `ModuleTypeSchema` and `ModuleSchema`, the two
  optional lists, refused when a module names no type the plan holds (as a flat names its type).
  Every new figure is the person's: no default distance, so no new tolerance.
- `packages/floorplan/src/geometry/modules.ts` (new, pure): a module's type, outside footprint,
  inside footprint, its six parts (four walls, floor, ceiling) with their levels, gross and net
  area, the faults that leave a module out, the issues (overlap, joint narrower than stated) and
  the schedule by type and floor. Read by every other piece, so the figures are worked out once.
- The issues go through the drawing's checks as the parking bays' do (`validate.ts`), with their
  codes in `packages/rules/src/result/catalogue.ts` and the fragment.
- `packages/cli/src/quantities/modules.ts` (new): the schedule as text, CSV and data;
  `grid_schedule` takes `of=modules` (`readTools.ts`).
- `packages/cli/src/edit/modules.ts` and `packages/cli/src/mcp/moduleTools.ts` (new): the
  placing, registered in `serveTools.ts` and nothing more there.
- `packages/floorplan/src/geometry/export/ifc.ts`: `writeModules`, one `IfcElementAssembly` per
  module with its parts, contained in its storey; a plan with no modules writes the same file.
- `packages/cli/src/sheet/coverage.ts`: the two new lists placed.
- Not touched: the rooms text (`packages/floorplan/src/rooms`), owned by another branch. Rooms
  text reading a plan back names the modules as what it does not hold, as it does any list it
  has no line for. A `module` line is left for that branch.
- Words in `messages/en.ts` only; `docs/plan-file.md` and `docs/tool-server.md` say what is new.

## Done

- `geometry/__tests__/modules.test.ts`: footprints, gross and net, two modules side by side
  keep two walls and no merged wall, the joint is no area, overlap and joint issues, faults.
- Schema tests: a module naming an unknown type is refused; a plan with none reads as before.
- `quantities/__tests__/modules.test.ts` and a `grid_schedule of=modules` call: count, schedule
  by type, per floor, totals.
- `edit` and tool tests for `grid_place_modules`: a row with a joint, stacked on two floors.
- IFC test: one `IFCELEMENTASSEMBLY` per module holding six parts; no modules, no assembly.
- At the end: typecheck, lint, build, scoreboard, and vitest on the changed folders and the
  own-words, tolerances and contract tests.
