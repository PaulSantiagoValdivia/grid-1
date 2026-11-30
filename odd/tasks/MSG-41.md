# MSG-41: a draft French message file

## Outcome

A plan whose display says `language: fr` (or a call that asks for `fr`) gets Grid's fixed words in
French: the label, the room-use labels, the words a list is joined with, the name of the ground
floor, and the sheet's own words (headings, schedules, table titles, notes) instead of Spanish or
English ones. A French sentence never reads as an approval: the approval-word rule covers French.
The file is marked a draft translation, not reviewed, in the file, in `LANGUAGE_STATUS` and in
`docs/languages.md`. The tool descriptions say that a language other than the person's is never
substituted: with French asked for, Grid answers in French, not Spanish.

## Design

- `messages/languages.ts`: `LANGUAGES` stays the languages whose file holds every key; `fr` is in `DRAFT_LANGUAGES`, and `FILE_LANGUAGES` is both, with status draft, a decimal comma and the
  ground floor name `Rez-de-chaussée`.
- `messages/fr.ts`: the same type as `es.ts`. Every key of `en.ts` is present (a test holds it);
  the keys translated so far are written out, a key it lacks is said in English (a draft language, no spread)
  and is listed in `UNTRANSLATED` so the work left is a number that goes down, not a
  guess. Placeholders are the English key's (a test holds it).
- `messages/say.ts`: `loadLanguage` loads `fr` on demand, as Spanish.
- `messages/uses.ts`: a French label for every room use.
- `rules/src/result/approvalWords.ts`: French words of the same kind (conforme, approuvé,
  certifié, valide, autorisé, réglementaire) are refused.
- Tool descriptions (`planTool.ts`, `readTools.ts`, `answerLanguage.ts`): Grid ships English,
  Spanish and French; a language asked for is never swapped for another.
- Decision: a first useful slice, not all 5000 lines. The slice is what a dossier prints on every
  page; the rest stays English and is counted.

## Done

- `messages/__tests__/languages.test.ts` covers fr: keys, placeholders, no empty wording, draft
  status, use labels, decimal comma.
- A test that French lines hold no approval word and that `UNTRANSLATED` matches the file.
- Rules approval-word test for French.
- typecheck, lint, build, scoreboard, tolerances, ownWords and contract tests.
