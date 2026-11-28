# WRT-89: retaining walls, walls with a stated or sloping top, and open cuttings in rooms text

## Outcome

An agent writing rooms text can say three things it could not before, and the drawings and the
take-off read them as what they are:

- A wall holds earth back on one side: `retaining [<room>]` on a wall line. Its
  retained height is worked out from the ground, never typed: from the level of the earth on its
  earth side (the floor of the room there, a raised garden, or else the site's ground at the
  wall's two ends) down to the level on its other side. The take-off lists it with the retaining
  walls by that height, and it is no longer the outside face to render. It does not set its
  storey's height (unless every wall on the floor holds earth), so a 6 m wall holding the hill
  over a top floor is not asked about as a wall taller than its storey.
- A free-standing wall states its top: `height <h> to <h>` gives a top that runs straight from
  one end to the other, and `top <level> [to <level>]` gives the level of its top (in the floors'
  datum) at one end or both, worked out into its height above its floor. The section, the
  elevation, the 3D and the take-off follow the sloping top: the walls of an entrance cutting
  follow the falling street.
- A ramp or a cutting is open to the sky: `open above` on a room line makes it open air, with no
  roof and no slab over it, so the section draws no roof over it and the take-off has no buried
  slab there. Its use is kept.

## Design

- `packages/floorplan/src/types/floorplan.ts`: two optional wall fields, never defaulted
  (version 1), so a plan without them reads exactly as before: `retains` (`left` or `right`: the
  side of the wall, seen from its start to its end, the earth is on) and `heightEnd` (the height
  at its end; `height` is then the height at its start, and its top runs straight between). No
  new convention: an open cutting is C26's outdoor space, unroofed (`outdoor: other`, `roofed:
  false`), which already has no roof and no slab on the lowest level.
- `packages/floorplan/src/geometry/roofs.ts`: `wallTopProfile` gives the top of a wall with a
  `heightEnd` as a straight line from end to end (and the lower of it and a stated roof under
  one), so every reader that already follows a top the roof leaves (section, facade, 3D, IFC,
  take-off, measure, `wallPeak`) follows a sloping one with no change of its own.
- `packages/floorplan/src/geometry/earth.ts`: `planEarth` adds each wall that states `retains`
  as a retaining face, its retained height from the earth side's level to the other side's, held
  to the wall's top, and leaves out the worked-out face of the same wall.
- `packages/floorplan/src/geometry/elevations.ts` (`tallestDrawnWall`) and `levels.ts`
  (`wall/above-storey`): a retaining wall counts like a wall a room's own height raises: only
  when the floor has no other wall.
- `packages/floorplan/src/rooms/compile.ts`: the words `retaining [<room>]`, `height <h> to <h>`,
  `top <level> [to <level>]` on wall lines, and `open above` on a room line;
  the header documents them. The earth side of an outside wall is the outside; between two
  rooms it is the room named, else the one whose floor stands higher, and refused when they
  stand level.
- `packages/floorplan/src/rooms/read.ts`: unchanged; a wall with these fields is written back as a
  raw wall, which loses nothing (words for them in the read-back are left for later).
- `packages/floorplan/src/geometry/section.ts`: an open cutting whose floor is below the ground is
  dug out of the earth, and a wall stating `retains` is marked retaining.
- `packages/cli/src/mcp/roomsGrammar.ts` and `docs/rooms-first.md`: the topic "Earth and wall tops".
- Words in `messages/en.ts` and `es.ts`; docs in `docs/rooms-first.md` and the take-off's page.
- Decisions: the retaining kind is a field beside `kind`, not a new `kind`, so every reader of a
  wall's kind (types' defaults, the IFC, the checks) is unchanged; `top` levels are converted to
  heights when the text is written, since the file states heights.

## Done

- `packages/floorplan/src/rooms/__tests__/retaining.test.ts`: a terrace with its wall holding the
  garden back (earth side, retained height from the garden's floor), a car park's entrance
  cutting open above with walls whose tops fall with the street, a stepped block's tall
  retaining wall with no storey question, `top` levels, and the refusals.
- `packages/floorplan/src/geometry/__tests__`: the sloping profile and the stated retaining face.
- Checks: build, typecheck, lint, vitest on the floorplan and CLI folders touched, scoreboard.
