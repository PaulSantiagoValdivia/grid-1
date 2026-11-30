# 2026-11-29: a change re-checks only what it touched (MSG-38)

## For people

- Changing a large plan is faster: a change works the plan after it out once, keeps the check
  of every floor it did not touch, and does not check the plan before it again when the last
  change already did. A rename on a block of 49 floors and over a thousand rooms re-checks one
  floor instead of the whole building, several times over. The answers are the same, word for
  word (MSG-38).

## For agents

- Every tool that changes the plan answers as before, text and data, in less time on a large
  plan: the validation, the area figures and each floor's check are kept by the plan's content,
  a floor's only when it read that floor alone (a stair, a flat or a wall through floors makes
  it read another, and it is checked again). No new code in the record.
