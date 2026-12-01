# 2026-12-01: the lots of a community, their facts and the houses on them (ARE-95)

## For people

- A community of lots can be written in a call or two: each lot a shape on the site with its id,
  its status, type and view in your words and any fact of your own, and a house plan of the
  project placed on it by reference, turned or mirrored. Rows of equal lots along a road are set
  out in one go. Lots are never rooms: no walls, and no ground between them to fill. Each house's
  figures (storeys, bedrooms, net and gross internal area, footprint and the share of the lot it
  covers) roll up per lot and by status and type, and the site plan draws every lot with its name
  and status (ARE-95).

## For agents

- New tools `grid_set_lots` (lots as entries, `rows` of equal lots, `remove`) and `grid_lots` (each
  lot with its house's figures; `byStatus`, `byType`, `houses`, `overlaps`). The plan file gains
  `site.lots` (`id`, `points`, `label`, `status`, `type`, `view`, `properties`, `house` with `plan`,
  `at`, `turn`, `mirror`). `grid_find`, `grid_count` and `grid_fields` take `kind: lot`, with the
  fields `status`, `lot type`, `view`, `house plan`, `storeys`, `bedrooms`, `house net`,
  `house gross internal`, `house footprint` and `lot coverage`, and `area` and `label` for lots.
  `grid_view kind=site` draws the lots and lists their labels. No new code in the record.
