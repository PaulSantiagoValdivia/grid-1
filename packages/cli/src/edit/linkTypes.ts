/**
 * LVL-37: typical floors and unit types named, parts kept as a copy's own, one unit taken out of
 * some copies, and a type forgotten: the changes behind `grid_link`. Each writes the plan's
 * `floorTypes` or `unitTypes` (or takes rooms out) as one patch through `writeChange`; the copies
 * themselves are found by `geometry/linked.ts` and changes are carried to them by `linked.ts`.
 *
 * Pure: no file is read or written here. A change that can't be made is refused with `EditRefused`.
 */
import { floorOf, pointInPolygon, type FloorPlan } from '@ongrid/floorplan/geometry'
import { floorsInRange, LinkedParts, type LinkedList } from '@ongrid/floorplan/geometry/linked'
import { english, said as sentence, type MessageKey, type Value } from '@ongrid/floorplan/messages'
import { UNIT_MIRRORS, type FloorType, type UnitMirror, type UnitPlacement, type UnitType } from '@ongrid/floorplan/types/floorplan'
import type { Survey } from '../quantities/survey'
import { emptyPatch, listed, type Patch } from './edits'
import { EditRefused } from './refused'

const say = (key: MessageKey, values?: Record<string, Value>): string => english(sentence(key, values))
const refuse = (key: MessageKey, values?: Record<string, Value>): never => {
  throw new EditRefused(say(key, values))
}
const quotedList = (ids: readonly string[], max = 6): string => listed(ids.map((id) => `"${id}"`), max)

/** What `grid_link` is asked to do. */
export const LINK_ACTIONS = ['floors', 'unit', 'own', 'share', 'remove', 'unlink'] as const
export type LinkAction = (typeof LINK_ACTIONS)[number]

export interface LinkRequest {
  readonly action: LinkAction
  /** The type's id: made from the name when a new type is named without one. */
  readonly id?: string
  readonly name?: string
  /** A floor range: `l04-l33`, `f1,f3,l10-l12`, `all`. */
  readonly floors?: string
  /** For `floors`: only these rooms of the first floor are typical (a core). For `remove`: the rooms taken out. */
  readonly rooms?: readonly string[]
  /** For `unit`: each placement as `<id>: <room> <room> ... [mirror east-west|north-south]`. */
  readonly placements?: readonly string[]
  /** For `remove`: the placement of the unit type `id` taken out. */
  readonly placement?: string
  /** For `own` and `share`: the parts. */
  readonly parts?: readonly string[]
}

const slug = (name: string): string => name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'type'

/** The plan's floor types and unit types as the file has them, for the patch to write back whole. */
const floorTypesOf = (plan: FloorPlan): FloorType[] => [...(plan.floorTypes ?? [])]
const unitTypesOf = (plan: FloorPlan): UnitType[] => [...(plan.unitTypes ?? [])]

/** A floor range read, or refused naming the words no floor answers to. */
function floorsOf(plan: FloorPlan, range: string): string[] {
  const read = floorsInRange(plan, range)
  if ('unknown' in read) {
    return refuse('edit.link.unknownFloors', { words: quotedList(read.unknown), floors: quotedList(plan.floors?.map((f) => f.id) ?? [], 12) })
  }
  return read.floors
}

/** Parts of each copy that do not stand as the first copy's do, by copy. */
function differences(plan: FloorPlan, kind: 'floor' | 'unit', id: string): Array<{ copy: string; parts: string[] }> {
  const linked = new LinkedParts(plan)
  const group = linked.groups.find((g) => g.kind === kind && g.id === id)
  if (group === undefined) return []
  const first = group.copies[0]!
  const lists: LinkedList[] = ['walls', 'rooms', 'openings', 'items']
  const ofFirst: Array<{ list: LinkedList; id: string }> = []
  for (const list of lists) {
    const parts: Array<{ id: string }> = list === 'walls' ? plan.walls : list === 'rooms' ? plan.rooms : list === 'openings' ? plan.openings : plan.items ?? []
    for (const part of parts) if (linked.homesOf(list, part.id).some((home) => home.group === group && home.copy === first)) ofFirst.push({ list, id: part.id })
  }
  const out: Array<{ copy: string; parts: string[] }> = []
  for (const copy of group.copies.slice(1)) {
    const missing = ofFirst.filter((part) => !linked.copiesOf(part.list, part.id).some((c) => c.group === group.id && c.copy === copy.id)).map((part) => part.id)
    if (missing.length > 0) out.push({ copy: copy.id, parts: missing })
  }
  return out
}

