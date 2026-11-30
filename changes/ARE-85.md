# 2026-11-29: Grid asks what the building is before applying home figures to rooms named for care (ARE-85)

## For people

- When a plan does not say what kind of building it is, and a bedroom, living or dining room is
  named as no home's room is (a bed bay, an ICU, an isolation room, a ward), Grid now asks what
  the building is. Until it is stated, no home figure is applied: room sizes and escape openings
  are not checked and nothing is asked about homes. Saying `building home` reads it as a home
  again (ARE-85).

## For agents

- New code `plan/not-checked-building-kind`, kind `not-checked`, once for the whole plan; `also`
  holds the rooms so named. Ask the person what the building is, then write a `building` line in
  rooms text. Both figure checks skip every room of the floors that state no kind, with the new
  coverage reason `kind_not_said`, and `withoutPlace.usLines` counts none of them.
- Every answer to a change (the edit tools, `grid edit`, `grid_write_rooms`, `grid write`)
  asks the same question in its text while it stands. `grid_check` asks no question about homes
  of those rooms, and the drawing check holds the plan's sizes to no home limits.
- The names are read as whole words: ICU, ITU, HDU, NICU, PICU, UCI, ward, isolation,
  aislamiento, patient, triage, resus, resuscitation, and "bay" after "bed", last in the name or
  before a number or one letter. Only rooms used as `bedroom`, `living` or `dining` are read.

## Codes

| `plan/not-checked-building-kind` | What is this building? {count} rooms are written as a home's but named as no home's room is, such as "{name}" and "{name}", and the plan states no kind of building | the kind of building, stated for the plan or for each floor |
