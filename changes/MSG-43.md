# 2026-11-30: a draft Simplified Chinese message file, and answers that name the languages Grid has (MSG-43)

## For people

- A plan or a command set to Chinese (`zh`) now gets the label, the drawing's key and notes and the
  sheet's title block in Simplified Chinese. This is a first draft, in part and not reviewed by a
  person; every other sentence is still in English.
- When a language has no words, the one line the answer closes with now names the languages Grid
  has words for (English, Spanish, and Chinese as a draft), as well as the way to give your own.

## For agents

- `display.language: "zh"`, `--lang zh` and a tool's `language: "zh"` load `zh.ts`: the keys it has
  are in Chinese, any other key in English (the line at the end of an answer says how many). Words
  in the plan's `display.words` still win over the file.
- The closing lines `tool.answer.lacked` and `tool.answer.noSuchLanguage` take a `{languages}` value
  naming the languages with words. No new code in the record.
