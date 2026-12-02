/**
 * WRT-104: a door's or window's kind as agents write it on a rooms text line, when that is not
 * one of Grid's kind words alone:
 *
 *   door|window ... , double acting | two-way          the `double-acting` kind: one leaf that
 *                                                      swings into the rooms on both faces
 *   door|window ... , sliding double | double sliding | bypass
 *                                                      the `sliding` kind: two leaves (a door's) or
 *                                                      panes (a window's) that slide past each
 *                                                      other, a fusuma, a shoji, a wardrobe's doors
 *                                                      or a patio's sashes
 *
 * A phrase is matched at a word of the line, the longest first, so `double acting` is one kind
 * and not `double` and a word left over. The answer says once what the phrase was read as.
 *
 * Pure: words in, a kind out. The compiler calls it from `openingWords`.
 */
import type { OpeningKind } from '../types/floorplan'
import { english, said } from '../messages/say'

/** A kind written in other words: the words, in order, and the kind they are read as. */
interface KindPhrase {
  readonly words: readonly string[]
  readonly kind: OpeningKind
}

const PHRASES: readonly KindPhrase[] = [
  { words: ['double', 'acting'], kind: 'double-acting' },
  { words: ['two-way'], kind: 'double-acting' },
  { words: ['sliding', 'double'], kind: 'sliding' },
  { words: ['double', 'sliding'], kind: 'sliding' },
  { words: ['sliding-double'], kind: 'sliding' },
  { words: ['double-sliding'], kind: 'sliding' },
  { words: ['bypass'], kind: 'sliding' },
  { words: ['by-pass'], kind: 'sliding' },
  { words: ['bypass', 'sliding'], kind: 'sliding' },
  { words: ['sliding', 'bypass'], kind: 'sliding' },
]

/** The kind a phrase starting at `t[i]` names, the words it takes and the phrase as written; null when none starts there. */
export function kindPhrase(t: readonly string[], i: number): { readonly kind: OpeningKind; readonly taken: number; readonly written: string } | null {
  let best: KindPhrase | null = null
  for (const phrase of PHRASES) {
    if (phrase.words.every((word, k) => t[i + k] === word) && (best === null || phrase.words.length > best.words.length)) best = phrase
  }
  return best === null ? null : { kind: best.kind, taken: best.words.length, written: best.words.join(' ') }
}

/** The answer's line for a kind written as a phrase: what it was read as. */
export function kindPhraseSaid(line: number, written: string, kind: OpeningKind): string {
  return english(said('rooms.kindPhrase', { line, written, kind }))
}

/** WRT-104: a double-acting door opens to both faces, so the face a line says it opens to is not kept. */
export function swingsBothWaysSaid(line: number, id: string): string {
  return english(said('rooms.kindPhrase.bothWays', { line, id }))
}
