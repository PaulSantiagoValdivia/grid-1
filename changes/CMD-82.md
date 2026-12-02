# 2026-12-01: named, ordered stages of work in one plan (CMD-82)

## For people

- Work done in stages is one plan: name the stages in order with their days, say which stage
  builds a part and which takes it out, and read each stage on its own: its area, its
  drawings, what it builds and takes out, and what it changes. A part one stage builds and a
  later one takes out is temporary. The plan's existing, demolished and new parts are the first
  stage, so a second stage's work no longer mixes into the first's (CMD-82).

## For agents

- `grid_set_stages` (new) keeps the stages beside the plan in `<plan>.stages.json`, never in the
  plan: `stages` (each `{id, name, start?, end?}`, in order) and `stage` with `builds`, `removes`
  (ids), or `clear`. `grid_stages` (new) lists each stage's `builds`, `removes`, `temporary` and
  its `net` and `grossInternal` after it, with `before` and the parts `temporary` over the work.
  `grid_areas`, `grid_describe`, `grid_view`, `grid_find` and `grid_schedule` take `stage` (id,
  name or number): the plan is read with that stage's work as its phases, before `state` is
  applied; the answer opens with the stage and gives it in `stage` in the data (not in a CSV or
  rooms text). `grid_diff` takes `stage`, comparing before that stage's work with after it, as
  `since=phase` does. No new code in the record.