/** A typical floor named over a range of floors, or one already named given new floors or rooms. */
function nameFloors(survey: Survey, request: LinkRequest): Patch {
  const plan = survey.plan
  if (request.floors === undefined) refuse('edit.link.needs', { action: 'floors', what: 'floors' })
  const floors = floorsOf(plan, request.floors!)
  if (floors.length < 2) refuse('edit.link.fewFloors', { floors: request.floors!, count: floors.length })
  const id = request.id ?? slug(request.name ?? `typical-${floors[0]}`)
  const rooms = request.rooms ?? []
  const unknown = rooms.filter((room) => !plan.rooms.some((r) => r.id === room && floorOf(r) === floors[0]))
  if (unknown.length > 0) refuse('edit.link.unknownRooms', { rooms: quotedList(unknown), floor: floors[0]! })
  const type: FloorType = { id, ...(request.name !== undefined && { name: request.name }), floors, ...(rooms.length > 0 && { rooms: [...rooms] }) }
  const kept = floorTypesOf(plan).find((t) => t.id === id)
  const next = [...floorTypesOf(plan).filter((t) => t.id !== id), { ...type, ...(kept?.own !== undefined && { own: kept.own }) }]
  const after = { ...plan, floorTypes: next } as FloorPlan
  const said = [say('edit.link.floors', { name: type.name ?? id, id, count: floors.length, floors: quotedList(floors, 8), what: rooms.length > 0 ? quotedList(rooms) : say('edit.link.everyPart') })]
  for (const differ of differences(after, 'floor', id)) said.push(say('edit.link.differ', { copy: differ.copy, first: floors[0]!, count: differ.parts.length, parts: quotedList(differ.parts) }))
  return { ...emptyPatch(said), plan: { floorTypes: next } }
}

/** One placement as written: `<id>: <room> <room> ... [mirror east-west|north-south]`. */
function placementOf(plan: FloorPlan, text: string): UnitPlacement {
  const match = /^\s*([A-Za-z0-9_.-]+)\s*:\s*(.+)$/.exec(text)
  if (match === null) return refuse('edit.link.placementWords', { text })
  const words = match[2]!.trim().split(/[\s,]+/)
  let mirror: UnitMirror | undefined
  const at = words.indexOf('mirror')
  if (at >= 0) {
    const how = words[at + 1]
    if (how === undefined || !(UNIT_MIRRORS as readonly string[]).includes(how) || at + 2 !== words.length) return refuse('edit.link.placementWords', { text })
    mirror = how as UnitMirror
    words.splice(at)
  }
  if (words.length === 0) return refuse('edit.link.placementWords', { text })
  const unknown = words.filter((room) => !plan.rooms.some((r) => r.id === room))
  if (unknown.length > 0) refuse('edit.link.unknownRooms', { rooms: quotedList(unknown), floor: say('edit.link.anyFloor') })
  const floors = new Set(words.map((room) => floorOf(plan.rooms.find((r) => r.id === room)!)))
  if (floors.size > 1) refuse('edit.link.placementFloors', { id: match[1]!, floors: quotedList([...floors]) })
  return { id: match[1]!, floor: [...floors][0]!, rooms: words, ...(mirror !== undefined && { mirror }) }
}

/** A unit type named with its placements, each a group of rooms. */
function nameUnit(survey: Survey, request: LinkRequest): Patch {
  const plan = survey.plan
  const placements = (request.placements ?? []).map((text) => placementOf(plan, text))
  if (placements.length < 2) refuse('edit.link.fewPlacements', { count: placements.length })
  const seen = new Map<string, string>()
  for (const placement of placements) {
    for (const room of placement.rooms) {
      if (seen.has(room)) refuse('edit.link.roomTwice', { room, first: seen.get(room)!, second: placement.id })
      seen.set(room, placement.id)
    }
  }
  const ids = placements.map((p) => p.id)
  const twice = ids.filter((id, i) => ids.indexOf(id) !== i)
  if (twice.length > 0) refuse('edit.link.placementTwice', { id: twice[0]! })
  const id = request.id ?? slug(request.name ?? placements[0]!.id)
  const kept = unitTypesOf(plan).find((t) => t.id === id)
  const type: UnitType = { id, ...(request.name !== undefined && { name: request.name }), placements, ...(kept?.own !== undefined && { own: kept.own }) }
  const next = [...unitTypesOf(plan).filter((t) => t.id !== id), type]
  const after = { ...plan, unitTypes: next } as FloorPlan
  const said = [say('edit.link.unit', { name: type.name ?? id, id, count: placements.length, placements: quotedList(ids, 8) })]
  for (const differ of differences(after, 'unit', id)) said.push(say('edit.link.differ', { copy: differ.copy, first: placements[0]!.id, count: differ.parts.length, parts: quotedList(differ.parts) }))
  return { ...emptyPatch(said), plan: { unitTypes: next } }
}

