/**
 * Two changes one after another as one change (CMD-69): `second` is worked out on the plan as
 * `first` leaves it (`planAfter`), and the patch returned gives the file what the two would give
 * applied in turn, so a call made of several edits (a room knocked into another, then given a new
 * use) is written once, checked once and undone once.
 *
 * - A part `first` adds and `second` changes or takes out is changed, or dropped, in `first`'s
 *   record; a part both change takes both changes, the later winning, each field as the file
 *   states it; a part either takes out is taken out.
 * - `roomsBecome` is followed through both: a room the first made part of a second, which the
 *   second made part of a third, is part of the third.
 * - The lines are the first's, then the second's.
 *
 * Only the parts the room edits write are sequenced; a patch with others (`parts`, `lists`, the
 * library, patterns, a change of the whole plan) is a programming error here, never an answer.
 *
 * Pure: two patches in, one out.
 */
import { applyPatch, emptyPatch, type Patch } from './edits'

type RawRecord = Record<string, unknown>

const NOT_SEQUENCED = ['parts', 'lists', 'addLibrary', 'swingPatterns', 'whole'] as const

const idsOf = (records: readonly RawRecord[] | undefined): Set<string> => new Set((records ?? []).map((record) => record['id'] as string))

/** Changes by id, the second's merged over the first's, leaving out the ids in `skip`. */
function changes<V extends object>(first: ReadonlyMap<string, V> | undefined, second: ReadonlyMap<string, V> | undefined, skip: ReadonlySet<string>, gone: ReadonlySet<string>): Map<string, V> {
  const out = new Map<string, V>()
  for (const [id, change] of first ?? []) if (!gone.has(id)) out.set(id, change)
  for (const [id, change] of second ?? []) if (!skip.has(id) && !gone.has(id)) out.set(id, { ...(out.get(id) ?? {}), ...change } as V)
  return out
}

/** The ids taken out by either, but not the ids `first` added (the second drops those from its records). */
function removed(first: ReadonlySet<string> | undefined, second: ReadonlySet<string> | undefined, added: ReadonlySet<string>): Set<string> {
  return new Set([...(first ?? []), ...[...(second ?? [])].filter((id) => !added.has(id))])
}

export function thenPatch(first: Patch, second: Patch): Patch {
  for (const key of NOT_SEQUENCED) if (first[key] !== undefined || second[key] !== undefined) throw new Error(`thenPatch ${key}`)
  const addedWalls = idsOf(first.addWalls)
  const addedOpenings = idsOf(first.addOpenings)
  const addedRooms = idsOf(first.addRooms)
  const addedItems = idsOf(first.addItems)
  const removeWalls = removed(first.removeWalls, second.removeWalls, addedWalls)
  const removeOpenings = removed(first.removeOpenings, second.removeOpenings, addedOpenings)
  const removeRooms = removed(first.removeRooms, second.removeRooms, addedRooms)
  const removeItems = removed(first.removeItems, second.removeItems, addedItems)
  // What the first added, as the second leaves it: the same patch applied to those records alone.
  const onAdded = applyPatch<RawRecord>(
    { walls: [...(first.addWalls ?? [])], openings: [...(first.addOpenings ?? [])], rooms: [...(first.addRooms ?? [])], items: [...(first.addItems ?? [])] },
    {
      ...emptyPatch([]),
      walls: second.walls,
      removeWalls: second.removeWalls ?? new Set(),
      openings: second.openings,
      removeOpenings: second.removeOpenings,
      rooms: second.rooms,
      removeRooms: second.removeRooms ?? new Set(),
      ...(second.items === undefined ? {} : { items: second.items }),
      ...(second.removeItems === undefined ? {} : { removeItems: second.removeItems }),
    },
  )
  const list = (key: string): RawRecord[] => (onAdded[key] as RawRecord[] | undefined) ?? []
  const become = new Map<string, string>()
  for (const [from, to] of first.roomsBecome ?? []) become.set(from, second.roomsBecome?.get(to) ?? to)
  for (const [from, to] of second.roomsBecome ?? []) if (!become.has(from)) become.set(from, to)
  const addWalls = [...list('walls'), ...(second.addWalls ?? [])]
  const addOpenings = [...list('openings'), ...(second.addOpenings ?? [])]
  const addRooms = [...list('rooms'), ...(second.addRooms ?? [])]
  const addItems = [...list('items'), ...(second.addItems ?? [])]
  const items = changes(first.items, second.items, addedItems, removeItems)
  const plan = first.plan === undefined && second.plan === undefined ? undefined : { ...(first.plan ?? {}), ...(second.plan ?? {}) }
  const guessed = [...(first.guessed ?? []), ...(second.guessed ?? [])]
  const notKept = [...(first.notKept ?? []), ...(second.notKept ?? [])]
  const extra = first.extra === undefined && second.extra === undefined ? undefined : { ...(first.extra ?? {}), ...(second.extra ?? {}) }
  return {
    walls: changes(first.walls, second.walls, addedWalls, removeWalls),
    openings: changes(first.openings, second.openings, addedOpenings, removeOpenings),
    removeOpenings,
    rooms: changes(first.rooms, second.rooms, addedRooms, removeRooms),
    said: [...first.said, ...second.said],
    ...(plan === undefined ? {} : { plan }),
    ...(items.size === 0 ? {} : { items }),
    ...(addItems.length === 0 ? {} : { addItems }),
    ...(removeItems.size === 0 ? {} : { removeItems }),
    ...(removeWalls.size === 0 ? {} : { removeWalls }),
    ...(addWalls.length === 0 ? {} : { addWalls }),
    ...(removeRooms.size === 0 ? {} : { removeRooms }),
    ...(addRooms.length === 0 ? {} : { addRooms }),
    ...(addOpenings.length === 0 ? {} : { addOpenings }),
    ...(guessed.length === 0 ? {} : { guessed }),
    ...(notKept.length === 0 ? {} : { notKept }),
    ...(become.size === 0 ? {} : { roomsBecome: become }),
    ...(extra === undefined ? {} : { extra }),
  }
}
