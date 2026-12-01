# 2026-11-30: a draft French message file (MSG-41)

## For people

- Grid now writes in French: ask for `fr` (or set `display.language` to `fr`) and the label, the room-use labels, the ground floor's name and the sheet's own words (headings, schedules, notes, the access page, the drawing's key and facades) come out in French, with a decimal comma. The file is a draft translation, not reviewed by a person; the sentences not yet translated are said in English, as before, never in Spanish.

## For agents

- `language: "fr"` is shipped beside `en` and `es`: use it for a French-speaking person, and do not ask for `es` in its place. The French file is marked `draft translation, not reviewed`. Sentences of the findings, edits and descriptions not yet in French come back in English. French words that read as a pass or an approval are refused as the English and Spanish ones are. No new code in the record.
