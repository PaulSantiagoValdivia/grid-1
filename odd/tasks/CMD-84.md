# CMD-84: grid diff against another plan file

## Outcome

An agent that keeps a survey and a proposal as two plan files can ask `grid diff <proposal> --against <survey>`
(or `grid_diff` with `against`) and get the answer a start marker gives: rooms paired by place, openings as
fields, issues first, the verdict, the changes one line each, the numbered picture. It no longer has to
fall back on `grid_compare`.

## Design

- `versions/diff.ts`: `diffSince` takes an `against` plan file. The earlier version is that file, read as
  a plan is read everywhere (through the project's files, inside the project folder). The rest of the
  run is the marker's: `compareBuildings`, the notes of the check on each version, every field that
  changed. A new version kind `file` carries its name. The brief beside the other file is compared with
  the brief beside the plan. The change log and the seen marks belong to one file, so neither is read
  for the other.
- `against` and `since` or `to` name the same thing twice: giving both is refused, naming what to leave out.
- `mcp/diffTools.ts` and `command/diff.ts` add the argument and the option; `serveTools.ts` is untouched.
- The picture's title names the file as a version (the existing `revision` wording), so no new
  drawing words.
- Decision: the file is the earlier side, as a marker is, so `against` is "what the plan changed
  from", and removed is red, added is green.

## Done

- Tests in `versions/__tests__/diff.test.ts`: the pairing and verdict equal the marker's for the same text,
  `since` plus `against` refused, a file outside the project refused, the tool and the command agree.
- `everyPath.e2e.test.ts` lists the new slots.
- typecheck, lint, build, ownWords, tolerances, contract tests and the changed folders pass.
