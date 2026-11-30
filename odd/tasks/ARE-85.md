# ARE-85: ask what the building is when room names say it is not a home

## Outcome

A plan that states no kind of building, and holds a bedroom, living or dining room named as no
home's room is ("Bed bay 3", "ICU 2", "Isolation room", "Ward A"), is not measured as a home.
The check and every answer to a change ask what the building is. Until it is stated, no home
figure is applied: no room size or escape opening is checked on the floors that state no kind,
no question about homes is asked, and the drawing check holds its sizes to no home limits.
Once the plan or the floor states a kind (`building home` among them), Grid reads it as before.

## Design

- `packages/floorplan/src/geometry/kindAsk.ts` (new): `roomsNamedAsNoHome(plan)`, the one
  reading. Only rooms used as `bedroom`, `living` or `dining`, on floors with no stated kind
  (`floorBuilding`). Whole words, accents folded: ICU, ITU, HDU, NICU, PICU, UCI, ward,
  isolation, aislamiento, patient, triage, resus, resuscitation; "bay" only after "bed", or
  last, or before a number or one letter, so "Bay window room" and "Bay view bedroom" ask
  nothing. "Ward robe" asks nothing. One such room holds every floor that states no kind.
- `plausible.ts` `buildingKind`: `any`, not `home`, while a room asks. This holds the home
  limits of the drawing check and, through `planHomes`, the questions about homes. A flat
  holding such a room is left out of those questions too.
- `packages/rules/src/checks/check.ts`: on a held floor both figure checks skip every room with
  the new reason `kind_not_said`; one notice for the whole plan, `kind_not_said`, naming the
  rooms. The place line says why no figure was applied when a place is stated.
- Code `plan/not-checked-building-kind` (kind not-checked), words in `en.ts` and `es.ts`.
- `packages/cli/src/brief/answer.ts` `briefAnswer`, which every answer to a change goes
  through, leads with the same sentence.
- Nothing in the plan is changed, no convention is added, no tolerance is added, and
  `floorplan/src/rooms` is not edited.
- Left as they are: counts of bedrooms and beds (compare, describe, schedules, brief, sheet).
  They count what the plan says each room is used as, and apply no figure.

## Done

- Tests, failing before and passing after: the reading of names; `buildingKind`; the check's
  line, coverage and silence once a kind is stated, with and without a place; the questions
  about homes; the answer to a write and to an edit.
- Type check, lint, the tests of floorplan, rules and the touched CLI folders, and the
  scoreboard.
