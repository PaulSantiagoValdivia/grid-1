# CMD-72: first layouts for big briefs, in wings, rows and courts, and options side by side

## Outcome

An agent with a brief of 10 to 200 rooms (a school, a clinic, a hotel floor) gets a first layout
from it, and more than one, instead of a refusal at ten rooms and the same plan every time:

- `grid_write_rooms layout=tidy|sizes` with a brief of more rooms than the first layout's own
  packing takes (`layoutRooms`, 10) lays them out in bars: rooms in two rows along a corridor,
  every room in a bar as deep as the bar. It is refused only past `layoutWingRooms` (200).
- `arrangement` picks how the bars stand, also for a brief of ten rooms or fewer:
  - `rows`: bars side by side, north to south, an open yard between two (`layoutYard`), joined
    at their west end by a spine corridor;
  - `wings`: up to four bars meeting at a central hall, as a cross;
  - `court`: rings round an open court: rooms on the outside, a corridor ring, rooms facing the
    court, and the court an unroofed outdoor courtyard in the middle.
- `options` (2 to `layoutOptions`, 4) writes that many variants of one brief, each its own
  arrangement, into option files beside the plan (`<plan>-option-a.json`, ...), each with the
  brief copied beside it and its own met and missed lines; the plan named is left as it is.
- `floors` deals the rooms over that many floors, every floor on the same frame, so floors whose
  rooms are alike are written alike.
- Every answer says what it drew: the rooms placed, the corridors, halls and spare rooms Grid
  added (a spare room closes a row Grid could not fill, so a court closes), each size not kept
  and by how much, and the brief's lines met and missed, never as a score.
- `grid_sheet layout=options` with `options` (up to four plan files) prints them side by side
  on A3 at one scale: each option's ground floor and one typical floor (floors alike printed
  once, with how many), its brief lines met and missed, the person's figures from the brief
  (their chosen ratios) as measured, and an address block with the site's name and address.

## Design

- `packages/cli/src/brief/wings.ts` (new, pure): the big packer. Rooms in, rooms text out, every
  room placed by `at x,y` so the bars meet exactly at the inside wall thickness. One row depth
  for the whole layout: of the sizes asked, the one that keeps the most rooms' sizes; a room
  given an area keeps it at that depth. Rows are filled in the brief's order; a row's last room
  takes up a short end, a long end gets a spare room. Each arrangement is a function of one
  length (the bar's), searched upward from the shortest that could hold the rooms until every
  room is placed; the squarest of the counts tried (bars, wings) is kept. Deterministic: the
  same brief gives the same text.
- `packages/cli/src/brief/layout.ts`: `writeLayout` goes to `wings.ts` past `layoutRooms` or
  when an arrangement is given, and to BRF-6's `layOut` otherwise (unchanged). The rooms list
  from the brief is shared. `writeOptions` writes the variants into their own files.
- The rooms text compiler (`packages/floorplan/src/rooms/`) is not touched: the layout is
  ordinary rooms text (`at`, `floor`, `outdoor courtyard`).
- `packages/cli/src/mcp/writeTools.ts`: `arrangement`, `options` and `floors` on
  `grid_write_rooms`, the layout part of the answer grown with `arrangement`, `added` rooms and
  `options`. No new tool.
- `packages/cli/src/sheet/optionsSheet.ts` (new): the options page, from the drawing the sheet
  already makes (`drawPlan`) and the brief lines (`lines.ts`); `typicalFloors.ts` says which
  floors are alike. `grid_sheet layout=options` takes it.
- Tolerances: `layoutWingRooms`, `layoutYard`, `layoutOptions` in `geometry/tolerances.ts` and
  `docs/tolerances.md`; Grid's own sizes, not code figures.
- Words: new sentences go in `messages/en.ts` only where the surrounding code already does so;
  the brief layout's existing sentences live in `layout.ts`, and the ownWords counts follow.

## Done

- `packages/cli/src/brief/__tests__/wings.test.ts`: 20, 60 and 200 rooms in each arrangement
  write a plan with no overlap or gap refusal; every room of the brief is placed once; the same
  brief gives the same text; a court closes; floors stack on one frame; a brief past 200 rooms
  is refused naming the limit.
- `packages/cli/src/brief/__tests__/layout.test.ts`: a 20-room school brief, refused before,
  writes; `options=3` writes three files with different arrangements, each with its brief lines.
- The sheet test: an options sheet of two plans has one page, both at one scale, with the
  brief lines and the address.
- `ownWords`, `tolerances` and `contract` tests; typecheck, lint, build, scoreboard once at the end.
