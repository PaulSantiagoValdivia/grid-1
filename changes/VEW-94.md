# 2026-11-29: the outer dimension chain from one line, rooms set back in a second chain (VEW-94)

## For people

- On a plan drawing, a side's walls chain is read from the building's outermost face on that
  side alone, so its figures add up to the overall size with no slivers from walls further in.
  A room set back from that face, such as a bath behind a narrower entrance, gets a second
  walls chain of its own outside the first, which adds up to the overall size as well (VEW-94).

## For agents

- The outside dimensions of a side with a jog: the `opening` and `wall` chains (ids
  `opening-<side>-<n>`, `wall-<side>-<n>`) hold only the walls on the side's outermost line; the
  walls and openings of rooms set back from it are a second `wall` chain with ids
  `wall-<side>-jog-<n>`, drawn between the first and the overall size and adding up to it, and
  left out when it says no more than the first. A mark inside the faces of a thick wall meeting
  the facade is dropped. Shown in `grid draw`, `grid_view`, the sheet and the DXF's dimensions.
- No new code in the record.
