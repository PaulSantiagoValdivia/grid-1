/**
 * ARE-107: a route kept out of rooms, or kept to some, and other routes measured beside it with
 * the rooms they share, for `grid_measure what=route`. Asked with `avoid`, `keep_to` or
 * `compare`, the route tool returns early here: the rooms to keep out of are worked out, the
 * plain route is run with them kept out (`keepingOut`), and the lines and fields of this module
 * are added to its answer, so every other route argument keeps its meaning.
 */
import { factKey, readUse, ROOM_USES, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { joined, name as named, say } from '@ongrid/floorplan/messages'
import { keepingOut } from '../quantities/keptOut'
import { routeBetween } from '../quantities/measure'
import { roomGroupValue } from '../quantities/roomGroups'
import { roomCalledById, type Survey } from '../quantities/survey'
import { displayFor, lengthText } from '../quantities/units'
import { idInPlan, roomArg, ToolRefusal, type Answer, type ArgSpecs } from './toolkit'

/** The most entries `avoid` and `keep_to` take, and the most routes `compare` adds. */
const ENTRIES_MOST = 50
const COMPARE_MOST = 10
const ENTRY_MAX = 120

/** The arguments `grid_measure what=route` takes to keep out of rooms and to compare routes. */
export const ROUTE_AROUND_ARGS: ArgSpecs = {
  avoid: { type: 'array', items: { maxLength: ENTRY_MAX }, minItems: 1, maxItems: ENTRIES_MOST, description: 'For route: rooms the way keeps out of, each a room id (a zone\'s id keeps out of its room as a whole), a use (treatment, every room of it), or a group as name=value (zone=clinical, department=resus, room type=consult), as grid_find reads it. The rooms it starts and ends in are never kept out of. The answer gives the way that keeps out, the rooms kept out of, and the way it would have taken.', examples: [['consult-2'], ['treatment'], ['zone=staff']] },
  keep_to: { type: 'array', items: { maxLength: ENTRY_MAX }, minItems: 1, maxItems: ENTRIES_MOST, description: 'For route: the only rooms the way may pass, besides the rooms it starts and ends in, each named as avoid names them (corridor keeps to the corridors). A way to another floor needs its stairs named too (stair).', examples: [['corridor'], ['corridor', 'stair']] },
  compare: { type: 'array', items: { maxLength: ENTRY_MAX }, minItems: 1, maxItems: COMPARE_MOST, description: 'For route: other routes measured beside the one asked, each "from>to" by room ids (to may be outside), each by its plain way: the answer lists every room two or more of the routes pass through, and the routes that pass it, so "do walk-ins cross the ambulance route" is one call. Needs room (or from): the first route starts in a room.', examples: [['ambulance-bay>resus'], ['dog-waiting>consult-1', 'cat-waiting>consult-1']] },
}

const AROUND_KEYS = ['avoid', 'keep_to', 'compare'] as const

/** Whether the call asks this module; any of its arguments with another `what` is refused. */
export function routeAroundAsked(what: string, args: Readonly<Record<string, unknown>>): boolean {
  const named = AROUND_KEYS.filter((key) => args[key] !== undefined)
  if (named.length === 0) return false
  if (what !== 'route') throw new ToolRefusal(`${named.join(', ')} ${named.length === 1 ? 'is' : 'are'} for what=route only.`)
  return true
}

type Room = FloorPlan['rooms'][number]

/** The room a route passes for a room or zone: a zone is passed as part of its room. */
function wholeId(plan: FloorPlan, id: string): string {
  const room = plan.rooms.find((r) => r.id === id)
  return room?.zoneOf !== undefined && plan.rooms.some((r) => r.id === room.zoneOf) ? room.zoneOf : id
}

/** One entry of avoid or keep_to: the rooms it names, whole, and whether it named one room by id. */
function roomsOfEntry(plan: FloorPlan, entry: string, argument: string): { readonly rooms: readonly string[]; readonly byId: boolean } {
  const id = idInPlan(plan.rooms.map((r) => r.id), entry)
  if (id !== undefined) return { rooms: [wholeId(plan, id)], byId: true }
  const equals = entry.indexOf('=')
  if (equals > 0) {
    const field = entry.slice(0, equals).trim()
    const value = factKey(entry.slice(equals + 1))
    const valueOf = (r: Room): string | null => {
      const v = roomGroupValue(r, field)
      return v === undefined ? null : factKey(String(v))
    }
    const carrying = plan.rooms.filter((r) => valueOf(r) !== null)
    if (carrying.length === 0) throw new ToolRefusal(`${argument}: no room of this plan has ${JSON.stringify(field)}; a group is name=value, by a room type, a tenure or a fact the rooms carry.`)
    const found = carrying.filter((r) => valueOf(r) === value)
    if (found.length === 0) throw new ToolRefusal(`${argument}: no room has ${JSON.stringify(field)} ${JSON.stringify(entry.slice(equals + 1).trim())}; its values are ${[...new Set(carrying.map((r) => String(roomGroupValue(r, field))))].sort().slice(0, 12).join(', ')}.`)
    return { rooms: [...new Set(found.map((r) => wholeId(plan, r.id)))], byId: false }
  }
  const use = readUse(entry)
  if (typeof use === 'string' && (ROOM_USES as readonly string[]).includes(use)) {
    const found = plan.rooms.filter((r) => r.use === use)
    if (found.length === 0) throw new ToolRefusal(`${argument}: no room of this plan is used as ${use}.`)
    return { rooms: [...new Set(found.map((r) => wholeId(plan, r.id)))], byId: false }
  }
  throw new ToolRefusal(`${argument}: ${JSON.stringify(entry.slice(0, 40))} is not a room id, a use or a group (name=value) of this plan.`)
}

/** The rooms each entry of a list names, together, in the plan's order. */
function roomsOfList(plan: FloorPlan, entries: readonly string[], argument: string, ends: ReadonlySet<string>): readonly string[] {
  const all = new Set<string>()
  for (const entry of entries) {
    const found = roomsOfEntry(plan, entry, argument)
    if (argument === 'avoid' && found.byId && ends.has(found.rooms[0]!)) throw new ToolRefusal(`avoid: ${JSON.stringify(entry)} is the room the route starts or ends in, which it cannot keep out of.`)
    for (const id of found.rooms) all.add(id)
  }
  return plan.rooms.map((r) => r.id).filter((id) => all.has(id))
}

/** A compared route, "from>to". */
function readCompared(plan: FloorPlan, entry: string): { readonly from: string; readonly to: string } {
  const parts = entry.split('>').map((p) => p.trim())
  if (parts.length !== 2 || parts[0] === '' || parts[1] === '') throw new ToolRefusal(`compare: ${JSON.stringify(entry.slice(0, 40))} is not a route; write each "from>to", by room ids, to may be outside.`)
  const from = wholeId(plan, roomArg(plan, parts[0], 'compare route\'s start'))
  const to = parts[1] === 'outside' ? 'outside' : wholeId(plan, roomArg(plan, parts[1], 'compare route\'s end'))
  return { from, to }
}

interface RouteAnswer {
  readonly found?: boolean
  readonly from?: string
  readonly to?: string
  readonly rooms?: readonly string[]
  readonly length?: number | null
}

/** The route asked with avoid, keep_to or compare. `measure` is the route tool run on the plain arguments. */
export async function routeAround(args: Readonly<Record<string, unknown>>, survey: Survey, measure: (args: Record<string, unknown>) => Answer | Promise<Answer>): Promise<Answer> {
  const plan = survey.plan
  const units = displayFor(args['units'], args['decimal'], plan)
  const L = (v: number): string => lengthText(v, units)
  const q = (id: string): string => (id === 'outside' ? 'outside' : JSON.stringify(roomCalledById(survey, id)))
  const list = (ids: readonly string[]): ReturnType<typeof joined> => joined(ids.map((id) => named(roomCalledById(survey, id))), 'join.comma', 'join.and')
  const plain: Record<string, unknown> = { ...args, avoid: undefined, keep_to: undefined, compare: undefined }
  if (args['compare'] !== undefined && args['room'] === undefined) throw new ToolRefusal('compare needs room (or from): the first route starts in a room.')

  // The rooms the route starts and ends in, as far as the call names them.
  const start = args['room'] === undefined ? null : wholeId(plan, roomArg(plan, args['room']))
  const end = args['to'] === undefined || args['to'] === 'outside' ? null : wholeId(plan, roomArg(plan, args['to'], 'to'))
  const ends = new Set([start, end].filter((id): id is string => id !== null))

  const avoid = args['avoid'] === undefined ? null : roomsOfList(plan, args['avoid'] as string[], 'avoid', ends)
  const keepTo = args['keep_to'] === undefined ? null : roomsOfList(plan, args['keep_to'] as string[], 'keep_to', ends)
  const kept = new Set<string>(avoid ?? [])
  if (keepTo !== null) {
    const to = new Set(keepTo)
    for (const r of plan.rooms) if (r.zoneOf === undefined && !to.has(r.id)) kept.add(r.id)
  }
  const notKept = [...kept].filter((id) => ends.has(id))
  for (const id of ends) kept.delete(id)

  // The route tool's run is synchronous: the rooms stay kept out for all of it.
  const asked = await keepingOut(kept, () => measure(plain))
  const answer = (asked.data['answer'] ?? {}) as RouteAnswer & Record<string, unknown>
  const keptLines: string[] = []
  const sharedLines: string[] = []
  const added: Record<string, unknown> = {}

  if (avoid !== null || keepTo !== null) {
    const without = await measure(plain)
    const before = (without.data['answer'] ?? {}) as RouteAnswer
    const passed = (before.rooms ?? []).filter((id) => kept.has(id))
    if (avoid !== null) keptLines.push(say('en', 'route.keptOut.avoid', { rooms: list(avoid.filter((id) => kept.has(id))) }))
    if (keepTo !== null) keptLines.push(say('en', 'route.keptOut.keepTo', { rooms: list(keepTo) }))
    if (notKept.length > 0) keptLines.push(say('en', 'route.keptOut.notKept', { rooms: list(notKept) }))
    const same = answer.found === true && before.found === true && sameRooms(answer.rooms, before.rooms)
    if (answer.found !== true) {
      if (before.found === true && passed.length > 0) keptLines.push(say('en', 'route.keptOut.closed', { kept: list(passed) }))
    } else if (same) keptLines.push(say('en', 'route.keptOut.same'))
    else if (before.found === true) {
      keptLines.push(before.length === null || before.length === undefined
        ? say('en', 'route.keptOut.plain', { rooms: list(before.rooms ?? []) })
        : say('en', 'route.keptOut.plainWalked', { rooms: list(before.rooms ?? []), length: L(before.length) }))
    }
    added['keptOut'] = {
      ...(avoid === null ? {} : { avoid: args['avoid'] }),
      ...(keepTo === null ? {} : { keepTo: args['keep_to'] }),
      rooms: plan.rooms.map((r) => r.id).filter((id) => kept.has(id)),
      notKept,
      plain: before.found === true ? { rooms: before.rooms ?? [], length: before.length ?? null, passed } : null,
    }
  }

  if (args['compare'] !== undefined) {
    const routes: { readonly from: string; readonly to: string; readonly rooms: readonly string[] | null; readonly length: number | null }[] = [
      answer.found === true
        ? { from: answer.from ?? start!, to: answer.to ?? (end ?? 'outside'), rooms: answer.rooms ?? [], length: answer.length ?? null }
        : { from: start!, to: end ?? 'outside', rooms: null, length: null },
    ]
    for (const entry of args['compare'] as string[]) {
      const { from, to } = readCompared(plan, entry)
      const r = from === to ? null : routeBetween(survey, from, to)
      routes.push(from === to ? { from, to, rooms: [from], length: 0 } : { from, to, rooms: r === null ? null : r.rooms, length: r?.length ?? null })
    }
    const on = new Map<string, number[]>()
    routes.forEach((r, i) => {
      for (const id of new Set(r.rooms ?? [])) on.set(id, [...(on.get(id) ?? []), i + 1])
    })
    const shared = [...on].filter(([, by]) => by.length >= 2)
    routes.forEach((r, i) => {
      const values = { n: String(i + 1), from: q(r.from), to: q(r.to) }
      sharedLines.push(r.rooms === null
        ? say('en', 'route.shared.noWay', values)
        : r.length === null
          ? say('en', 'route.shared.route', { ...values, rooms: list(r.rooms) })
          : say('en', 'route.shared.routeWalked', { ...values, rooms: list(r.rooms), length: L(r.length) }))
    })
    sharedLines.push(shared.length === 0
      ? say('en', 'route.shared.none')
      : say('en', 'route.shared.rooms', { rooms: shared.map(([id, by]) => say('en', 'route.shared.room', { room: q(id), routes: by.join(', ') })).join('; ') }))
    added['shared'] = {
      routes: routes.map((r) => ({ from: r.from, to: r.to, found: r.rooms !== null, rooms: r.rooms ?? [], length: r.length })),
      rooms: shared.map(([id, by]) => ({ room: id, routes: by })),
    }
  }

  return { ...asked, text: [...keptLines, asked.text, ...sharedLines].join('\n'), data: { ...asked.data, answer: { ...answer, ...added } } }
}

function sameRooms(a: readonly string[] | undefined, b: readonly string[] | undefined): boolean {
  return a !== undefined && b !== undefined && a.length === b.length && a.every((id, i) => id === b[i])
}
