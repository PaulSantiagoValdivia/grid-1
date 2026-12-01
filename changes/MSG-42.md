# 2026-11-30: a draft German message file (MSG-42)

## For people

- Grid now writes in German as well as English and Spanish (MSG-42). `--lang de`, `language de` on
  `grid_view`, `grid_check` and the other tools, and `display language de` in rooms text are taken,
  and Grid says the ground floor and every room use in German (Erdgeschoss, Schlafzimmer, Küche,
  Bad). The German is a draft translation no person has reviewed, and a first slice: the label, the
  list joins, how a finding names a wall, room or opening, the checks' titles and a door's size.
  Everything else is still said in English until it is translated.

## For agents

- `de` joins the languages Grid ships (`language: "de"`, `--lang de`): its decimal mark is a comma,
  its status is `draft translation, not reviewed`, and a key without a German wording is said in
  English. A plan's own words for `de` (`grid_words`) still win over the file; use another tag
  (`it`, `pt`) for a language Grid ships no file for. No new code in the record.
