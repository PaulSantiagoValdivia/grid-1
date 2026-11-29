# 2026-11-29: more kinds of site thing, measured, named and checked for where they stand (WRT-90)

## For people

- The ground round a building is written as the site's own things, never as rooms behind thin
  walls: parking with its bays, a bike store, lawn, a courtyard, a planting bed, a deck, steps, a
  pergola, a pond, a road and a street with their widths, a hedge, a kerb, edging, a retaining
  wall, a lighting point and an assembly point. A thing of a kind Grid does not know is kept, as
  "other" with its word as its label, instead of being dropped from the drawing. Rooms text takes
  the garden's everyday words (garden, patio, drive, bed, car-park, jetty, lamp) and `fence`,
  `hedge`, `garden` and `lawn` lines with no `site` in front. The site's answer now gives the
  external works for an estimate (fences in metres, paving and paths in square metres, kerbs, the
  parking bays) and the soft remainder of the plot, and the check names a thing under the
  building, past the boundary, or a tree's canopy over the building (WRT-90).

## For agents

- Plan file: C13's `site.things[].kind` takes `parking`, `bike-store`, `lawn`, `courtyard`,
  `planting`, `deck`, `steps`, `pergola`, `pond` (areas, three or more `points`), `road`, `street`
  (a middle line and `width`, as a path), `hedge`, `kerb`, `edging`, `retaining-wall` (lines, two
  or more `points`, a `width` optional), `light`, `assembly-point` (a point, `at`) and `other`
  (`at`, or two or more `points`). A kind Grid does not know is read as `other`, its word as its
  `label`. One optional field, `bays` (a whole number), on `parking` only.
- Rooms text: `site <kind> ...` for every kind, `bays <n>` on a parking line; the words `garden`,
  `grass` (lawn), `patio`, `drive`, `driveway` (paving), `bed`, `planting-bed` (planting),
  `car-park`, `carpark` (parking), `bike-shed` (bike-store), `jetty`, `boardwalk` (deck), `lamp`,
  `lighting-point` (light), `curb` (kerb), `retaining` (retaining-wall) and `muster-point`
  (assembly-point), the word kept as the label; `fence`, `hedge`, `garden` and `lawn` lines with no
  `site`. An unknown word with points or `at` after `site` is kept as `other`, with the warning
  `rooms/site-thing-other`; a car park's bays that are not a whole number are refused under
  `rooms/site`.
- `grid_measure what=site`: the things line no longer says "drawn only and never measured"; new
  lines for the external works by group (fences and gates, hedges, kerbs and edging, retaining
  walls in metres; paving and paths, roads, streets and parking, lawn and planting, pools and
  ponds, bike stores and pergolas in square metres), the parking bays stated, the soft remainder
  of the plot, and where things stand; data `things[]` gains `length`, `area` and `bays`, and new
  `estimate`, `bays`, `softRemainder` and `placing`.
- `grid_fields`, `grid_find` and `grid_count` ask of the site's things as parts of kind `site`,
  with the fields `site kind`, `label`, `length`, `area` and `bays`; `grid_measure what=between`
  takes a site thing's id for `from` or `to` (`kind: "site"` in its answer); `grid_view`'s `crop`
  frames one by its id ("site thing").
- `grid_change_site` takes `bays`, and its answer's things line no longer says "drawn only".
- New codes, worth a look: `plan/site-thing-under-building`, `plan/site-thing-past-boundary` and
  `plan/site-canopy-over-building`, from two new tolerances, `siteThingUnder` (0.05 m²) and
  `siteThingPast` (0.1 m). A road or a street is never said to reach past the boundary.
- Changed wording: `plan/site-things-drawn-only` says the things are measured as drawn and checked
  only for where they stand.

## Codes

| `plan/site-thing-under-building` | The site's {kind "id"} stands under the building: {it stands inside the footprint} | the site's things outside the building's footprint |
| `plan/site-thing-past-boundary` | The site's {kind "id"} reaches {4.00 m} past the plot's boundary | the site's things inside the plot's boundary |
| `plan/site-canopy-over-building` | The canopy of the site's {tree "id"} reaches over the building: {3.01 m² of the crown over the footprint} | a tree's canopy clear of the building, or the overlap known |
