# 2026-11-30: parking bays have a kind, counted by kind (ARE-88)

## For people

- A parking bay can say what it is for: standard, EV, accessible, parent and child, motorcycle,
  compact or van. The drawing marks each kind but standard with a short letter mark under the
  bay's number, and the take-off and the description count each floor's bays by kind.

## For agents

- A bay takes `kind` (`standard`, `ev`, `accessible`, `parent-child`, `motorcycle`, `compact`, `van`);
  set it on many bays at once with `grid_set` (`kind: "bay"`, parts by id, `set: {"kind": "ev"}`),
  so a kind is never carried in the number. `grid_takeoff` answers `bays[].kinds` (`[{kind, count}]`,
  a bay with no kind counted as standard) and says "16 on <floor> (13 standard, 3 EV)"; `grid_describe`
  adds "By kind: ..." (agent form `BAYS 16 numbers 1-16 kinds standard 13, ev 3`). Both leave the kinds
  out on a floor whose bays state none. `grid_place_bays` still gives size only; set the kind after.
  No new code in the record.
