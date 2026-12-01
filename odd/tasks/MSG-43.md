# MSG-43: a draft Simplified Chinese message file, and a line that names the languages Grid has

## Outcome

- A plan whose display language is `zh`, or a command or tool call asked for `zh`, gets the
  drawing words, the sheet's title block words, the label and the list joiners in Simplified
  Chinese. Every key the file lacks is said in English, as for any language (MSG-24).
- The file is marked `draft translation, not reviewed`, in the file, in `LANGUAGE_STATUS` and in
  `docs/languages.md`. No AI is recorded as its reviewer.
- A language Grid has no words for (`fr`, `de`, a word that is no tag) is not refused: its answer
  is still made, as MSG-24 and MSG-39 decided, but the one line it closes with now names the
  languages Grid has words for, and what is only a draft.
- The approval-word check also holds Chinese lines to MSG-3.

## Design

- `messages/zh.ts`: a partial table (`Partial<Messages>`), the label, `join.*`, the drawing key and
  notes words and the sheet title block. `say` already falls back key by key to English, so no
  rewrite of the fallback. A full file is a later step; the partial file is a first slice.
- `messages/languages.ts`: `DRAFT_LANGUAGES = ['zh']` beside `LANGUAGES` (full files), with
  `LANGUAGE_STATUS`, a point as decimal mark and `FILE_LANGUAGES`, every language with a file.
  `LANGUAGES` stays the full files so the test that every file has every key still holds.
- `say.ts`: `loadLanguage('zh')` registers the file.
- The closing lines (`closingLine.ts`) and `noSuchLanguage` name the languages with words.
- Label stripping (`toolkit.ts`, `budget.ts`) reads the label of every language with a file.
- `approvalWords.ts`: Chinese words that read as a pass or an approval.
- Nothing loaded is changed in place; the table is registered once.

## Done

- `messages/__tests__` : zh keys are all English keys with the same placeholders, none empty,
  the draft mark in file and docs, fallback to English for a missing key.
- A `--lang zh` / `language: zh` answer holds Chinese drawing words and no approval word.
- The closing line names en, es and zh.
- typecheck, lint, build, ownWords, tolerances and contract tests.

## Left undone

- The rest of the keys (checks, reports, edits) are English until a person writes them.
