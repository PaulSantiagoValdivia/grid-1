/**
 * WRT-105: the walls between two homes in rooms text, separating walls (C23) with their own
 * thickness:
 *
 *   walls outside <t> [separating <t>] inside <t> [interior|partition|separating] [height <h>]
 *
 * `separating <t>` on the walls line is how thick a wall between two flats is: a party wall, as the
 * person gives it (`walls outside 365mm separating 240mm inside 115mm`). A bare `separating` is
 * still the kind word it was (every inside wall of the inside thickness that kind), as the
 * read-back writes it.
 *
 * A room belongs to a flat when it is placed as part of a flat type (CNT-4), on any of its storeys
 * (WRT-94), or when a `flat` line names it (`flatLines.ts`); each flat has its own key. Between
 * two rooms of different flats the compiler sets the rooms apart by the separating thickness when
 * the walls line states one, and gives the wall the kind `separating` unless a wall line states
 * another. With none stated the wall is a separating wall of the inside thickness, said once.
 *
 * Pure: words in, words and keys out. The compiler calls it.
 */
import { english, joined, num, said } from '../messages/say'
import { f2, isNumberWord } from './words'

/** How many pairs of flats the answer's line names before it counts the rest. */
const PAIRS_SHOWN = 3

/** The walls line's word for the thickness of walls between homes, and the kind of those walls. */
export const SEPARATING = 'separating'

/** The walls line's form, as its refusals show it. */
export const WALLS_LINE_FORM = 'walls outside <t> [separating <t>] inside <t> [interior|partition] [height <h>]'

/** One room as far as its flat goes: the key of the flat it is in, when it is in one. */
export interface InFlat {
  readonly flat?: string
}

/**
 * A walls line's words with `separating <t>` taken out: the thickness word, or null when the
 * line gives none (a bare `separating` stays among the words, the kind). Refused by the caller
 * when the line gives it twice (`twice`).
 */
export function takeSeparating(words: readonly string[]): { readonly words: string[]; readonly thickness: string | null; readonly twice: boolean } {
  const rest: string[] = []
  let thickness: string | null = null
  let twice = false
  for (let i = 0; i < words.length; i++) {
    const word = words[i]!
    const next = words[i + 1]
    if (word === SEPARATING && next !== undefined && isNumberWord(next)) {
      if (thickness !== null) twice = true
      thickness = next
      i++
      continue
    }
    rest.push(word)
  }
  return { words: rest, thickness, twice }
}

/** Whether two rooms are in two different flats, so the wall between them is a separating wall. */
export function flatsApart(a: InFlat, b: InFlat): boolean {
  return a.flat !== undefined && b.flat !== undefined && a.flat !== b.flat
}

/**
 * The thickness between two rooms of different flats: the walls line's separating thickness, or
 * null when it states none (the inside thickness then holds, as before).
 */
export function separatingGap(a: InFlat, others: readonly InFlat[], separating: number | null): number | null {
  if (separating === null || others.length === 0) return null
  return others.every((other) => flatsApart(a, other)) ? separating : null
}

/**
 * The answer's one line when walls between flats were written with no separating thickness: they
 * are separating walls of the inside thickness, and the words that give them their own.
 */
export function separatingUnstated(pairs: readonly string[], inside: number): string {
  const shown = pairs.slice(0, PAIRS_SHOWN)
  const list = joined([...shown], 'join.comma', 'join.and')
  return english(
    said('rooms.separating.unstated', {
      pairs: pairs.length > shown.length ? said('rooms.separating.more', { list, count: pairs.length - shown.length }) : list,
      inside: num(f2(inside)),
      form: WALLS_LINE_FORM,
    })
  )
}
