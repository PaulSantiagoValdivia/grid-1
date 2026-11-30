# MSG-39: a language Grid lacks is answered in English, and says so

## Outcome

Asking any tool, or `grid check`, `describe`, `draw` or `sheet`, for a language Grid lacks never
fails for that reason. The answer comes in English (or the plan's own words, MSG-24) with one line
saying so that names the language asked.

Two ways to lack a language:

- a language tag Grid ships no file for (`de`). It was answered already, but a tool whose own
  sentences are not in the message files closed with a line that named no language, an answer
  could close with two lines, and the commands said nothing;
- a word that is no language tag (`german`, `Deutsch`). It was refused, and `grid_view` and
  `grid_describe` answered "Something went wrong inside Grid".

## Design

- `command/language.ts`: `askedLanguage` reads a word that is no tag as English instead of
  refusing it; `unknownLanguage` gives that word.
- `mcp/answerLanguage.ts`: `closingLine`, the one line an answer closes with, for the server and
  the commands: the hint about the plan's missing words, else the line that the answer's own words
  are in English. A lacked language is named (`tool.answer.lacked`); Spanish keeps MSG-34's line.
- `mcp/serveTools.ts`: a call whose `language` is no tag is made in English and closes with
  `tool.answer.noSuchLanguage`, which quotes the word.
- `grid_set_plan` and `grid_words` still refuse a word that is no tag: they write the language
  into the plan, which holds only tags, and a change must not drop what it was asked to write.
- `command/main.ts`: the four commands with `--lang` print the same line on standard error, so
  standard output (JSON, SVG) is as it was.
- No guessing of a tag from a language's name: the line says to give the tag.
- New keys in `en.ts` and `es.ts`. No new code, tolerance or convention.

## Done

- `mcp/__tests__/answerLanguage.test.ts` and `command/__tests__/language.e2e.test.ts`: every tool
  with a `language` of its own and some without answer a lacked tag and a word that is no tag
  with no error and exactly one closing line naming it; the two writing tools refuse cleanly.
- Typecheck, lint, the tests of `packages/cli` and `packages/floorplan/src/messages`, the
  tolerances test and the scoreboard.
