# 2026-11-29: a presentation look for exterior 3D pictures (VEW-93)

## For people

- A 3D picture of the outside of a building can now be drawn to show someone: light walls, or the
  colour of their material (brick, white render), a tinted roof, a sky, a soft shadow on the
  ground, the plot, paving, pool and lake the site holds, and a porch, lanai or carport standing on
  posts instead of drawn as a closed box (VEW-93).
- In every 3D view, paving with a pool inside it is open over the pool, so its water shows.

## For agents

- `grid_view kind=3d` takes `look: "presentation"`: the same camera and framing, with walls in their
  wall type's material tone, a tinted roof, a sky, a lawn on the plot, no ground grid, a soft shadow
  on the ground from the still's light (or `sun`), and each roofed outdoor space on posts (its own
  edges, and the stretch of a house wall it shares, drawn as posts no farther apart than
  `porchPostSpacing`). With no `tilt`, `tilt_by`, `camera` or `view` it looks `presentationTilt`
  (15°) down. The answer adds one line saying what the look drew and how many edges stand on posts.
  `look` with another value on `kind=3d`, and `presentation` on another kind, are refused by name.
  The plan is not changed.
- New tolerance-table entries: `porchPostSize`, `porchPostSpacing`, `shadowSpread`,
  `presentationTilt`. No new code in the record.
