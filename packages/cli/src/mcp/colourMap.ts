/**
 * VEW-99: the person's own colours for `grid_view`'s colour by a fact: a map from each value to
 * the colour it is drawn in (`{ "available": "green", "reserved": "amber", "sold": "red" }`), read
 * once here. A value is matched as the key words write it, in any letter case; a colour is a
 * hex code or one of the plain names below. A value the map leaves out keeps Grid's own colour
 * for it, and the answer says so.
 */
import { ToolRefusal, type ArgSpec } from './toolkit'

/** Plain colour names a person is likely to use, as hex. */
export const COLOUR_NAMES: Readonly<Record<string, string>> = {
  green: '#2e9e4f',
  amber: '#f2a900',
  orange: '#f07d1a',
  red: '#d93a3a',
  blue: '#2f6fd6',
  yellow: '#f2d21b',
  purple: '#8a4fc7',
  pink: '#e0629b',
  teal: '#1f9d9a',
  brown: '#8a5a34',
  grey: '#9a9a9a',
  gray: '#9a9a9a',
  black: '#222222',
  white: '#ffffff',
}

const MOST = 40
const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i

/** The way a value is matched: trimmed, one space between words, lower case. */
export const valueKey = (words: string): string => words.trim().replace(/\s+/g, ' ').toLowerCase()

/** One colour as hex, or null when it is neither a hex code nor a name Grid knows. */
export function colourOf(text: string): string | null {
  const word = text.trim().toLowerCase()
  if (HEX.test(word)) return word.length === 4 ? `#${[...word.slice(1)].map((c) => c + c).join('')}` : word
  return COLOUR_NAMES[word] ?? null
}

export const COLOURS_ARG: ArgSpec = {
  type: 'object',
  description: 'For plan, with colour set to a fact or field: the colour of each value, so the drawing and its key use them (a lot status map: available green, reserved amber, sold red). A colour is a name (green, amber, red, blue, yellow, orange, purple, pink, teal, brown, grey, black, white) or a hex code. A value left out keeps Grid\'s own colour, and the answer says which.',
  examples: [{ available: 'green', reserved: 'amber', sold: 'red' }],
  schema: { type: 'object', properties: {}, additionalProperties: { type: 'string', maxLength: 20 }, minProperties: 1, maxProperties: MOST },
  read: (value) => {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new ToolRefusal('colours takes an object: each value with its colour, such as {"available": "green", "sold": "red"}.')
    const entries = Object.entries(value as Record<string, unknown>)
    if (entries.length === 0 || entries.length > MOST) throw new ToolRefusal(`colours takes 1 to ${MOST} values.`)
    const map = new Map<string, string>()
    for (const [name, colour] of entries) {
      const hex = typeof colour === 'string' ? colourOf(colour) : null
      if (hex === null) throw new ToolRefusal(`colours: ${JSON.stringify(String(colour).slice(0, 20))} for ${JSON.stringify(name.slice(0, 40))} is not a colour Grid knows: use a hex code such as #2e9e4f or one of ${Object.keys(COLOUR_NAMES).join(', ')}.`)
      map.set(valueKey(name), hex)
    }
    return map
  },
}

/** The answer's line on the person's map: the values it coloured, and the ones it did not reach either way. */
export function colourMapNote(chosen: ReadonlyMap<string, string>, groups: readonly { colour: string; words: string }[]): string {
  const seen = new Set(groups.map((g) => valueKey(g.words)))
  const unused = [...chosen.keys()].filter((key) => !seen.has(key))
  const rest = groups.filter((g) => !chosen.has(valueKey(g.words)))
  return [
    'Your colours were used for the values they name.',
    rest.length === 0 ? '' : `Left to Grid's own colours, as colours does not name them: ${rest.map((g) => JSON.stringify(g.words)).join(', ')}.`,
    unused.length === 0 ? '' : `No part on this floor has: ${unused.map((v) => JSON.stringify(v)).join(', ')}.`,
  ].filter((part) => part !== '').join(' ')
}
