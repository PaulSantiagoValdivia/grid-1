# CNT-63: the items standing in a room a merge, split or change of use changes

## Outcome

An agent that knocks two furnished offices into a meeting room, splits a furnished room, or gives
a furnished room another use is told what stands in the rooms the change makes, and can deal
with it in the same call, so it never has to work round it:

- `grid_merge_rooms`, `grid_split_room` and `grid_rename_room` (when the use changes) name the
  fixtures and furniture standing in each room the change makes, counted by kind
  ("8 × desk and 8 × chair stand in Meeting 8"), with the call that takes them out. A rename that
  only changes the name or a finish says nothing of them.
- `items` on each of those calls says what becomes of them: `keep` (the default: they stay
  where they stand, and the answer asks), `remove` (taken out with the change), and on a split
  `move` (an item the new wall runs through is set on the side of the wall its middle is on,
  its footprint clear of the wall's face). `item_kinds` limits the choice to some kinds (the
  desks, not the storage); the rest are kept.
- A split always names the items the new wall runs through, so a wall is never drawn through a
  desk in silence.
- Each answer carries `standing` as data: per room, its id and name, the ids standing in it and
  what became of them (`kept`, `removed`, `moved`).

## Design

- `packages/cli/src/edit/standing.ts` (new): which items stand in which room of a plan
  (`itemRoom` over `roomShapes`, as the fit checks read it), and `withStanding`, which takes a
  room edit's patch and the plan after it, finds the items in the rooms the change makes, and
  adds the lines, the items taken out (`removeItems`) or moved (`items`) and `extra.standing`.
  One place for all three edits, so the wording and the choice are the same in each.
- `merge.ts`, `split.ts`, `rename.ts`: take `items` and `itemKinds` in their requests and hand
  the patch to `withStanding`. The rooms read are those in the plan after the change (read with
  `planAfter`), so a merged room holds what stood in either room, and each part of a split what
  stands on its side. A split's `move` is worked out there: the new wall is square to the
  drawing (the tool splits rectangles only), so each item's footprint is pushed across by the
  depth it runs into the wall.
- `mcp/editTools.ts`: `items` and `item_kinds` on the three tools, their descriptions saying
  when to use them, and `standing` in their output schemas. `grid edit` takes them from the
  tools' own arguments.
- The sentences are in the message files (`edit.standing.*` in `en.ts` and `es.ts`), said with
  `say`, so no English sentence is added to the edit code.
- Decision: the default is `keep`, said in the answer, not a refusal. A refusal would break every
  merge of furnished rooms that should keep them (a living room with its sofa); the line asks the
  question with the call that answers it. Counts are written "8 × desk", a form every language
  reads without a plural of each kind's word.
- No new field in the plan, no new convention, no new message code.

## Done

- `packages/cli/src/edit/__tests__/standing.test.ts`: two furnished offices merged as a meeting
  room name their desks and keep them; with `items remove` they are gone; with `item_kinds` only
  those kinds go; a split names the item its new wall runs through, and with `move` it ends
  clear of the wall on the side of its middle; a use change names the items and a plain rename
  does not; each answer's `standing` lists the ids.
- A test through the tool server: `grid_merge_rooms` with `items remove` writes a plan with no
  desks, and its answer's data passes the output schema.
- Checks: typecheck, lint, build, the edit, mcp, command and sheet test folders, the own-words
  and messages tests, and the scoreboard the same as the stored figures.
