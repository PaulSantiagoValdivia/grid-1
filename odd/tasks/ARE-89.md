# ARE-89: vehicle lanes, their markings and how many vehicles each holds

## Outcome

A person planning a ferry marshalling yard, a lorry park or a drive-through queue can draw a
vehicle lane on the site as a thing of its own, never as a room between thin walls: a centre
line through points with its width, one way along its points or both ways. Painted markings (a
stop line, a lane line, a hatched strip's edge) are site things too. An agent asks
`grid_measure what=lanes` and gets each lane's length along its centre line and how many
vehicles of a stated length it holds nose to tail with a stated gap, the lane metres and vehicles
in all, and, between two lanes, the way a vehicle drives from one to the other along the lanes,
keeping to each one-way lane's direction, with its length. Grid's own vehicle length and gap
are used when none is stated, and the answer says so.

## Design

- Schema (C13, `packages/floorplan/src/types/floorplan.ts`): two new site thing kinds, `lane`
  (a strip: `points` its centre line, `width`) and `marking` (a line through `points`). A lane
  MAY state `direction`, `one-way` (along its points, first to last) or `two-way` (unstated:
  two-way), and `vehicle`, the length of the vehicle it queues, in metres. Both fields are for
  lanes only; any other kind stating them is refused by name. This extends C13 as WRT-90 did; no
  new convention number. Lanes are on the ground with the rest of the site's things, so a lane
  of a car park's floor below the ground is not in this slice (decision below).
- Every registry keyed by site thing kind gets the two kinds: the estimate groups (`lane` with
  roads by area, `marking` with kerbs by length), the plan words (`plot.ts`), the drawing layer
  (`viewer/picture/site.ts`), the DXF layer, the 3D blocks (`siteScene.ts`), rooms text
  (`rooms/site.ts`: `site lane x,y x,y width 3 one-way vehicle 16.5`).
- The measure, pure, in `packages/floorplan/src/geometry/lanes.ts`: `laneFigures(plan, vehicle,
  gap)` gives each lane's centre-line length, its area, its direction, the vehicle length used
  and where it came from (asked, the lane's own, Grid's), and its capacity `floor((length + gap)
  / (vehicle + gap))`; `laneRoute(plan, from, to)` joins the lanes into a network where one
  lane's end lies on another's centre line (within that lane's half width) or two ends meet, and
  finds the shortest drive from one lane's start to the other's end that keeps to one-way lanes.
- The default vehicle length and gap between queued vehicles are Grid's own, in the tolerance
  table (`laneVehicleLength`, `laneVehicleGap`), and are said as Grid's own in every answer that
  uses them. No figure from any standard.
- The CLI: `packages/cli/src/quantities/lanes.ts` words it; `grid_measure what=lanes` with
  `vehicle` and `gap` (and `from`, `to` for a drive between two lanes); `grid_change_site` takes
  `direction` and `vehicle` for a lane. Sentences go in `messages/en.ts` (and `es.ts`).
- Parking bays stay C29's: this change adds no bay kind and does not touch the bays' schema.

## Done

- `packages/floorplan/src/geometry/__tests__/lanes.test.ts`: a straight and a bent lane's
  length and capacity, the stated and default vehicle, a one-way route found and a wrong-way one
  refused, a lane field on a fence refused.
- `packages/cli/src/quantities/__tests__/lanes.test.ts` (or the measure tool's tests):
  `grid_measure what=lanes` answers each lane and the totals; `grid_change_site` adds a lane
  with its direction and vehicle.
- Rooms text: a `site lane ...` line reads and is written back the same.
- `npm run typecheck`, `npm run lint`, `npm run build`, the changed test folders, the tolerances,
  own-words and contract tests, and the scoreboard not worse.
