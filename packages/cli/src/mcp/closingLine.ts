/**
 * MSG-39: the one line about its language that an answer closes with, for the tool server and for
 * the commands that take `--lang`. A module of its own, importing nothing of either.
 */
import { DEFAULT_LANGUAGE, hasWording, isLanguage, languagesGridHas, name, say, type HeardKeys, type Language } from '@ongrid/floorplan/messages'

/**
 * MSG-24: the one line a tool's answer adds when some of Grid's words it printed in a language
 * had no word there and were said in English. Null when none was.
 */
function wordsHint(keys: HeardKeys): string | null {
  for (const [language, said] of keys) {
    const missing = [...said].filter((key) => !hasWording(language, key)).length
    if (missing === 0) continue
    return missing === said.size
      ? `Grid has no words in ${JSON.stringify(language)} for this plan, so its own words here are in English (Grid has words in ${languagesGridHas()}): grid_words with language ${JSON.stringify(language)} and an output lists them to translate, and writes yours into the plan.`
      : `${missing} of the ${said.size} words of Grid's here have no word in ${JSON.stringify(language)} and are in English: grid_words with language ${JSON.stringify(language)} and an output lists them.`
  }
  return null
}

/** MSG-34: keys that frame an answer (a note about it, the language a write recorded) and say nothing of whether its own words are in the language. */
const FRAME_KEYS: readonly string[] = ['tool.answer.', 'tool.budget.', 'write.language.']

/**
 * MSG-34: the one line an answer in a language other than English closes with when it said none of
 * its own words in it: its sentences are still English, and the codes and figures are the same in
 * every language. MSG-39: a language Grid ships no words for is named.
 */
function notInLanguage(language: Language, keys: HeardKeys): string | null {
  if (language === DEFAULT_LANGUAGE || [...(keys.get(language) ?? [])].some((key) => !FRAME_KEYS.some((prefix) => key.startsWith(prefix)))) return null
  return isLanguage(language) ? say(language, 'tool.answer.inEnglish') : say(language, 'tool.answer.lacked', { language: name(language), languages: languagesGridHas() })
}

/**
 * MSG-39: the one line about its language an answer closes with, or null: the plan's missing words
 * for a language it was said in (MSG-24), else that its own words are in English.
 */
export function closingLine(language: Language, keys: HeardKeys): string | null {
  return wordsHint(keys) ?? notInLanguage(language, keys)
}

/** MSG-39: the line for a word that is no language tag: the answer is in English, and the word is named. */
export function unknownLanguageLine(word: string): string {
  return say(DEFAULT_LANGUAGE, 'tool.answer.noSuchLanguage', { language: name(word), languages: languagesGridHas() })
}
