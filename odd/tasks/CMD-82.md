# CMD-82: named, ordered stages of work in one plan

## Outcome

A renovation or a site built in several stages is one plan, not one file per stage. An agent
names the stages of the work in order, each with its dates (`grid_set_stages`), and says which
stage builds a part and which stage takes it out. From that, for any stage, each part is
existing (it stands before the stage and after it), demolished (the stage takes it out), new
(the stage builds it) or temporary (the stage builds it and takes it out again); a part built
in one stage and taken out in a later one is temporary over the whole work. The second stage's
work no longer mixes into the first's, and nobody writes a script to roll the first stage into
the existing building.

The reading tools take a `stage`: `grid_areas`, `grid_describe`, `grid_find`, `grid_view` and
`grid_schedule` read the building as the work of that stage finds
it and leaves it, with `state` (before, after, both) choosing the side as they do for the
plan's phases today. `grid_diff stage=<stage>` compares the building before that stage's work
with after it. `grid_stages` lists the stages in order, with what each builds, takes out and
holds only for a while, and the net and gross area after each stage, so a campus built in
three stages is measured stage by stage without summing by hand.

## Design

The plan already holds two states (C16): before the work (existing and demolished parts) and
after it (existing and new parts). Stages are built on that, never beside it.

- **Where the stages are kept.** A plan file field for the stages (`stages`, and a part's
  `built` and `removed` stage) would be a schema convention: C16 reopened, or a new number. The
  brief says not to take one, so this change keeps the stages beside the plan, as the brief
  and the markers are kept: `<plan>.stages.json`, read and written through
  `fs/projectFiles.ts`. The shape is the one the plan file would take, so moving it into the
  plan later is a reading change, not a new model. Writing it never changes the plan file, its
  change log or a kept version (CMD-44).
- **The stage file.** `{ "version": 1, "stages": [ { id, name, start?, end?, builds: [ids],
  removes: [ids] } ] }`, the stages in the order the work is done. Ids are the plan's walls,
  openings and rooms. Ids the plan no longer has are reported, never dropped silently.
- **Each part's stages** (`packages/cli/src/stages/model.ts`, pure): a part named in a stage's
  `builds` is built in that stage; one named in a stage's `removes` is taken out in it. A part
  named in neither keeps what its C16 phase says: no phase or `existing` stands from the start
  and stays, `demolished` is taken out in the first stage, `new` is built in the first stage.
  So a plan with phases and a stage file naming only the later stages' parts reads its phases
  as the first stage. An opening named in no stage follows its wall where the wall is built or
  taken out in a stage, as C16 has it follow the wall's phase. A part taken out no later than
  it is built is refused.
- **The plan at a stage** (`planAtStage`): the plan with each part given the C16 phase the
  stage's work gives it (existing, demolished, new), and the parts that stand neither before
  nor after the stage left out (built later, taken out earlier, or temporary in this stage).
  Every reader that reads phases then reads that stage as it reads a plan with phases today:
  `planAsItStands`, `phaseAreas`, the demolition and proposed drawings, the phase diff.
- **Readers.** `packages/cli/src/mcp/stageArg.ts`: the `stage` argument and
  `loadedAtStage(context, file, loaded, stage)`, which reads the stage file and gives the
  loaded plan at that stage. The tools that take `state` take `stage`; the stage is applied
  before the state.
- **Tools.** `grid_stages` (read) and `grid_set_stages` (write the stage file) in
  `packages/cli/src/mcp/stagesTools.ts`, registered in `serveTools.ts` and nothing else there.
  `grid_diff` takes `stage` and compares through the same phase comparison as `since=phase`.
- Words go in `packages/floorplan/src/messages/en.ts` (and `es.ts`) under `tool.stages.*`.

Not in this change: `stage` on `grid_export`, which reads its plan without `readPlan`; a plan file field for the stages (the convention, for a person to
decide); rooms text lines for stages; edits that file a new part under a stage by
themselves (an agent names the parts with `grid_set_stages`).

## Done

- `packages/cli/src/stages/__tests__/model.test.ts`: the parts' stages from phases alone and
  from the file; the plan at each stage of a three-stage plan; a part built in stage 1 and
  taken out in stage 2 reads new, then demolished, and temporary over the work; an opening
  following its wall; a part taken out before it is built refused; unknown ids reported.
- `packages/cli/src/stages/__tests__/file.test.ts`: the file written and read back, refusals.
- `packages/cli/src/mcp/__tests__/stagesTools.test.ts`: `grid_set_stages` then `grid_stages`
  areas per stage; `grid_areas stage=` and `grid_diff stage=` on a three-stage plan.
- `tools.test.ts`, `toolList.test.ts`, the words and contract tests; typecheck, lint, build,
  scoreboard.