/** The type a request names, by id: a typical floor or a unit type. */
function typeNamed(plan: FloorPlan, id: string | undefined): { kind: 'floor'; type: FloorType } | { kind: 'unit'; type: UnitType } {
  const known = [...floorTypesOf(plan).map((t) => t.id), ...unitTypesOf(plan).map((t) => t.id)]
  if (id === undefined) return refuse('edit.link.noType', { id: '', types: known.length === 0 ? say('edit.link.noTypes') : quotedList(known, 12) })
  const floor = floorTypesOf(plan).find((t) => t.id === id)
  if (floor !== undefined) return { kind: 'floor', type: floor }
  const unit = unitTypesOf(plan).find((t) => t.id === id)
  if (unit !== undefined) return { kind: 'unit', type: unit }
  return refuse('edit.link.noType', { id, types: known.length === 0 ? say('edit.link.noTypes') : quotedList(known, 12) })
}

/** Parts kept as their copy's own, or shared again. */
function ownParts(survey: Survey, request: LinkRequest, own: boolean): Patch {
  const plan = survey.plan
  const named = typeNamed(plan, request.id)
  const parts = request.parts ?? []
  if (parts.length === 0) refuse('edit.link.needs', { action: request.action, what: 'parts' })
  const ids = new Set([...plan.walls, ...plan.rooms, ...plan.openings, ...(plan.items ?? [])].map((p) => p.id))
  const unknown = parts.filter((id) => !ids.has(id))
  if (unknown.length > 0) refuse('edit.link.unknownParts', { parts: quotedList(unknown) })
  // A room named takes with it the walls no other room has and the doors and windows in them.
  const named2 = new Set(parts)
  const others = new Set(plan.rooms.filter((r) => !named2.has(r.id)).flatMap((r) => [...r.boundary, ...(r.holes ?? []).flat()]))
  const walls = plan.rooms.filter((r) => named2.has(r.id)).flatMap((r) => [...r.boundary, ...(r.holes ?? []).flat()]).filter((w) => !others.has(w))
  const openings = plan.openings.filter((o) => walls.includes(o.wall)).map((o) => o.id)
  const taken = [...new Set([...parts, ...walls, ...openings])]
  const before = named.type.own ?? []
  const next = own ? [...before, ...taken.filter((id) => !before.includes(id))] : before.filter((id) => !taken.includes(id))
  const replace = <T extends { id: string; own?: string[] }>(list: T[]): T[] =>
    list.map((t) => {
      if (t.id !== named.type.id) return t
      const { own: _own, ...rest } = t
      void _own
      return (next.length > 0 ? { ...rest, own: next } : rest) as T
    })
  const said = [say(own ? 'edit.link.own' : 'edit.link.shared', { parts: quotedList(parts), count: taken.length, name: named.type.name ?? named.type.id })]
  return named.kind === 'floor' ? { ...emptyPatch(said), plan: { floorTypes: replace(floorTypesOf(plan)) } } : { ...emptyPatch(said), plan: { unitTypes: replace(unitTypesOf(plan)) } }
}

/** A type forgotten: every part stays as it is. */
function unlinkParts(survey: Survey, request: LinkRequest): Patch {
  const plan = survey.plan
  const named = typeNamed(plan, request.id)
  const said = [say('edit.link.unlinked', { name: named.type.name ?? named.type.id, id: named.type.id })]
  if (named.kind === 'floor') {
    const rest = floorTypesOf(plan).filter((t) => t.id !== named.type.id)
    return { ...emptyPatch(said), plan: { floorTypes: rest.length > 0 ? rest : null } }
  }
  const rest = unitTypesOf(plan).filter((t) => t.id !== named.type.id)
  return { ...emptyPatch(said), plan: { unitTypes: rest.length > 0 ? rest : null } }
}

/**
 * Rooms taken out with the walls no other room keeps, the doors into them and the fixtures in
 * them: a unit's placement, or rooms by id, here or only on the copies on a range
 * of floors. The other copies keep theirs: the change is not carried.
 */
