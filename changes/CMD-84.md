# 2026-12-01: grid diff against another plan file (CMD-84)

## For people

- `grid diff <proposal.json> --against <survey.json>` compares two plan files the way it compares a
  plan with a start marker: rooms paired by place, issues first, the verdict and each change, and
  the picture with `--picture`. Use it instead of `grid compare` when a survey and a proposal are two
  files (CMD-84).

## For agents

- `grid_diff` takes `against`, a plan file in the project: the earlier side, read as the plan is, with
  the same pairing and answer as a marker (`since` in the data is `{ kind: "file", name }`). Give it
  instead of `since` and `to`; both together are refused. The file must be inside the project folder.
  No new code in the record.
