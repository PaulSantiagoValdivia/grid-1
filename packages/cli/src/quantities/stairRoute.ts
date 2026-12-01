/**
 * CMD-102: where a route for a body of a given width meets a stair, and where a refuge ends it.
 *
 * A stair is not measured for width: a body or trolley is followed on its floor only. So a way that
 * ends in a stair room, or runs through one, does not "get through" it, and the answer says so. A
 * refuge mark (an item of kind `refuge`) standing in a room on the way ends the route there: the
 * body reaches the refuge and is not followed on. The refuge is found by where the middle of the
 * item stands, in the smallest room of its floor that holds it, as every count of the items does.
 *
 * Pure: a survey and the rooms of a way in, plain data out.
 */
import { area, floorOf, pointInPolygon } from '@ongrid/floorplan/geometry'
import type { Survey } from './survey'
import { stairJoins } from './measure'

/** What a way meets: a refuge it ends at, a stair it ends at, or a stair it runs through. */
export interface Meeting {
  readonly kind: 'refuge' | 'stair-end' | 'stair-through'
  /** The room: the refuge's, or the stair's. */
  readonly room: string
  /** The refuge marks standing in it, by id; empty for a stair. */
  readonly refuges: readonly string[]
  /** True when the room that holds the refuge is also a stair. */
  readonly onStair: boolean
}

const stairCache = new WeakMap<Survey, ReadonlySet<string>>()
const refugeCache = new WeakMap<Survey, ReadonlyMap<string, readonly string[]>>()

const keyOf = (floor: string, room: string): string => `${floor}|${room}`

/** The rooms that are a stair, as `floor|room`: used as one, or an end of a stair the plan joins its floors by. A lift is not. */
function stairRooms(survey: Survey): ReadonlySet<string> {
  const known = stairCache.get(survey)
  if (known) return known
  const found = new Set<string>()
  for (const room of survey.rooms) if (room.facts.use === 'stair') found.add(keyOf(room.facts.floor, room.facts.id))
  for (const join of stairJoins(survey.plan, false).joins) {
    found.add(keyOf(join.lower.floor, join.lower.room))
    found.add(keyOf(join.upper.floor, join.upper.room))
  }
  stairCache.set(survey, found)
  return found
}

/** The refuge marks of each room, by `floor|room`, in the plan's order. */
function refugeRooms(survey: Survey): ReadonlyMap<string, readonly string[]> {
  const known = refugeCache.get(survey)
  if (known) return known
  const found = new Map<string, string[]>()
  for (const item of survey.plan.items ?? []) {
    if (item.kind !== 'refuge') continue
    const at = { x: item.at[0], y: item.at[1] }
    const floor = floorOf(item)
    let best: { id: string; size: number } | null = null
    for (const room of survey.rooms) {
      if (room.facts.floor !== floor || room.polygon.length < 3) continue
      if (!pointInPolygon(at, room.polygon, room.holes)) continue
      const size = area(room.polygon)
      if (best === null || size < best.size) best = { id: room.facts.id, size }
    }
    if (best === null) continue
    const key = keyOf(floor, best.id)
    found.set(key, [...(found.get(key) ?? []), item.id])
  }
  refugeCache.set(survey, found)
  return found
}

/**
 * What the way through `rooms` (ids, in order, on `floor`) meets first: a room holding a refuge
 * ends it there; else a stair room, at its end when it is the last room and through it when not.
 * Null when the way meets neither.
 */
export function meetsOnWay(survey: Survey, floor: string, rooms: readonly string[]): Meeting | null {
  const stairs = stairRooms(survey)
  const refuges = refugeRooms(survey)
  for (let i = 0; i < rooms.length; i++) {
    const key = keyOf(floor, rooms[i]!)
    const here = refuges.get(key)
    const onStair = stairs.has(key)
    if (here !== undefined) return { kind: 'refuge', room: rooms[i]!, refuges: here, onStair }
    if (onStair) return { kind: i === rooms.length - 1 ? 'stair-end' : 'stair-through', room: rooms[i]!, refuges: [], onStair }
  }
  return null
}
