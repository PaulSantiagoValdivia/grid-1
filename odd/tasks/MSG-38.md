# MSG-38: an edit re-checks only what it touched

## Outcome

An agent changing a large plan (a thousand rooms and more, or fifty floors) through the tool
server, or a person through `grid edit`, gets the same answer as today, word for word and figure
for figure, but the change no longer works the whole building out again several times over:

- The plan after the change is worked out once, and every part of the answer (the drawing's new
  problems, the counts to look at, the area verdict, the brief, the taped lengths) reads that one
  working out.
- What is worked out for one floor is kept with that floor's parts, as the spaces of a floor
  already are (CNT-25): a floor the change did not touch keeps what was worked out for it before
  the change, so only the floors the change touched are worked out again. A rename touches one
  room, so only that room's floor is.
- The plan before the change is not checked again when the last change already checked it: the
  record the last change worked out for the file it wrote is kept by that file's content and
  answered when the next change reads the same content.
- Nothing kept ever changes an answer: a test runs many changes on several plans and holds each
  kept answer to the answer worked out afresh from a copy of the plan that shares nothing.

## Design

- `packages/cli/src/mcp/writeTools.ts` (`writeChangeHeld`): the plan after the change is a new
  object made by the change, never a plan that was read and kept; it is frozen
  (`deepFreeze`) once worked out, so `validatePlan`, `indexPlan`, the floor slices and the survey
  keep their answers with it (CMD-51's `keptFor`) for the rest of the call. The plan as read is
  never changed in place.
- Per floor, by its parts (the CNT-25 pattern, `spaces.ts`'s `keptSpaces`): the heaviest
  per-floor work a change repeats on floors it did not touch is kept against the floor's own parts
  (the very same wall and room objects, which a change leaves untouched outside what it changes),
  and worked out again when any of them is not the same object. Which works are kept is decided by
  measuring a rename and a stretch on a fifty-floor tower; each one kept says what it is keyed on.
- Lookups that walk every wall once for each floor (the floor's walls, whether any wall rises
  through floors, the ids that name two walls) are worked out once per plan instead.
- `packages/cli/src/edit/checked.ts` (new): the inspection record (`inspectPlan`) of the last few
  plan files a change wrote, kept by the file's text and the options it was read with, so the next
  change's "before" is answered from it. Pure apart from its small store; a test empties it.
- No new tolerance, no new message code, no new convention in `types/floorplan.ts`. Rooms text
  (`packages/floorplan/src/rooms`) is not touched.
- Decision: the answer is never approximated. Where a check cannot be shown to read only one
  floor, it is still run on the whole plan; this change makes it run once instead of several
  times, and leaves splitting it by floor for later.

## Done

- `packages/cli/src/edit/__tests__/incremental.test.ts`: on several plans (the lab's flats, a
  stacked tower, a plan with phases, a fit-out) and many edits (renames, stretches, a room added,
  doors changed, items placed), each edit's answer, text and data, is the same with every kept
  answer as with every store emptied and the plan read afresh; and the plan after each change
  checked with what is kept equals the same plan checked from a copy that shares nothing.
- A timing test on a fifty-floor tower of over a thousand rooms prints the time of a rename and of
  a one-floor change, with a generous guard, as the picture timing tests do.
- `npm run typecheck`, `npm run lint`, the test folders of the packages touched,
  `packages/cli/src/__tests__`, the tolerances test and `npm run scoreboard` (no count worse).