function removeRooms(survey: Survey, request: LinkRequest): Patch {
  const plan = survey.plan
  let rooms: string[]
  let unitType: UnitType | null = null
  if (request.placement !== undefined) {
    const named = typeNamed(plan, request.id)
    if (named.kind !== 'unit') return refuse('edit.link.notUnit', { id: named.type.id })
    unitType = named.type
    const placement = named.type.placements.find((p) => p.id === request.placement)
    if (placement === undefined) return refuse('edit.link.noPlacement', { placement: request.placement, id: named.type.id, placements: quotedList(named.type.placements.map((p) => p.id), 12) })
    rooms = [...placement.rooms]
  } else {
    rooms = [...(request.rooms ?? [])]
    if (rooms.length === 0) refuse('edit.link.needs', { action: 'remove', what: say('edit.link.removeNeeds') })
  }
  const unknown = rooms.filter((id) => !plan.rooms.some((r) => r.id === id))
  if (unknown.length > 0) refuse('edit.link.unknownRooms', { rooms: quotedList(unknown), floor: say('edit.link.anyFloor') })
  let out = new Set(rooms)
  if (request.floors !== undefined) {
    const floors = new Set(floorsOf(plan, request.floors))
    const linked = new LinkedParts(plan)
    out = new Set<string>()
    for (const id of rooms) {
      if (floors.has(floorOf(plan.rooms.find((r) => r.id === id)!))) out.add(id)
      for (const copy of linked.reach('rooms', id)) if (floors.has(copy.floor) && copy.copy === copy.floor) out.add(copy.id)
    }
    if (out.size === 0) refuse('edit.link.noCopies', { rooms: quotedList(rooms), floors: request.floors })
  }
  const kept = plan.rooms.filter((r) => !out.has(r.id))
  const keptWalls = new Set(kept.flatMap((r) => [...r.boundary, ...(r.holes ?? []).flat()]))
  const gone = plan.rooms.filter((r) => out.has(r.id))
  // The walls only the rooms taken out had go with every opening in them, and every door into
  // those rooms from a wall another room keeps; a window in a kept wall stays.
  const removeWalls = new Set(gone.flatMap((r) => [...r.boundary, ...(r.holes ?? []).flat()]).filter((w) => !keptWalls.has(w)))
  const removeOpenings = new Set(plan.openings.filter((o) => removeWalls.has(o.wall)).map((o) => o.id))
  for (const id of out) for (const opening of survey.byId.get(id)?.openings ?? []) if (opening.type !== 'window') removeOpenings.add(opening.id)
  const removeItems = new Set(
    (plan.items ?? [])
      .filter((item) => gone.some((room) => floorOf(room) === floorOf(item) && pointInPolygon({ x: item.at[0], y: item.at[1] }, survey.byId.get(room.id)?.polygon ?? [])))
      .map((item) => item.id),
  )
  const floorsTaken = [...new Set(gone.map((r) => floorOf(r)))]
  const said = [say('edit.link.removed', { count: out.size, rooms: quotedList([...out]), floors: quotedList(floorsTaken, 8), walls: removeWalls.size, openings: removeOpenings.size, items: removeItems.size })]
  // A placement taken out whole leaves its unit type; the plan's types name no room it no longer has.
  const types: Record<string, unknown> = {}
  if (unitType !== null && request.floors === undefined) {
    const rest = unitTypesOf(plan).map((t) => (t.id === unitType!.id ? { ...t, placements: t.placements.filter((p) => p.id !== request.placement) } : t)).filter((t) => t.placements.length > 0)
    types['unitTypes'] = rest.length > 0 ? rest : null
  }
  return {
    ...emptyPatch(said),
    removeOpenings,
    ...(removeWalls.size > 0 && { removeWalls }),
    removeRooms: out,
    ...(removeItems.size > 0 && { removeItems }),
    ...(Object.keys(types).length > 0 && { plan: types }),
    notCarried: true,
  }
}

/** The change `grid_link` makes. */
export function linkTypes(survey: Survey, request: LinkRequest): Patch {
  switch (request.action) {
    case 'floors':
      return nameFloors(survey, request)
    case 'unit':
      return nameUnit(survey, request)
    case 'own':
      return ownParts(survey, request, true)
    case 'share':
      return ownParts(survey, request, false)
    case 'remove':
      return removeRooms(survey, request)
    case 'unlink':
      return unlinkParts(survey, request)
  }
}
