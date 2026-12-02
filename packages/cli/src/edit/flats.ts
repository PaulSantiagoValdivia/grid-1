/**
 * Rooms already written grouped into a flat (WRT-105, `grid_group_flat`): a patch of the plan's
 * own `flats` (C18), and of `flatTypes` when a flat names a type the plan does not state yet, as
 * every change is. A flat is given by its id, its rooms by id, and optionally its name and type,
 * from the call's arguments or as rooms text's flat lines (`flatOfLine` in `rooms/flatLines.ts`),
 * so a call and a `flat` line group the same rooms.
 *
 * A flat already listed is grouped again: it holds the rooms given now. A room already in another
 * flat leaves it, and a flat left with no room is taken off; each is said. The flats named in
 * `remove` are taken off first: their rooms stay, in no flat. One room the plan does not have, or
 * named twice, refuses the whole call with nothing written.
 *
 * No wall changes: the walls between two flats stay as the plan has them (rooms text makes the
 * walls between flats it writes separating walls; `grid_set` sets a wall's kind).
 */
import { english, joined, said, type Said } from '@ongrid/floorplan/messages'
import type { FlatWords } from '@ongrid/floorplan/rooms'
import { likelyMeant } from '@ongrid/floorplan/types/nearest'
import type { Flat, FlatType } from '@ongrid/floorplan/types/floorplan'
import type { Survey } from '../quantities/survey'
import { emptyPatch, type Patch } from './edits'
import { EditRefused } from './refused'

export interface GroupFlatRequest {
  /** The flats to group, in order, each with where it came from, to lead a refusal (`lines[2]`, `The flat`). */
  readonly add: readonly { readonly words: FlatWords; readonly type?: string; readonly from: string }[]
  /** Flats to take off, by id: their rooms stay, in no flat. */
  readonly remove: readonly string[]
}

/** How many ids a refusal lists before it counts the rest. */
const LISTED = 20

const listed = (words: readonly string[]): string => `${words.slice(0, LISTED).join(', ')}${words.length > LISTED ? ` (+${words.length - LISTED})` : ''}`
const refuse = (sentence: Said): never => {
  throw new EditRefused(english(sentence))
}

/** The plan's flats with the ones named taken off and the ones given grouped, a line for each. */
export function groupFlat(survey: Survey, request: GroupFlatRequest): Patch {
  const plan = survey.plan
  if (request.add.length === 0 && request.remove.length === 0) refuse(said('edit.flat.nothing'))
  let flats: Flat[] = (plan.flats ?? []).map((flat) => ({ ...flat, rooms: [...flat.rooms] }))
  const types: FlatType[] = [...(plan.flatTypes ?? [])]
  const lines: string[] = []
  for (const id of request.remove) {
    if (!flats.some((flat) => flat.id === id)) refuse(flats.length === 0 ? said('edit.flat.unknown.none', { flat: id }) : said('edit.flat.unknown', { flat: id, list: listed(flats.map((f) => f.id)) }))
    flats = flats.filter((flat) => flat.id !== id)
    lines.push(english(said('edit.flat.removed', { flat: id })))
  }
  const roomIds = plan.rooms.map((room) => room.id)
  const known = new Set(roomIds)
  const grouped = new Set<string>()
  for (const { words, type, from } of request.add) {
    for (const room of words.rooms) {
      if (!known.has(room)) {
        const meant = likelyMeant(room, roomIds)
        refuse(said('edit.flat.unknownRoom', { from, flat: words.id, room, nearest: meant === null ? '' : said('edit.flat.nearest', { nearest: meant }) }))
      }
      if (grouped.has(room)) refuse(said('edit.flat.twice', { from, flat: words.id, room }))
      grouped.add(room)
    }
    // A room in another flat leaves it; a flat left with none is taken off.
    for (const other of flats) {
      if (other.id === words.id) continue
      const leaving = other.rooms.filter((room) => words.rooms.includes(room))
      if (leaving.length === 0) continue
      other.rooms = other.rooms.filter((room) => !words.rooms.includes(room))
      lines.push(english(said(other.rooms.length === 0 ? 'edit.flat.emptied' : 'edit.flat.left', { rooms: joined(leaving, 'join.comma', 'join.and'), other: other.id, flat: words.id })))
    }
    flats = flats.filter((flat) => flat.rooms.length > 0)
    if (type !== undefined && !types.some((t) => t.id === type)) {
      types.push({ id: type })
      lines.push(english(said('edit.flat.typeAdded', { type })))
    }
    const before = flats.find((flat) => flat.id === words.id)
    const flat: Flat = {
      ...(before ?? {}),
      id: words.id,
      ...(words.name === undefined ? {} : { name: words.name }),
      ...(type === undefined ? {} : { type }),
      rooms: [...words.rooms],
    }
    if (before === undefined) flats.push(flat)
    else flats = flats.map((f) => (f.id === words.id ? flat : f))
    const values = { flat: words.id, count: words.rooms.length, rooms: joined([...words.rooms], 'join.comma', 'join.and') }
    lines.push(english(said(before === undefined ? 'edit.flat.grouped' : 'edit.flat.regrouped', values)))
  }
  return {
    ...emptyPatch(lines),
    plan: { flats: flats.length === 0 ? null : flats, ...(types.length === (plan.flatTypes ?? []).length ? {} : { flatTypes: types }) },
    extra: { flats: flats.map((flat) => ({ id: flat.id, ...(flat.name === undefined ? {} : { name: flat.name }), rooms: flat.rooms })), removed: [...request.remove] },
  }
}
