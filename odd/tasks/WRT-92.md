# WRT-92: turned wings written square in their own frame, and clean walls between angled rooms

## Outcome

An agent writing a building whose wings are not square to the drawing writes each wing square,
as a unit, and turns it, instead of working out the corners in a script:

- `place <unit> as <label> <where> ... turn <deg> [clockwise] [about x,y]` places the unit as the
  line says and then turns it, counter-clockwise on the drawing (as `copy ... turn` reads its
  degrees), about the point given, else about the south-west corner of the unit as placed (the
  point `at x,y` names). `place ... turn 10` is written, not refused.
- The unit's own lines name its sides in the unit's frame: `window w1 in c1 south` in a unit
  turned 30 degrees goes in the side that was south before the turn, as do a distance measured
  `from west`, `hinged` words, `wall c1 south ...` and `wall between ... <side>` lines, and the
  unit's `open <side>`. Lines outside the unit name the turned rooms' sides as they face on the
  drawing (`se`, `sw`, `ne`, `nw` or a compass word), as they name any angled side.
- `repeat <unit> <n> along arc radius <r> as <first label> [about x,y] [from <deg>] [every <deg>
  [clockwise]] [gap <t>] [mirror ...] [settings]` places n units round a circle: the middle of each
  unit's south side on the circle, its south side facing the centre; the first at `from` degrees
  (east is 0, counter-clockwise; 90, north of the centre and upright, unless written), each next
  `every` degrees on, else as far on as the unit's width and the gap take as a chord. A crescent
  of houses or modules is one line, never staggered boxes.
- The answer says each turned placement once: the unit, the turn, the point and which way the
  unit's south side faces on the drawing.
- Two polygon rooms written at an angle with their corners rounded to the centimetre or the
  millimetre (an agent's own trigonometry) get the wall thickness the text states between them,
  not the few millimetres off it the rounding leaves (`0.1998 m` for a 0.2 m inside wall), and no
  `rooms/wall-from-gap` warning for that rounding.

## Design

- `packages/floorplan/src/rooms/compile.ts`:
  - `readPlace` reads `turn <deg> [clockwise|cw|counter-clockwise|ccw]` and `about x,y` into the
    unit's place (`UnitPlace.turn`).
  - `placeUnit` turns the unit after it is moved into place: each room's corners and curve
    centres with `turnPoint` (`floorCopies.ts`), its box worked out again, its drawn box and
    margins dropped (a turned room is placed by its inside faces, as a turned floor copy's are);
    the unit's pending door, window and opening lines through `turnedOpeningWords`; the wall
    lines the unit added (`betweenSide`, `extover`) and its rooms' `openSides` through
    `turnedSides`/`turnedSide`. Nothing else changes: the walls are worked out from the turned
    rooms by `derive`, which already pairs faces at any angle, exactly parallel here because the
    corners are never rounded before the walls are found.
  - `stRepeat` hands `repeat <unit> <n> along arc ...` to a new `stRepeatArc`, which works out
    each unit's point, turn and label and places each with `placeUnit`.
  - `derive`: between two faces that are not square to the drawing (or a little out of parallel),
    a gap within `roomsFaceSkew` of a thickness the text states (the inside or outside rule, a
    wall line's, a `walltype`'s) is that thickness. The tolerance's own words already say what it
    is for: corners written to the centimetre on an angled side leave a few millimetres. Its
    description in `geometry/tolerances.ts` and `docs/tolerances.md` says it decides this too. No
    new tolerance.
- `packages/floorplan/src/rooms/floorCopies.ts`: `turnedSide` and friends are used as they are; a
  small helper to read a turn's degrees and way is shared if it fits there.
- Words: the answer line and the new refusals in `messages/en.ts` (and `es.ts`), no English
  sentence added elsewhere.
- Docs: `docs/rooms-first.md` (the place and repeat forms), the compile.ts header grammar.
- Not in this change: rooms placed beside a turned unit by `<side> of` (they go by its square box,
  as today); `grid edit` along a turned room's own sides; a `frame` line or a `wing` block outside
  units; `roofs.ts` (not touched).
- No new convention in `types/floorplan.ts`, no new message code (refusals are `rooms/syntax`).

## Done

- `packages/floorplan/src/rooms/__tests__/turnedWings.test.ts` (new), failing before the change:
  - the same classroom wing (three classrooms, a corridor along them, doors and windows written in
    the unit's frame) placed at 0, 10, 29, 30, 45 and 90 degrees: written with no problem and no
    warning, the same number of walls and the same thicknesses at every angle, each room's area
    as unturned, each door between the same rooms and each window in the side the unit named;
  - the default pivot (the `at` point) and a stated `about`; `clockwise`;
  - a corner cut-out (`inside <room> corner`) in a turned unit, written at 29 degrees;
  - `repeat ... along arc radius`: the units' places and turns, the default step leaving the gap
    at the front, a stated `every`, labels counting up; refusals for a radius too small for the
    unit and for a sweep past a whole turn;
  - polygon rooms turned by a script and rounded to the centimetre and the millimetre: the stated
    inside thickness between them, and no `rooms/wall-from-gap`.
  - a turned plan read back (`read.ts`) and written again loses nothing.
- Existing folders: `packages/floorplan/src/rooms/__tests__`, `packages/floorplan/src/geometry/__tests__/tolerances.test.ts`,
  `packages/cli/src/__tests__/ownWords.test.ts`.
- Checks: typecheck, lint, build, the scoreboard not worse.
