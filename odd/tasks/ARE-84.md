# ARE-84: ask when the only way into a room or a home passes through a bedroom or bathroom

## Outcome

A plan where a person can only reach a room, or a whole home, by walking through somebody's
bedroom or a bathroom is asked about instead of passing in silence:

- A home whose every way in (a door, an opening or an open edge to the outside or to a room that
  is not the home's) leads into a bedroom, a bathroom or a toilet gets a line worth a look after
  `grid check` and `grid_check`, under the homes' heading, naming the home and those rooms.
- A room of a home that can only be reached, from the home's ways in, through a bedroom, a
  bathroom or a toilet gets a line too, naming the room and every such room on its way. A kitchen
  whose only door a split gave to a bedroom is caught; so is a bedroom reached through another.
- An en-suite bathroom, a toilet or a store reached through its bedroom is the usual layout and is
  not asked about. A room of no known use is left alone.
- A change to the plan (`grid_split_room` and every other edit tool that writes through the one
  change writer) says in its answer when it left a room or a home reached this way that was not
  before, so the split that did it says so at once.

Each is a question, never a rule: it cites no document and says nothing a home must have.

## Design

- `packages/cli/src/quantities/homes.ts`, beside ARE-72's questions: a new kind `through`.
  `throughQuestions(survey)` works per home and per floor on the ways `wayGraph` gives (the same
  graph `homeLacks` reads). The home's ways in on a floor are its rooms with a way to the outside
  or to a room that is not the home's; on a floor of a home over more than one floor, its stair
  rooms are ways in too, so an upper floor is read from its stair. For each bedroom, bathroom or
  toilet P of the home (by its use, or by its name when no use is stated, as ARE-72 reads names),
  the rooms reached from the ways in with P taken out are compared with those reached with it: a
  room reached only with P passes through P. The home's own question is asked when every way in
  of the whole home leads into such a room; those rooms are then not named again for its rooms.
  `homeQuestions` adds these after each home's other questions, so they print under the homes'
  heading with no change to `brief/answer.ts`.
- Exempt: a room used (or named) as a bathroom, toilet or store, which is how an en-suite or a
  wardrobe sits. A room with no use known is not asked about.
- `packages/cli/src/mcp/writeTools.ts`, `writeChange`: the `through` questions of the plan after
  the change that the plan before did not have are said in the answer's text and listed in a new
  `homesCaused` field. Only this kind, so no other edit's answer changes.
- No new message code and no change to the check's record or count, as ARE-72 decided: the
  questions are about the homes, not faults in the drawing. No tolerance: nothing is measured.
- Words in `messages/en.ts` and `es.ts` (a draft); `docs/brief.md` lists the new question.
- Does not touch rooms text, `types/floorplan.ts` or a loaded plan.

## Done

- `packages/cli/src/quantities/__tests__/homesThrough.test.ts`: a home whose only door is into
  its bathroom; a kitchen split off behind a bedroom; a bedroom reached through another; an
  en-suite and a wardrobe off a bedroom asked nothing; a flat entered through its bedroom from a
  common corridor; a home drawn whole asked nothing.
- `packages/cli/src/mcp/__tests__`: a split that leaves the kitchen behind the bedroom says so in
  its answer, and a split that does not, says nothing of it.
- The own-words test, typecheck, lint, build; vitest on the folders changed and the MCP, command
  and sheet folders; the scoreboard as stored.
