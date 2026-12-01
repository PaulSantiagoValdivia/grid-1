# 2026-12-01: an outdoor share counted into a gross area, to the outline (ARE-96)

## For people

- A rule that counts part of a balcony or terrace can now be added to the gross areas instead of
  the net, and taken of the outdoor space's outline (its floor with the whole of each wall it
  lies on) instead of its floor inside the walls. A balcony of 5.32 m² inside its walls that is
  6.54 m² to its outline counts half of 6.54 m² when you ask for that. The share is still given
  beside the figure, never in it, and said as your rule (ARE-96).

## For agents

- `grid_areas` `outdoor_rules.<kind>` takes two more optional fields: `into` (`net`, the default,
  `gross` or `both`) and `measured_to` (`floor`, the default, or `outline`). An unknown value is
  refused by name. With neither given the answer is as it was.
- `outdoor.weighted.kinds` gains `measured` (the floor the share is taken of), `into` and
  `measuredTo`; `outdoor.weighted` gains `withGross` (`internal`, `external`; null when no rule
  counts into gross, and a figure null where the gross is not known). `withNet` holds only the
  rules that count into the net. A flat's `outdoor.weighted` counts those rules too.
- The text says where each share goes and prints the gross internal and gross external area with
  it; a room whose outline could not be worked out is measured by its floor, with a note.
- In the library, `OutdoorWeight` gains `into` and `measuredTo`, and `toWallOutline` is in
  `geometry/partyWalls.ts`.
- No new code in the record.
