# CMD-91: one change over many parts, and a floor added on top of a plan

## Outcome

An agent asked to change many rooms or openings at once makes the change in one call, not one
call per part:

- `grid_change_rooms` picks rooms as `grid_find` picks them (ids in `rooms`, `floor`, `where`)
  and, in one change, knocks them into one (`merge`), splits each (`split_side`, `split_size`),
  moves one side of each (`side`, `by`), gives each a new use or name (`use`, `name`, `#` in the
  name counted in turn) and numbers them in turn from a first number (`number_from`,
  `number_step`), in the order asked (`order`: as found, or west to east, north to south and
  back). "Make the twelve 3 x 3 booths 3 x 4", "number the offices 101 to 112 from the west",
  "every store room on level 2 becomes a plant room" are one call each.
- `grid_change_opening` takes a list of openings (`openings`) or picks them as `grid_find` does
  (`floor`, `where`), and gives each the same change: "every gate door is 1.2 m and a double
  door" is one call, not twelve.
- A change's answer lists the brief's lines the change moved and every line missed, and counts
  in one line the rest, met or open as they were. The data keeps every line. (Decided: a missed
  line stays listed after every change, as the brief's own tests hold it, so a missed wish is
  never out of sight; the met lines are what repeated.)
- `grid_add_storey` adds a floor on top of a plan with no building record too, laid out like
  one of its floors (`like`), so "add a floor like the first floor" works on any plan.

Each of these is written once, checked once and undone once (`grid_undo`), as every change is.

## Design

- `packages/cli/src/edit/batch.ts` (new): the changes over many parts, each worked out on the
  plan as the step before leaves it (`planAfter`) and made one patch by `thenPatch`
  (`sequence.ts`, CMD-69), so the file is written once by `writeChange`. The picking is the
  query's own (`askPlan`, `select`), as `grid_set_facts` picks. Order: the shape first (merge,
  else split, else side), then use and name, then the numbers. Merge takes each picked room into
  the first in turn, the next one that touches the room so far, and refuses by name a room that
  touches none. A split's new room gets an id made from the room's (`<room>-2`). Numbers are
  counted up in their last run of digits, keeping its width ("G.01", "G.02"); a number another
  room has is refused before anything is written.
- `packages/cli/src/mcp/batchTool.ts` (new): the tool `grid_change_rooms`, registered after
  `grid_set_finishes` (another tool over many rooms) in `serveTools.ts`, its registration only.
- `grid_change_opening` (`mcp/writeTools.ts`): `opening` is no longer required; `openings` and
  `floor`/`where` pick many, and `changeOpenings` in `batch.ts` gives each the same change in
  turn. Moving to another room's side (`room`, `side`) stays one opening's.
- Brief lines (`brief/answer.ts`): `briefAnswer` takes the plan before; `writeChange` passes it.
  A line is unchanged when its wish, place and text are the same before and after. The answer
  lists the others and one line for the rest. `grid write`, `grid_write_rooms` written whole and
  the options sheet pass no plan before and list every line, as now.
- `addStorey` (`edit/buildingEdits.ts`): `building` optional. With no building record in the
  plan, every floor is the building's; a plan whose floors are only implied (no `floors` list)
  gets a record for each, so the new floor stacks on them. A plan with buildings still names one.
- Decided: one new tool rather than five tools each taking a list, so the many-room change has
  one place and the edit tools' files are not reshaped. Grid's words for the new answers go in
  the message files (`en.ts`, `es.ts`).
- No new convention in `types/floorplan.ts`, no new message code, no tolerance.

## Done

- `packages/cli/src/edit/__tests__/batch.test.ts`: twelve booths in a row given a new size
  (side moved), a new use and numbers in turn from west to east, in one file write; two rooms
  merged and three split in one call; a number taken refused with nothing written; three doors
  changed by a list and by a where condition in one call; `grid_undo` putting the whole batch
  back in one step.
- `packages/cli/src/brief/__tests__/unchanged.test.ts`: a change that moves one brief line lists
  that line only and counts the others.
- `packages/cli/src/edit/__tests__/addFloor.test.ts` (or the building edits' tests): a floor
  added on top of a plan with no building record, its rooms copied with new ids, the implied
  floor kept.
- `packages/cli/src/mcp/__tests__/tools.test.ts` with the new tool in the order.
- ownWords and the contract test; typecheck, lint, build, scoreboard.
