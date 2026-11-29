# 2026-11-29: a language Grid lacks is answered in English, and says so (MSG-39)

## For people

- Asking for a language Grid has no words in no longer fails: the answer comes in English, or in
  the words your plan keeps for that language, with one line saying so and naming the language.
  This holds for a language tag (`de`) and for a word that is no tag (`german`), in every tool
  that reads or changes a plan and in `grid check`, `describe`, `draw` and `sheet` (MSG-39).

## For agents

- A `language` that is no language tag is no longer refused (and `grid_view` and `grid_describe`
  no longer answer that something went wrong inside Grid): the call is made in English, and its
  last line quotes the word and asks for a tag (`tool.answer.noSuchLanguage`). A write made with
  one records no language on the plan. `grid_set_plan` and `grid_words`, which write the language
  into the plan, still refuse it, now both quoting the word.
- A tag Grid ships no words for closes an answer with one line that names it, never two:
  the hint about `grid_words`, else, from a tool whose own sentences are not in the message
  files, `tool.answer.lacked`. Spanish is as before.
- On an answer that is rooms text (`grid_describe as=rooms`) that closing line is a `#` comment,
  and on a CSV table (`format=csv`) a row of one quoted cell, so the answer still reads back.
- `grid check`, `describe`, `draw` and `sheet`: `--lang` with a word that is no tag runs in
  English; for it, and for words said in English for want of the language's own, one line goes to
  standard error. Standard output is as before.
- No new code in the record.
