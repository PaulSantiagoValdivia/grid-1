# 2026-11-29: questions about a home or a room reached only through a bedroom or a bathroom (ARE-84)

## For people

- A home whose only way in leads into its bathroom or a bedroom, and a room you can only reach
  by walking through a bedroom, a bathroom or a toilet, such as a kitchen whose only door a split
  gave to a bedroom, are now asked about after the check, and the change that made one says so at
  once. An en-suite or a wardrobe off a bedroom is not asked about (ARE-84).

## For agents

- `grid_check` and `grid check`: under "Worth a look in the homes", new lines "The only way into
  the home passes through \"Bathroom\" (bathroom): is that meant, or should a door lead in by a
  hall or a living room?" (several rooms joined by "or") and "The only way to \"Kitchen\" in the
  home passes through \"Bedroom\" (bedroom): is that meant, or should a door lead to it from a
  hall or a shared room?" (every such room on the way, nearest the way in first, joined by
  "and"). A room reads as a bedroom, bathroom or toilet by its use, else its name; a room used or
  named as a bathroom, toilet or store, and a room of no known use, is never asked about. The
  check's record, `count` and `lines` are unchanged.
- Every edit tool that answers with the edit fields (`grid_split_room`, `grid_change_opening` and
  the like): a line "Worth a look after this change: …" after the caused notes for each such way
  the change made, and a new optional field `homesCaused` (the same sentences; empty when none).
  No new code in the record.
