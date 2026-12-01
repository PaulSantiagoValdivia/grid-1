# CMD-99: named flows between rooms, drawn with arrows and kept apart

## Outcome

An agent asked for a clean, dirty, staff or material flow through a building (a cleanroom's
gowning sequence, a fire station's dirty kit back from a call) names the rooms and doors it runs
through, and Grid draws it: an arrowed line from room to room through each door, in a line of its
own for its kind (a colour and a dash per kind), keyed on the drawing as "Clean flow",
"Dirty flow" and so on. `grid check` names every door that flows of two different kinds pass
through, so a clean flow and a dirty flow that share a door are found without reading the
drawing. The flows are on the plan itself, so every view, the sheet, the DXF and rooms text carry
them with no new schema field.

## Design

- A flow is a route on the drawing (SHT-22's arrowed sketch line) whose category is
  `flow-<kind>`: `route flow-clean 1,2 3,2 ...` in rooms text, or `grid_annotate`'s route. Its id
  is its name. No schema field and no new convention: the plan already holds routes, and every
  drawing, export and the rooms text read-back carry them as they are.
- `packages/floorplan/src/geometry/flows.ts`, pure and on its own:
  - `flowKindOf(category)`: the kind of a flow's category, or null for any other sketch item.
  - `planFlows(plan)`: each flow with its kind, floor, line without its head (`routeShaft`),
    the doors and doorless openings it passes through (its line crossing the opening's width on
    its wall's axis, within the new tolerance `flowAtDoor`) and the rooms its points stand in.
  - `sharedFlowDoors(flows)` and `flowIssues(plan)`: one warning, `plan/flows-share-door`, per
    door that flows of two or more kinds pass through, naming the door and the flows by kind.
    `validatePlan` calls it after the other parts' checks: one line there.
- `packages/cli/src/edit/flows.ts` and `packages/cli/src/mcp/flowTool.ts`: `grid_draw_flow`
  draws flows from their steps, rooms and doors by id, on one floor: a door between two rooms
  named one after another is found when not named (the one joining them; several, the first by
  the plan's order, said so), each room is passed at the point farthest from its walls and each
  door at its middle, and the line gets its arrowhead. It replaces a flow of the same name, takes
  flows out by name, and answers with each flow's rooms and doors and the doors shared by flows
  of different kinds. It is a change of the drawing only, registered after `grid_annotate`.
- The viewer (`picture/writing.ts`) draws a flow in its kind's colour and dash, a little heavier
  than a sketch line, and keys it by its kind; the core says what is a flow, the viewer only
  picks the look.
- Words: `issue.plan/flows-share-door` and its `line.` entries, the key's `drawing.key.flow` and
  the tool's sentences, in `en.ts` and `es.ts`; the code in `catalogue.ts`; the tolerance in
  `tolerances.ts` and `docs/tolerances.md`; the tool in `docs/tool-server.md`; flows in
  `docs/plan-file.md`; the fragment `changes/CMD-99.md`.

## Done

- `geometry/__tests__/flows.test.ts`: a flow's kind is read from its category; its doors and
  rooms are found; a clean and a dirty flow through one door give one `plan/flows-share-door`
  naming both, and two clean flows through it give none; a plain route gives none.
- `cli/src/mcp/__tests__/flowTool.test.ts`: a flow drawn from rooms finds the door between them,
  is written as a route with its arrowhead and category, is replaced by name and taken out; a
  shared door is said; a room on another floor, an unknown id and a door not on the room refuse
  the call with nothing written.
- The viewer's test: a flow is drawn in its kind's style and keyed.
- vitest on the touched folders, `ownWords`, `tolerances`, the tool list and the contract test;
  type check, lint, build and the scoreboard.
