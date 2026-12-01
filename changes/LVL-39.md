# 2026-12-01: a ramp end at a stated level, the ground or a named point (LVL-39)

## For people

- A ramp end may state its own level, the ground there or a named point of the site's ground
  instead of taking its floor's level, so an entrance ramp from a footway 0.30 m above the ground
  floor is measured from the footway (9.2 %, not 8.4 %) and needs no floor written only to hold that
  level. A floor written only to hold a level is questioned and is never taken as the ground floor,
  so it no longer makes every real floor say that no stair joins it to the ground floor.

## For agents

- Plan format (C29): a ramp may state `fromLevel` and `toLevel` (metres from the ground floor's floor
  level), `fromGround` and `toGround` (`true`) or `fromPoint` and `toPoint` (a spot level's new
  `label` in `site.spotLevels`), at most one per end; `from` and `to` still name the floor each end is
  drawn on, and one floor may hold both ends when an end states its level. All optional: a ramp that
  states none reads as before.
- `grid_add_ramp` takes `fromLevel`, `toLevel`, `fromPoint` and `toPoint` (`ground` for the ground).
  The rise, the length and the slope it answers with, and `grid_takeoff`'s ramp figures, are worked
  out from the stated levels.
- A floor that states its `elevation`, holds no wall, room, fixture, column, bay, outline or stair and
  is joined by a ramp raises `plan/ramp-level-only-floor` and is left out when the ground floor is
  chosen. A point no spot level is labelled so raises `plan/ramp-unknown-point` and the ramp is left
  out of every view, count and export.

## Codes

| `plan/ramp-unknown-point` | A ramp ends at a point no spot level of the site is called | a spot level of the site with that label |
| `plan/ramp-level-only-floor` | A ramp joins a floor that holds nothing but a level | the end's own level, or the ground, stated on the ramp |
