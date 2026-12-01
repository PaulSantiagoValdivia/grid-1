# MSG-42: a draft German message file

## Outcome

- `--lang de`, `language: "de"` on `grid_view`, `grid_check` and every other tool, and
  `display language de` in rooms text are taken, and the words Grid has in German are said in
  German: its general-guidance label, its list joins, the names of walls, rooms and openings in a
  finding, the checks' titles and door and opening widths, the name of the ground floor and every
  room-use label.
- German is marked `draft translation, not reviewed`, in the file, in `LANGUAGE_STATUS` and in
  `docs/languages.md`. No person has read it; an AI is never recorded as its reviewer.
- A key the German file does not have yet is said in English, as for any language without a
  wording (MSG-24). The file says plainly that it is a first slice and lists what is left.

## Design

- `packages/floorplan/src/messages/de.ts`: the German wording for a first slice of keys, typed as
  a partial table (`Partial<Messages>`). Every key it has is an English key with exactly the
  English placeholders, and none is empty. Names from the plan are never translated.
- `languages.ts`: `de` joins `LANGUAGES` with its status, its decimal comma and its ground-floor
  name. `uses.ts`: the German label of every room use. `say.ts`: a table may be partial
  (`registerMessages` takes `Partial<Messages>`, the fall back to English already exists) and
  `loadLanguage` loads `de` when asked for.
- Decision: a complete file is about five thousand lines to translate and have read. A slice that
  is exact and tested is worth more than a whole file nobody can check, so the tests hold the
  file to "keys and placeholders of English, wherever it has a key", and Spanish to "all keys".
- No tolerance, message code or schema convention is added.

## Done

- `messages/__tests__/languages.test.ts` and `german.test.ts`: German's keys are English keys with
  the same placeholders, none empty, marked as a draft; it says its label, a finding's part names,
  the ground floor and the use labels in German, with a decimal comma, and a key it lacks in English.
- The messages folder, the cli's language and ownWords tests, tolerances and the result contract
  test pass; typecheck, lint and build exit 0.
