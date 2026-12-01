# 2026-11-30: a tenancy's door into the host building's circulation (LVL-32)

## For people

- A wall of a tenancy can say what lies beyond it is the host building (`beyond: "host"`): its
  door leads into the host's corridor, lobby or stair, which are not drawn. The floor is no
  longer called unchecked for want of a stair, and the answers say the door was taken as one.

## For agents

- A wall's `beyond` takes `host` (C33). It is read as a common part: a way on, never an exit. The
  not-checked line for the floor is `floor/not-checked-way-out-host` when every way on is a host
  one, with `host: true` on the notice; otherwise the common-parts line as before. No other code
  changes.

## Codes

| `floor/not-checked-way-out-host` | The way out of "{floor}" was not checked: its door was taken as a way on into the host building's circulation, which is not drawn | the host building's circulation drawn as rooms, as far as a way out |
