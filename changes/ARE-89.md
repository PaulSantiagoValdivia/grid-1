# 2026-12-01: vehicle lanes and markings on the site, and how many vehicles each lane holds (ARE-89)

## For people

- A vehicle lane is a thing of its own on the site, never a room between thin walls: a centre
  line with its width, one-way or two-way, and the length of the vehicle it queues; a stop line
  or lane line painted on the ground is a marking. `grid_measure what=lanes` gives each lane's
  length and how many vehicles it holds nose to tail, the lane metres and vehicles in all, and
  the way a vehicle drives from one lane to another, so a marshalling yard's or lorry park's
  queueing space is never counted by hand (ARE-89).

## For agents

- Plan file: two new site thing kinds, `lane` (`points` along its centre line and `width`, like
  a road; `direction`, `one-way` or `two-way`, and `vehicle`, metres, for a lane only, refused by
  name on any other kind) and `marking` (a line through `points`). Both are drawn, exported and
  measured as the other strips and lines are: `what=site` totals lanes with roads by area and
  markings with kerbs by length.
- `grid_change_site` takes `kind=lane` with `direction` and `vehicle`, and `kind=marking`.
- `grid_measure what=lanes` (arguments `vehicle`, `gap`, and `from` with `to`, two lanes' ids):
  `answer.lanes` (each `id`, `label`, `direction`, `directionStated`, `length`, `width`, `area`,
  `vehicle`, `vehicleFrom` `asked`/`lane`/`grid`, `gap`, `gapFrom`, `holds`, `queue`, `spare`),
  `length`, `holds`, `markings` and, with `from` and `to`, `route` (`found`, `length`, `lanes`). A
  lane id that is no lane, or `from` without `to`, is refused. Grid's own defaults are the new
  tolerance entries `laneVehicleLength` (5 m) and `laneVehicleGap` (1 m), said as Grid's own.
- No new code in the record.
