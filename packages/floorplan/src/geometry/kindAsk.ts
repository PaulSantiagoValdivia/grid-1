/**
 * ARE-85: rooms written as a home's, named as no home's room is, in a plan that does not say what
 * kind of building it is. A bed bay written as a bedroom would otherwise be held to every measure
 * of a home. While there is one, the plan is not read as a home and the checks ask for the kind.
 * Only the room's own name is read, and only to ask: no use is ever changed or guessed.
 *
 * Pure: a plan in, its rooms out.
 */
import { DEFAULT_FLOOR_ID, type FloorPlan, type Room } from '../types/floorplan'
import { floorBuilding } from './floors'

/** The uses a home's measures are read from: where people sleep, sit and eat. */
const HOME_ROOM_USES: readonly string[] = ['bedroom', 'living', 'dining']

/** Words that name a room of a ward or a clinic wherever they stand in its name, as whole words. */
const CARE_WORDS: ReadonlySet<string> = new Set(['icu', 'itu', 'hdu', 'nicu', 'picu', 'uci', 'ward', 'wards', 'isolation', 'aislamiento', 'patient', 'patients', 'triage', 'resus', 'resuscitation'])

/**
 * Whether a room's name is one no home's room has. "Bay" is also part of a home's window, so it
 * counts only after "bed", as the last word, or before a number or one letter ("Bed bay",
 * "Bay 3", "Bay A"), never as in "Bay window room". A ward robe is no ward.
 */
export function namedAsNoHome(roomName: string): boolean {
  const words = roomName
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    // "Bay3" and "ICU2" are two words each.
    .replace(/(\p{L})(?=\p{N})/gu, '$1 ')
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word !== '')
  return words.some((word, i) => {
    const next = words[i + 1]
    if (word === 'bay' || word === 'bays') {
      const before = words[i - 1]
      return before === 'bed' || before === 'beds' || next === undefined || /^(\d+|\p{L})$/u.test(next)
    }
    return CARE_WORDS.has(word) && !(word === 'ward' && (next === 'robe' || next === 'robes'))
  })
}

/**
 * The rooms that make Grid ask what the building is: each used as a bedroom, living or dining
 * room, named as no home's room is, on a floor with no stated kind of building. In plan order.
 */
export function roomsNamedAsNoHome(plan: Pick<FloorPlan, 'rooms' | 'building' | 'floors'>): Room[] {
  return plan.rooms.filter(
    (room) =>
      room.use !== undefined &&
      HOME_ROOM_USES.includes(room.use) &&
      floorBuilding(plan, room.floor ?? DEFAULT_FLOOR_ID) === undefined &&
      namedAsNoHome(room.name),
  )
}
