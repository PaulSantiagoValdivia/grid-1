# 2026-12-01: curved and spiral stairs, ladders and escalators, and short goings questioned (LVL-35)

## For people

- A stair can now curve: give it a centre and the angle it turns through (`arc` with `centre` and `sweep`, up to three whole turns), and Grid lays it out as one curved flight with its risers square to its walking line, draws its treads, break line and arrow in plan, cuts each tread in a section, builds each as a wedge in 3D and writes it to IFC as a curved or spiral stair. A spiral no longer has to be written as a run of short straight flights (LVL-35).
- A stair may be a `ladder` or an `escalator` (`kind`): laid out as a stair, joining its floors, a ladder drawn as its stiles and rungs and built of thin rungs in 3D, an escalator drawn between its handrails and standing on its truss in a section and in 3D. Neither is asked about its going (LVL-35).
- A stair whose treads are shallower on its walking line than Grid's own least drawn going (0.15 m, Grid's own size, not a code figure) is questioned: a ladder or an escalator drawn as a stair no longer passes without a word (LVL-35).

## For agents

- The plan file: a stair may state `arc` (`centre`, `sweep` in degrees, counter-clockwise positive, never 0, at most 1080 either way). Its walking line runs from `run`'s first point round the centre by the sweep to its second, so a curved stair's `run` has two points (one place twice for a whole turn). Optional, so every plan reads as before.
- New codes, left out: `stair/arc-ends-apart` (the head is not where the sweep takes the foot; the sentence names where it would be) and `stair/arc-too-tight` (the walking line is less than half the width from the centre). New code, worth a look: `stair/going-short` (the going on the walking line is under `stairGoingLeast`; the sentence names the going and asks whether it is a ladder or an escalator). A stair already in a plan with treads that shallow now carries this warning.
- The plan file: a stair may state `kind`, `ladder` or `escalator` (a stair when unstated). Only a stair is asked about its going. A ladder or an escalator keeps its kind only through the tools and the plan file: rooms text's `stair` line has no kind yet, so a plan written again from its read-back text makes it a stair.
- New tolerances `stairGoingLeast` (0.15 m, Grid's own size, not a code figure), `ladderRung` (0.05 m) and `escalatorTruss` (1 m) in the tolerance table.
- `grid_add_stair` and `grid_change_stair` take `kind` (`stair`, `ladder`, `escalator`); the answer starts `Added ladder <id>` or `Added escalator <id>`, and a change of kind says `a ladder, now a stair`. They take `centre` (`"x,y"`) and `sweep` (degrees, counter-clockwise positive, at most 1080 either way), with `run` as the foot alone (its head is worked out where the sweep takes it; `run` now takes one point for a curved stair) or the foot and head. The answer says the curve: `one curved flight turning <sweep>° counter-clockwise|clockwise going up, round <x,y> at <radius> m`. A change keeps a curved stair curved (a new centre or sweep turns it again from its foot; a `run` of one point moves its foot) unless a room or a walking line of two points or more is given, which drops `arc`. A stair change that leaves a short going is written, with the question in its answer, never refused for it. Rooms text has no line for a curved stair yet: `grid describe --as rooms` writes its foot and head as a walking line, so the floors it joins are read back in Grid's own terms (`raw`) and the arc is not in the text.
- `grid_add_ramp`'s description names a ramp people walk up (a museum's spiral, a ramp down to a garage at its stated slope) beside a car park's, and that a ramp is never a stair of a hundred risers, a stair forced round in chords or a flat room halfway up. Its arguments are as before.

## Codes

| `stair/arc-ends-apart` | {thing} does not end where its curve takes it | a head on the circle where the sweep takes the foot round the centre |
| `stair/arc-too-tight` | {thing} curves tighter than half its width | a walking line at least half the stair's width from the centre |
| `stair/going-short` | {thing} has treads shorter than Grid draws a stair with | treads at least as deep as Grid's own least going on the walking line |
