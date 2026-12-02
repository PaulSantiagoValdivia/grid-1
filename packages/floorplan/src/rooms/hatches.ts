/**
 * WRT-109: a serving hatch written on a line of its own:
 *
 *   hatch <id> ["<name>"] between <room> and <room> | in <room> <side>, <place>, <w> wide [, sill <m>, head <m> | height <m>]
 *
 * is the window line of the `hatch` kind (`window <id> ..., hatch`): a lined hole with its sill and
 * head and no glass, between two rooms by design, so it is never said to be a window between rooms.
 * Its sill and height default as a window's do; `head <m>`, on any door or window line, is the
 * height of its top above the floor.
 *
 * Pure: words in, words out. The compiler calls it where it reads a door, window or opening line.
 */

/** The word a hatch line starts with. */
export const HATCH_LINE_WORD = 'hatch'

/** A `hatch` line's words as the window line it is; any other line's words as they are. */
export function hatchAsWindow(words: readonly string[]): string[] {
  if (words[0] !== HATCH_LINE_WORD) return [...words]
  const rest = words.slice(1)
  return ['window', ...rest, ...(rest.at(-1) === HATCH_LINE_WORD ? [] : [HATCH_LINE_WORD])]
}
