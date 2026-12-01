# WRT-95: units inside units, and a group of rooms placed mirrored

## Outcome

An agent writing a building of repeated households (a care home, student housing, a nursery of
group rooms) writes the bedroom once, the household once as a unit that repeats the bedroom, and
places the household four times, mirrored where it faces the other way. Four households of fifteen
bedrooms is about thirty lines of rooms text, never a script that prints five hundred.

```
walls outside 0.3 inside 0.1 height 2.7
unit bed
  room r "Bedroom {n}" bedroom 3 x 4 at 0,0
  room s "Shower {n}" bathroom 3 x 1.6 north of r
  door d between r and s, centred, 0.7 wide
  door e between r and hall, centred, 0.9 wide
end
unit household flat "Household" "Household {n}"
  room hall "Hall {n}" corridor 24.6 x 2 at 0,0
  repeat bed 8 east as A north of hall mirror north-south
  repeat bed 7 east as B south of hall
  room day "Day room {n}" living * x 5.7 east of B7 until near ...
end
place household as 1 at 0,0
place household as 2 east of 1 mirror east-west
```

- A unit may hold `place` and `repeat` lines of other units, as a floor does: units inside
  units, to any depth a text writes, each written in its own frame.
- The ids stay the same on every writing and never clash: a room of a unit placed inside a unit
  takes both labels, the inner first (`r-A1-1`, the bedroom of the first bed of household 1);
  the inner placement's label is `A1-1` and may be named on the floor after the household is
  placed (`north of A1-1`).
- Inside the unit, its own lines name the inner placements by the label they wrote (`east of A8`)
  and their rooms by the id they have when placed alone (`r-A1`). The inner unit's lines may name
  the rooms of the unit around it by the id written there (`door e between r and hall`): each is
  read as that unit's room in that placement.
- A unit placed mirrored mirrors everything in it, the units inside too: a row inside runs the
  other way, lines up on the other side, an inner `at x,y` is mirrored in the unit's frame, and an
  inner placement written `mirror` is mirrored again (two mirrors the same way cancel).
- A flat type may hold units that are not flat types: the flat holds all their rooms.
- Refused, each with a sentence that says what to write instead (`rooms/syntax`): a unit that
  places itself, directly or through another; a unit with floors placed inside a unit; a flat
  type inside a flat type; `turn` and a repeat round an arc inside a unit (turn the outer unit
  instead); and one line that places more units than a repeat may (`REPEAT_MAX`), counting the
  units inside.
- The refusal of any other line in a unit names `place` and `repeat` among what a unit may hold.

## Design

- `packages/floorplan/src/rooms/compile.ts` only, with the words in `messages/en.ts` and the draft
  `messages/es.ts` (same keys), the grammar topic in `packages/cli/src/mcp/roomsGrammar.ts` and
  `docs/rooms-first.md` word for word, and the ownWords count.
- `placeUnit` reads `place` and `repeat` lines in a unit's body through `stPlace` and `stRepeat`,
  given a nest: the outer placement's working rooms (`PlaceCtx`), its label, its rename and the
  chain of units placing. The inner placement is worked out in the outer unit's frame exactly as a
  placement on a floor is (`lookup` finds the outer unit's rooms and inner labels in `PlaceCtx`),
  and its rooms are added to the outer unit's rooms, so the outer unit is moved, mirrored and
  turned as one with them, and a flat type holds them.
- Ids: `expand` also returns the placement's rename: a word that is one of the unit's room ids,
  an inner placement's label, or ends in `-<inner label>` takes `-<label>`; any other word goes to
  the rename of the unit around it. The inner unit is expanded with the full label (`A1-1`) and
  its words that are not its own go through the outer rename, so `hall` reads `hall-1`.
- Mirror: `expand` already flips the side words of every line; for `place`/`repeat` lines it also
  writes the default `align` before flipping and turns a `shift` across a mirrored side, as it does
  for room lines. The inner unit's own mirror is the line's mirror crossed with the outer one;
  an inner `at x,y` is mirrored in the outer unit's frame as a room's is.
- Labels of inner placements go into the outer placement's labels, and at the top into the
  floor's (`fl.inst`), so lines after the placement may name them.
- Not done: inner `turn`, inner rows round an arc, inner units with floors (refused, said). The
  read-back (`read.ts`) writes a plan as rooms and units as before; it does not find nesting.

## Done

- `packages/floorplan/src/rooms/__tests__/nestedUnits.test.ts`: four households of eight and
  seven bedrooms written in about thirty lines give 60 bedrooms and 4 flats; the ids are as said;
  mirrored households are the mirror image of the first (boxes checked); an inner unit naming the
  outer's hall gets its door on that hall's wall; an outer line names an inner label; a household
  on a two-storey unit works; each refusal names what to write; the old refusal wording lists
  `place` and `repeat`.
- The units, unitFloors, repeat, turnedWings and rooms tests still pass; the grammar test writes
  the new topic's example with no problem and finds it in `docs/rooms-first.md`.
- Typecheck, lint, build and scoreboard (no figure moves expected) at the end.
