# CMD-69: a room, with the rooms and doors that serve only it, given another use in one call

## Outcome

- An agent asked to turn a room into something else ("make the two studios one lounge") does it
  in one call to `grid_rename_room`: the room's new use, name or type, the neighbours knocked
  into it (`with`), and the rooms that open only into it or into a room knocked in (an ensuite,
  a walk-in store) either kept as they are, given a use of their own (`ensuite_use`) or knocked
  in too (`ensuites merge`).
- Nothing is left over in silence. A door of a room knocked in that joins the converted room to
  a room (or the outside) it already has a door to is taken out (`doors keep` keeps them), so a
  merged lounge has one door onto the corridor, not two. A fixture (toilet, basin, shower, bath,
  kitchen run) that stood in a room knocked in of another use is taken out with it (`items keep`
  keeps it), and what stays is named as `items` already names it.
- A use change names the rooms that serve only the room even when nothing else is asked, with
  the call that changes them, so an ensuite opening into a lounge is never still counted as a
  bedroom's bathroom without the answer saying so.
- The answer gives the beds, the bathrooms, the beds per bathroom and the net floor per bed of
  the plan before and after, as lines and as `converted.figures`.
- The plan file is changed only through the one write every edit makes (`writeChange`): the
  loaded, cached plan is never changed in place, and a step that cannot be made refuses the whole
  call with nothing written.

## Design

- A new tool would be a 72nd: the count and the edit group's list are held to ceilings, and
  this is a change of use, which `grid_rename_room` already is. So the convert is
  `grid_rename_room`'s, with new arguments `with`, `ensuites`, `ensuite_use`, `doors` and
  `type`; the existing ones keep their meaning. Decided here, not asked.
- `packages/cli/src/edit/sequence.ts`: two patches one after another as one patch
  (`thenPatch`), each worked out on the plan as the one before leaves it. A part the first
  adds and the second changes or takes out is changed in the first's record; changes to one
  part are merged, the later winning; `roomsBecome` is followed through both. A patch with
  parts only one change writes (`parts`, `lists`, the library, patterns, `whole`) is not
  sequenced: a programming error, never an answer.
- `packages/cli/src/edit/convert.ts`: the steps, each the existing edit on the plan as the step
  before leaves it: `mergeRooms` for each room in `with`, then for each ensuite with
  `ensuites merge`; `renameRoom` for the name and use (its checks lines kept); the type fact as
  the merge writes it (`type`, or the room's own fact ending in "type"); the ensuites' own use;
  the extra doors and the orphan fixtures taken out; `withStanding` naming what stands in the
  room. An ensuite is a room, not a zone, on the same floor, used as a bathroom, toilet, storage
  or utility room, whose every door and doorless opening joins it to the converted room or a
  room knocked in (a window is not a way in). A hall's bedrooms are never swept in, as their use
  is none of these.
- Figures: beds as `planBeds` counts them (ARE-83), bathrooms the rooms and zones used as
  bathrooms, the net as `planAreas` gives it. Grid's own count, citing no document.
- Words: every new sentence is a key of `packages/floorplan/src/messages/en.ts` and `es.ts`
  (`edit.convert.*`); the tool's own help stays in `mcp/editTools.ts`, counted in
  `ownWords.test.ts`. No new message code, convention or tolerance.
- Not in this slice: zones (converting a zone, or knocking rooms in as zones), several floors,
  and finishes that differ between the room and a room knocked in, which the merge refuses as
  it does today.

## Done

- `packages/cli/src/edit/__tests__/convert.test.ts`: two studios, each with an ensuite, on a
  corridor, made one lounge: one room, one door onto the corridor, the ensuites taken in with
  their fixtures out or kept with a use of their own, no new drawing problem (no wall listed
  twice), and the beds and bathrooms before and after; a plain use change names the ensuite;
  `doors keep` and `items keep` keep what they say; a refusal writes nothing.
- `packages/cli/src/edit/__tests__/sequence.test.ts`: two patches in sequence give the file the
  second would give after the first.
- The tool's tests, `ownWords.test.ts`, the message files' tests, typecheck, lint, build and the
  scoreboard (not written).
