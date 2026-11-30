# WRT-94: a unit that holds several floors and its stair, and a home that spans them

## Outcome

An agent writing a row of townhouses (or any home on two or more storeys) writes each house once,
as one unit with all its storeys and the stair through them, and places it or repeats it on the
lowest floor:

```
unit th flat "Townhouse" "House {n}" floors 2
  room living "Living {n}" living 4.5 x 5 at 0,0
  room stair "Stair {n}" stair 1 x 4 north of living align west through 2
  room kitchen "Kitchen {n}" kitchen 3.5 x 4 east of stair
  door d-in in living south, centred, 0.9 wide
storey 2
  room landing "Landing {n}" corridor 1.2 x 4 east of stair
  room bed1 "Bedroom {n}" bedroom 4.5 x 5 at 0,0
  door d-bed between landing and bed1, centred, 0.8 wide
end
floor ground level 0
repeat th 4 east as 1 at 0,0
floor first level 1
```

- `floors <n>` on a unit line (2 to the most floors a unit may hold) makes the unit a home on n
  storeys. Its lines up to the first `storey 2` are its lowest storey; `storey <k>` starts the
  k-th, in order. Each storey is written in the unit's own frame, so a room of storey 2 written
  `at 0,0` stands over the one of storey 1 written `at 0,0`.
- `through <k>` or `through top` on a room line of a unit with floors stands the room on every
  storey of the unit from its own up to the k-th (or the top one), in the same place: the house's
  stair. The storeys above name it as one of their own rooms (`east of stair`). In a unit with no
  floors `through` is still refused, with how to write a unit that has floors.
- A placement (`place`, `repeat`) on a floor puts the lowest storey there and each next storey on
  the next floor written after it, moved by exactly what moved the lowest one. A row of houses
  therefore has one pitch on every storey: the party walls on the upper floor are the walls the
  ground floor has, never thinner or drifting.
- A unit with floors that is a flat type makes one flat per placement whose rooms are the rooms of
  all its storeys (its stair on each floor too), so the flat schedule counts every bedroom and the
  whole area, floor by floor.
- On the upper floor the placement's label names the storey's rooms, as it does below
  (`north of 1`), and the floor's own lines are placed after them.
- Refused, each with a sentence that says what to write: a `storey` line in a unit with no
  floors, a storey out of order or past the unit's floors, a storey with no rooms, `through` past
  the top storey or not above its own, a placement whose storeys run past the last floor written
  (`rooms/unknown-floor`), a floor that both takes a unit's storeys and copies a floor, and, for
  now, a turned placement or a repeat round an arc of a unit with floors.

## Design

- All in `packages/floorplan/src/rooms/compile.ts` (the rooms-text compiler), with the words in
  `messages/en.ts` and the draft `messages/es.ts` (the same keys in every language file).
- `Unit` gains `floors` and each body line its storey; the unit line reads `floors <n>`, the body
  reader reads `storey <k>` lines. `expand` takes the storey to expand.
- `PlaceCtx` gains the storey being placed, the unit's floors and the rooms the storey says rise
  (`through <k>|top`), so `readRoom` accepts `through` there and nowhere else in a unit.
- `placeUnit` places the lowest storey as today, then queues the next storey: the unit, label,
  settings, mirror, the move (dx, dy) and the rising rooms in the unit's frame. The queue is read
  when the next floor starts (`stFloor`, after the rooms rising through it): the storey is
  expanded on that floor, as the floor it is, so its sizes, gaps, wall lines and dividing lines are
  that floor's; the rising rooms are seeded in the unit's frame (marked risen from the floor
  below, as a room written with `through` is), the storey's rooms placed against them, and all
  moved by the same (dx, dy). It registers the label on that floor and adds the rooms to the
  placement's flat. A storey with more above it queues the next. Placing at the time the floor
  starts, not when the unit is placed, keeps every floor's rooms worked out on their own floor.
- `emitFlats` writes a flat's rooms from every floor it spans, each with its floor's id in front
  when the id is written on an earlier floor too (the stair), as every room's id is.
- Why written order and not levels: `through <floor>` already counts the floors written after a
  room's own; a storey counts the same way, so a house and a core written beside it agree.
- The pitch of a row is the lowest storey's footprint; an upper storey wider than it is not
  checked here (left for later).
- No new tolerance, no new convention, no new message code (`rooms/syntax`, `rooms/unknown-floor`
  and `rooms/unknown-room` already exist).

## Done

- `packages/floorplan/src/rooms/__tests__/unitFloors.test.ts`: a townhouse unit of two storeys
  repeated four times east: every upper room stands over its house, the party walls on the upper
  floor are as thick as on the ground floor and in the same places, the stair stands on both
  floors, each flat lists the rooms of both floors (bedrooms counted), the label names the upper
  storey; mirrored placement; `through top`; every refusal above.
- The rooms folder's tests, `ownWords`, `tolerances` and the contract test; typecheck, lint,
  build and the scoreboard (no count moves).
- `docs/rooms-first.md` (the repeats section and the grammar) and `changes/WRT-94.md`.
