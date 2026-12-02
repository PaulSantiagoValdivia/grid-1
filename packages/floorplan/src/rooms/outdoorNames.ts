/**
 * WRT-105: a room named like outdoor space but written indoors. A room line names a patio, a
 * courtyard, a terrace, a porch, a colonnade, a loggia or a balcony and leaves out `outdoor`, so
 * Grid draws it as an indoor room: walled on every side no room faces, roofed and in the floor
 * area. The plan is written as the text says; the answer says the room is drawn indoors, names
 * the outdoor word, and gives the words that make it outdoor space (CNT-7, C26), so an agent never
 * tells the person a walled room is open to the sky.
 *
 * The word is the last word of the room's name, so "Courtyard bedroom" (a bedroom) is not asked
 * about, and a name that says the room is closed in ("Enclosed porch", "Glazed loggia", "Sun
 * porch") is not either.
 *
 * Pure: a room's words in, the answer's sentence or null out. The compiler calls it once a line.
 */
import { english, said } from '../messages/say'
import type { OutdoorKind } from '../types/floorplan'
import { outdoorWordKind } from './edges'

/** The outdoor words a room's name is read for, each with the kind of outdoor space it most often is. */
const OUTDOOR_NAMES: Readonly<Record<string, { readonly kind: OutdoorKind; readonly roofed: boolean | null }>> = {
  patio: { kind: outdoorWordKind('patio')?.kind ?? 'terrace', roofed: null },
  courtyard: { kind: 'courtyard', roofed: false },
  terrace: { kind: 'terrace', roofed: null },
  porch: { kind: 'porch', roofed: true },
  // A colonnade and a loggia are roofed and open along a side: outdoor space under a roof.
  colonnade: { kind: 'other', roofed: true },
  loggia: { kind: outdoorWordKind('loggia')?.kind ?? 'balcony', roofed: true },
  balcony: { kind: 'balcony', roofed: null },
}

/** Words in a name that say the room is closed in, so it is meant indoors. */
const CLOSED_IN: ReadonlySet<string> = new Set(['enclosed', 'glazed', 'glassed', 'closed', 'indoor', 'internal', 'sun', 'winter', 'screened'])

/** The outdoor word a room's name ends with, as written, and its entry; null when it ends with none. */
function outdoorNameOf(name: string): { readonly word: string; readonly kind: OutdoorKind; readonly roofed: boolean | null } | null {
  const words = name.toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 1)
  if (words.some((w) => CLOSED_IN.has(w))) return null
  const last = words.at(-1)
  if (last === undefined) return null
  // The word, or its plural: patios, porches, balconies.
  const single = [last, last.replace(/ies$/, 'y'), last.replace(/es$/, ''), last.replace(/s$/, '')].find((w) => Object.hasOwn(OUTDOOR_NAMES, w)) ?? null
  return single === null ? null : { word: single, ...OUTDOOR_NAMES[single]! }
}

/** A room as far as its name and where it stands go. */
export interface NamedRoom {
  readonly id: string
  readonly name: string
  readonly outdoor: OutdoorKind | null
  readonly void?: true
}

/**
 * The answer's sentence for a room named like outdoor space and written indoors, or null: a room
 * marked outdoor, a void, or a name that is no outdoor word's.
 */
export function outdoorNameIndoors(room: NamedRoom, line: number): string | null {
  if (room.outdoor !== null || room.void === true) return null
  const found = outdoorNameOf(room.name)
  if (found === null) return null
  const roofed = found.roofed === null ? '' : found.roofed ? ' roofed' : ' unroofed'
  return english(said('rooms.room.outdoorNamed', { line, room: room.id, name: room.name, word: found.word, words: `outdoor ${found.kind}${roofed}` }))
}
