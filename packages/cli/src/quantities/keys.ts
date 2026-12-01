/**
 * ARE-108: a hotel's keys, and the staff rooms that are no guest's bedroom.
 *
 * - A key is a door a guest is given: one per flat the plan lists (`planFlats`), unless the flat's
 *   type states another number (`flatTypes[].keys`, a suite with a lock-off room is two). A flat
 *   that states no type, or a type the plan does not state, is one key.
 * - The keys are given in all and per type, each type with its flats, its keys, its net area and
 *   the floor of the outdoor spaces its flats hold, as `grid_areas` measures a flat
 *   (`planAreas`). Nothing is read from the rooms' names to count a key.
 * - A staff room is a room used as one (`staff`), or one whose own name or room type says it is
 *   the staff's or back of house ("Staff accommodation", "BOH dormitory"). A bedroom that is a
 *   staff room is no guest's bedroom: the bedroom counts of a flat, the mix and the sheet's cover
 *   leave it out, and the schedule names it. Its use is never changed: the words are read only to
 *   leave it out of a count of guests' rooms, as `kindAsk.ts` reads a name only to ask.
 *
 * Grid's own way of counting what the plan states, citing no document. Pure: a survey in, plain
 * data out.
 */
import { planFlatTypes } from '@ongrid/floorplan/geometry'
import type { Room } from '@ongrid/floorplan/types/floorplan'
import { planAreas } from './areas'
import type { Survey } from './survey'

/** Words that make a room the staff's wherever they stand in its name or room type, as whole words. */
const STAFF_WORDS: ReadonlySet<string> = new Set(['staff', 'boh', 'crew', 'employee', 'employees', 'personnel'])

/** A room's name or room type cut into plain lower-case words. */
function wordsOf(text: string): string[] {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word !== '')
}

/** Whether the words hold a staff word, or "back of house". */
function saysStaff(text: string | undefined): boolean {
  if (text === undefined) return false
  const words = wordsOf(text)
  return words.some((word, i) => STAFF_WORDS.has(word) || (word === 'back' && words[i + 1] === 'of' && words[i + 2] === 'house'))
}

/** Whether a room is the staff's or back of house: used as a staff room, or named or typed as one. */
export function staffRoom(room: Pick<Room, 'name' | 'use' | 'roomType'>): boolean {
  return room.use === 'staff' || saysStaff(room.name) || saysStaff(room.roomType)
}

/** Whether a room is a guest's or a household's bedroom: used as a bedroom, and no staff room. */
export function guestBedroom(room: Pick<Room, 'name' | 'use' | 'roomType'>): boolean {
  return room.use === 'bedroom' && !staffRoom(room)
}

/** One type's keys. */
export interface KeysByType {
  /** The type's id; null for the flats that state none. */
  readonly type: string | null
  readonly name: string
  readonly flats: number
  /** The keys a flat of it is: the type's own figure, else one. */
  readonly each: number
  /** Whether the type states its keys. */
  readonly stated: boolean
  readonly keys: number
  /** The net area of its flats, in m², as grid_areas measures a flat. */
  readonly net: number
  /** The floor of the outdoor spaces its flats hold, in m², in none of its other figures. */
  readonly outdoor: number
}

export interface PlanKeys {
  /** The keys of every flat on the floors given. */
  readonly total: number
  /** The flats they are in. */
  readonly flats: number
  /** By type: the plan's flat types in their order, then any type named but not stated, then the flats with none. */
  readonly byType: readonly KeysByType[]
  /** Whether any flat type states its keys. */
  readonly stated: boolean
  /** The rooms used as bedrooms that are staff rooms, by id, in plan order: in no count of bedrooms. */
  readonly staffBedrooms: readonly string[]
}

/** The plan's keys, from its flats list, and the bedrooms left out of its counts as staff rooms. */
export function planKeys(survey: Survey, options: { floors?: readonly string[] } = {}): PlanKeys {
  const areas = planAreas(survey, options.floors === undefined ? {} : { floors: options.floors })
  const stated = planFlatTypes(survey.plan)
  const kinds: { type: string | null; name: string; keys: number | null }[] = [
    ...stated.map((t) => ({ type: t.id, name: t.name, keys: t.keys })),
    ...[...new Set(areas.flats.map((f) => f.type).filter((type): type is string => type !== null && !stated.some((t) => t.id === type)))].map((type) => ({ type, name: type, keys: null })),
    ...(areas.flats.some((f) => f.type === null) ? [{ type: null, name: 'no type', keys: null }] : []),
  ]
  const byType = kinds.map(({ type, name, keys }): KeysByType => {
    const of = areas.flats.filter((f) => f.type === type)
    const each = keys ?? 1
    return {
      type,
      name,
      flats: of.length,
      each,
      stated: keys !== null,
      keys: of.length * each,
      net: of.reduce((sum, f) => sum + f.net, 0),
      outdoor: of.reduce((sum, f) => sum + (f.outdoor?.area ?? 0), 0),
    }
  })
  return {
    total: byType.reduce((sum, t) => sum + t.keys, 0),
    flats: areas.flats.length,
    byType,
    stated: stated.some((t) => t.keys !== null),
    staffBedrooms: survey.plan.rooms.filter((room) => room.use === 'bedroom' && staffRoom(room)).map((room) => room.id),
  }
}

/** Whether the keys are said: on a plan that lists flats and says it is a hotel, or one whose flat types state keys. */
export function keysShown(plan: Survey['plan']): boolean {
  if ((plan.flats ?? []).length === 0) return false
  const hotel = plan.building === 'hotel' || (plan.floors ?? []).some((floor) => floor.building === 'hotel')
  return hotel || (plan.flatTypes ?? []).some((type) => type.keys !== undefined)
}
