# 2026-12-01: named site datums, and floors set against the person's flood level (ARE-91)

## For people

- A plan can name the levels its site is designed against: the street's crown, your design flood
  level, the grade or any other level you work to, with your own names, in your own survey
  reference ("NAVD88") if you give one. Every floor's finished floor is said against each of
  them in the plan's own units, a floor below your flood level is noted, and the elevations draw
  each datum as a dashed line marked with its level and name. Grid never supplies a flood level
  (ARE-91).

## For agents

- New tool `grid_set_datums` (write group): `datums` (`"<kind> <level> [name]"`, kind `crown`,
  `flood`, `grade` or `other`; replaces the list, `[]` for none), `reference` (`"none"` takes it
  out) with `zero` (the ground floor's finished floor in it; datum levels are then read in it),
  `floors` and `pads` (`"<id> <distance> above|below <datum>"` or `"<id> at <datum>"`, the datum by
  id, name or kind). A floor at the plan's 0 stays there: the datums and the reference's zero move
  under it, and the answer says so. Its data has `datums` (below).
- Plan file: `site.datums` (`{ id, kind, level, name? }`, kind `street-crown`, `flood`, `grade`,
  `other`) and `site.datumReference` (`{ name, zero }`), C7 widened, optional and never defaulted.
- `grid_measure what=site` adds the datums and every floor's finished floor against them; its data
  gains `datums`: `{ datums[], reference, floors[] (level, inReference, above by datum id), flood,
  belowFlood[] }`, left out on a plan that names no datum.
- Elevations draw each datum as a dashed line (`data-part="datum-line"`) and a level mark on the
  left (`datum-level`), in the plan's units.
- New tolerance `datumLevel` (0.005 m).
- New code, worth a look: `floor/below-flood-level`, one per floor whose finished floor is below
  the highest `flood` datum the person named.

## Codes

| `floor/below-flood-level` | {Floor "Car park"} finishes below your own flood level: {its floor at -2.95 m is 2.35 m below "Base flood elevation" at -0.60 m} | the finished floor at or above the flood level you gave, or the floor known to stand below it |
