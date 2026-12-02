/**
 * WRT-103: a length in feet and inches written as US drawings write it, with a space in it
 * (`23'-7 1/2"`, `23' 7 1/2"`, `7 1/2"`), is one length, though rooms text splits a line at
 * spaces. This pass joins its pieces back into one word once the line is split, so every reader
 * of a length (a size, `at`, a polygon's points, a height) reads it through `readLength` as one.
 *
 * Pieces are joined only where the first is a length still open, feet with no inch mark yet
 * (`23'`, `23'-`, `23'-7`, `23ft`) or a whole number before a fraction of an inch, and the next
 * goes on with its inches (`7`, `7"`, `7-1/2"`, `1/2"`). A point's last length is joined the same
 * way, and the next piece may carry the point on (`23'-7 1/2",0`). Nothing else is touched, so a
 * size `12' x 10'` stays three words.
 */

/** A word's text and whether it was written in quotes, as the line's reader gives it. */
interface Piece {
  readonly text: string
  readonly quoted: boolean
}

/** The fractions of an inch written as one character, which the reader takes as digits. */
export const INCH_FRACTION_CHARACTERS = '½¼¾⅛⅜⅝⅞'

/** Feet with no inch mark yet, maybe with whole inches after them: `23'`, `23'-`, `23'-7`, `23ft`. */
const OPEN_FEET = /(?:^|,)[-+]?\d+(?:\.\d+)?(?:'|ft)-?(\d+-?)?$/
/** A whole number, before a fraction of an inch: `7` in `7 1/2"`. */
const WHOLE = /(?:^|,)[-+]?\d+$/
/** A fraction of an inch with its mark, maybe a point going on: `1/2"`, `1/2in,0`. */
const FRACTION_INCH = /^\d+\/\d+(?:"|in)(?:,.*)?$/
/** The inches after open feet, with their mark: `7"`, `7.5in`, `7-1/2"`, maybe a point going on. */
const INCHES = /^\d+(?:\.\d+)?(?:-\d+\/\d+)?(?:"|in)(?:,.*)?$/

/** How many of the words from `k` on make one length: 1 when the word stands alone. */
function piecesAt(words: readonly Piece[], k: number): number {
  const plain = (j: number): string | null => (words[j] === undefined || words[j]!.quoted || 'pair' in words[j]! ? null : words[j]!.text)
  const head = plain(k)
  const next = plain(k + 1)
  if (head === null || next === null) return 1
  const feet = OPEN_FEET.exec(head)
  if (feet !== null && feet[1] === undefined) {
    // 23' 7 1/2": the whole inches, then their fraction.
    const after = plain(k + 2)
    if (/^\d+$/.test(next) && after !== null && FRACTION_INCH.test(after)) return 3
    return INCHES.test(next) ? 2 : 1
  }
  return (feet !== null || WHOLE.test(head)) && FRACTION_INCH.test(next) ? 2 : 1
}

/** The line's words with each length written with a space in it made one word. */
export function joinFeetAndInches<W extends Piece>(words: readonly W[]): W[] {
  const out: W[] = []
  let rest: W[] = [...words]
  while (rest.length > 0) {
    const n = piecesAt(rest, 0)
    const joined = { ...rest[0]!, text: rest.slice(0, n).map((w) => w.text).join(' ') }
    // A point's second length may open again after its first is joined: 23'-7 1/2",10'-6 1/4".
    if (n > 1) rest = [joined, ...rest.slice(n)]
    else {
      out.push(joined)
      rest = rest.slice(1)
    }
  }
  return out
}
