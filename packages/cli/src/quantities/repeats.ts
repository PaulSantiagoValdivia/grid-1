/**
 * CMD-76: the rooms, and the blocks of rooms, that repeat, grouped into types and counted per floor.
 *
 * A room's print is its use, its finishes, its sides ordered by length (so a room mirrored or turned
 * is the same room), its openings (kind and size) and its net area. Two rooms are one type when their
 * uses, finishes and kinds of opening are equal and every length differs by no more than `repeatSame`,
 * their areas by no more than that times half the perimeter. The rooms are met in one order (floors in
 * the plan's order, then ids) and each joins the first type it matches, so the types are the same on
 * every call whatever the file's order.
 *
 * A block is a flat the plan lists (CNT-4), or a unit placed by a `place` or `repeat` line of the rooms
 * text the plan was last written from (`written.text`, WRT-87): the unit's room ids are read from its
 * `unit ... end` lines, and a room whose id is `<room id in the unit>-<label>` (with a copied floor's
 * id in front, LVL-16) is that placement's. Two blocks are one type when their rooms' types pair one
 * to one. A room in no block is typed on its own.
 *
 * Names are Grid's, never the agent's: a block type is named after its flat type, else its unit; a
 * room type after its use. Several types under one name take A, B, C… most first, then the largest,
 * then by the first id.
 *
 * Rooms counted in no net (a zone, a void, outdoor space, a stair over the lowest of its shaft, a room
 * named outside) are in no type, as `grid_areas` counts them; a room Grid cannot draw is left out.
 *
 * Pure: a survey in, plain data out.
 */
import { compareIds, cross, planFlats, planFloors, sub, tolerance, type FloorPlan, type Vec2 } from '@ongrid/floorplan/geometry'
import { say } from '@ongrid/floorplan/messages'
import { notCounted, planAreas } from './areas'
import type { Survey, SurveyRoom } from './survey'

/** What a type groups: flats, placements of a unit, or single rooms. */
export type RepeatKind = 'flat' | 'unit' | 'room'

/** One block or room of a type, where it is. */
export interface RepeatMember {
  /** The flat's id, the unit's label, or the room's id. */
  readonly label: string
  /** The floor it is counted on: its lowest. */
  readonly floor: string
  readonly rooms: readonly string[]
  readonly net: number
}

export interface RepeatFloor {
  readonly floor: string
  readonly count: number
  /** Each member's label, in id order. */
  readonly where: readonly string[]
}

export interface RepeatType {
  readonly name: string
  readonly of: RepeatKind
  readonly count: number
  /** The net area of its first member, as `grid_areas` measures it. */
  readonly net: number
  /** The net of all its members. */
  readonly total: number
  /** A room type's use; null for a block or a room with none. */
  readonly use: string | null
  /** A block type's rooms, each by its room type's name, as its first member holds them. */
  readonly rooms: readonly string[]
  readonly floors: readonly RepeatFloor[]
  readonly members: readonly RepeatMember[]
}

export interface RepeatLeftOut {
  readonly id: string
  readonly floor: string
  readonly why: 'not drawn'
}

export interface PlanRepeats {
  /** Block types first, then room types; each most first, then by name. */
  readonly types: readonly RepeatType[]
  /** Each room's type: its block's, else its own. */
  readonly typeOfRoom: ReadonlyMap<string, string>
  /** Each room's own room type, whether or not it is in a block. */
  readonly roomTypeOf: ReadonlyMap<string, string>
  readonly leftOut: readonly RepeatLeftOut[]
  /** Whether units were read from the rooms text the plan was written from. */
  readonly fromText: boolean
  readonly rule: string
}

/** How the types are found, in Grid's words (`tool.schedule.types.rule`). */
export const REPEATS_RULE = say('en', 'tool.schedule.types.rule')

interface OpeningPrint {
  readonly key: string
  readonly sizes: readonly number[]
}

interface RoomPrint {
  readonly id: string
  readonly floor: string
  readonly use: string | null
  readonly same: string
  readonly sides: readonly number[]
  readonly openings: readonly OpeningPrint[]
  readonly net: number
  readonly half: number
}

/** The ring's sides with straight runs through a corner that turns no way made one, ordered by length. */
function sideLengths(rings: readonly (readonly Vec2[])[]): number[] {
  const out: number[] = []
  for (const ring of rings) {
    const n = ring.length
    if (n < 3) continue
    const corners: Vec2[] = []
    for (let i = 0; i < n; i += 1) {
      const before = ring[(i + n - 1) % n]!
      const at = ring[i]!
      const after = ring[(i + 1) % n]!
      const a = sub(at, before)
      const b = sub(after, at)
      const la = Math.hypot(a.x, a.y)
      const lb = Math.hypot(b.x, b.y)
      if (la < tolerance('noLength') || lb < tolerance('noLength')) continue
      if (Math.abs(cross(a, b)) / (la * lb) > tolerance('writtenParallel')) corners.push(at)
    }
    const kept = corners.length >= 3 ? corners : [...ring]
    for (let i = 0; i < kept.length; i += 1) {
      const d = sub(kept[(i + 1) % kept.length]!, kept[i]!)
      out.push(Math.hypot(d.x, d.y))
    }
  }
  return out.sort((a, b) => a - b)
}

function finishPrint(room: FloorPlan['rooms'][number] | undefined): string {
  const f = room?.finishes
  if (f === undefined) return ''
  const bands = [...(f.bands ?? []).map((b) => b.finish), ...(f.faces ?? []).map((face) => face.finish)].sort()
  return JSON.stringify([f.floor ?? null, f.walls ?? null, f.ceiling ?? null, f.skirting ?? null, bands])
}

function printOf(room: SurveyRoom, stated: FloorPlan['rooms'][number] | undefined, net: number, openings: ReadonlyMap<string, FloorPlan['openings'][number]>): RoomPrint {
  const sides = sideLengths([room.polygon, ...room.holes])
  const ops: OpeningPrint[] = room.openings.map((o) => {
    const opening = openings.get(o.id)
    return { key: `${o.type}|${opening?.kind ?? ''}`, sizes: [o.width, o.height, o.sill] }
  })
  ops.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0) || a.sizes[0]! - b.sizes[0]! || a.sizes[1]! - b.sizes[1]! || a.sizes[2]! - b.sizes[2]!)
  const use = room.facts.use ?? null
  return {
    id: room.facts.id,
    floor: room.facts.floor,
    use,
    same: JSON.stringify([use, finishPrint(stated), ops.map((o) => o.key), sides.length]),
    sides,
    openings: ops,
    net,
    half: sides.reduce((sum, side) => sum + side, 0) / 2,
  }
}

const near = (a: readonly number[], b: readonly number[], within: number): boolean => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]!) <= within)

function samePrint(a: RoomPrint, b: RoomPrint): boolean {
  const within = tolerance('repeatSame')
  if (a.same !== b.same) return false
  if (!near(a.sides, b.sides, within)) return false
  if (Math.abs(a.net - b.net) > within * Math.max(a.half, b.half)) return false
  return a.openings.every((o, i) => near(o.sizes, b.openings[i]!.sizes, within))
}

/** The unit placements the rooms text names: each unit's room ids, from its `unit ... end` lines. */
function unitsOfText(text: string): Array<{ name: string; flat: boolean; locals: string[] }> {
  const units: Array<{ name: string; flat: boolean; locals: string[] }> = []
  let open: { name: string; flat: boolean; locals: string[] } | null = null
  for (const raw of text.split('\n')) {
    const words = raw.replace(/#.*$/, '').trim().split(/\s+/).filter((w) => w.length > 0)
    if (words.length === 0) continue
    if (open === null) {
      if (words[0] === 'unit' && words[1] !== undefined) {
        open = { name: words[1], flat: words[2] === 'flat', locals: [] }
        units.push(open)
      }
      continue
    }
    if (words[0] === 'end' && words.length === 1) open = null
    else if (words[0] === 'room' && words[1] !== undefined && !open.locals.includes(words[1])) open.locals.push(words[1])
  }
  return units.filter((u) => u.locals.length > 0)
}

/** An area to the hundredth it prints at, so two equal rooms are never told apart by rounding. */
const hundredths = (area: number): number => Math.round(area * 100)

/** A, B … Z, AA, AB … */
function letter(i: number): string {
  let n = i
  let out = ''
  do {
    out = String.fromCharCode(65 + (n % 26)) + out
    n = Math.floor(n / 26) - 1
  } while (n >= 0)
  return out
}

interface Block {
  readonly of: RepeatKind
  readonly base: string
  readonly label: string
  readonly rooms: readonly string[]
}

const cached = new WeakMap<Survey, WeakMap<FloorPlan, PlanRepeats>>()

/** The plan's types of rooms and blocks that repeat. `stated` is the plan as its file holds it, for its rooms text and flats. */
export function planRepeats(survey: Survey, stated: FloorPlan = survey.plan): PlanRepeats {
  let bySurvey = cached.get(survey)
  if (bySurvey === undefined) cached.set(survey, (bySurvey = new WeakMap()))
  const hit = bySurvey.get(stated)
  if (hit !== undefined) return hit
  const made = workOut(survey, stated)
  bySurvey.set(stated, made)
  return made
}

function workOut(survey: Survey, stated: FloorPlan): PlanRepeats {
  const plan = survey.plan
  const floorOrder = new Map(planFloors(plan).map((f, i) => [f.id, i] as const))
  const areas = planAreas(survey)
  const nets = new Map<string, number>()
  const leftOut: RepeatLeftOut[] = []
  for (const floor of areas.floors) {
    for (const room of floor.rooms) {
      if (notCounted(room) !== null) continue
      if (room.net === null) leftOut.push({ id: room.id, floor: floor.floor, why: 'not drawn' })
      else if (!nets.has(room.id)) nets.set(room.id, room.net)
    }
  }
  const statedRooms = new Map(plan.rooms.map((r) => [r.id, r] as const))
  const openings = new Map(plan.openings.map((o) => [o.id, o] as const))
  const order = (a: { floor: string; id: string }, b: { floor: string; id: string }): number => (floorOrder.get(a.floor) ?? 0) - (floorOrder.get(b.floor) ?? 0) || compareIds(a.id, b.id)
  const counted = survey.rooms.filter((r) => nets.has(r.facts.id) && r.facts.zoneOf === undefined)
  const prints = counted.map((r) => printOf(r, statedRooms.get(r.facts.id), nets.get(r.facts.id)!, openings)).sort(order)
  const printById = new Map(prints.map((p) => [p.id, p] as const))

  // Room types: each room joins the first type it matches.
  const roomTypes: RoomPrint[][] = []
  const roomTypeIndex = new Map<string, number>()
  for (const p of prints) {
    const i = roomTypes.findIndex((members) => samePrint(members[0]!, p))
    if (i >= 0) {
      roomTypes[i]!.push(p)
      roomTypeIndex.set(p.id, i)
    } else {
      roomTypeIndex.set(p.id, roomTypes.length)
      roomTypes.push([p])
    }
  }

  // Blocks: the flats, then the units placed by the rooms text the plan was written from.
  const blocks: Block[] = []
  const inBlock = new Set<string>()
  for (const flat of planFlats(stated)) {
    const rooms = flat.rooms.map((r) => r.id).filter((id) => printById.has(id) && !inBlock.has(id))
    if (rooms.length === 0) continue
    rooms.forEach((id) => inBlock.add(id))
    blocks.push({ of: 'flat', base: flat.typeName ?? flat.type ?? 'flat', label: flat.id, rooms })
  }
  const text = stated.written?.text
  const units = text === undefined ? [] : unitsOfText(text).filter((u) => !u.flat)
  if (units.length > 0) {
    // A placement by its copied floor's prefix and its label: each unit's rooms there.
    const placements = new Map<string, Map<number, string[]>>()
    for (const p of prints) {
      if (inBlock.has(p.id)) continue
      const candidates = [{ prefix: '', id: p.id }, ...(p.id.startsWith(`${p.floor}-`) ? [{ prefix: p.floor, id: p.id.slice(p.floor.length + 1) }] : [])]
      for (const c of candidates) {
        units.forEach((unit, u) => {
          for (const local of unit.locals) {
            if (!c.id.startsWith(`${local}-`) || c.id.length <= local.length + 1) continue
            const key = `${c.prefix}\u0000${c.id.slice(local.length + 1)}`
            const byUnit = placements.get(key) ?? new Map<number, string[]>()
            placements.set(key, byUnit)
            byUnit.set(u, [...(byUnit.get(u) ?? []), p.id])
          }
        })
      }
    }
    const taken = new Set<string>()
    const found: Array<{ unit: number; label: string; rooms: string[] }> = []
    for (const [key, byUnit] of placements) {
      // The unit most of whose rooms are here, the first written on a tie.
      let best = -1
      for (const [u, rooms] of byUnit) if (best < 0 || rooms.length > byUnit.get(best)!.length || (rooms.length === byUnit.get(best)!.length && u < best)) best = u
      const prefix = key.slice(0, key.indexOf('\u0000'))
      const label = key.slice(key.indexOf('\u0000') + 1)
      found.push({ unit: best, label: prefix === '' ? label : `${prefix}-${label}`, rooms: [...new Set(byUnit.get(best)!)] })
    }
    // Longer placements first, so a room matched by two keys goes to the fuller one.
    found.sort((a, b) => b.rooms.length - a.rooms.length || compareIds(a.label, b.label))
    for (const f of found) {
      const rooms = f.rooms.filter((id) => !taken.has(id))
      if (rooms.length === 0) continue
      rooms.forEach((id) => taken.add(id))
      rooms.sort((a, b) => order(printById.get(a)!, printById.get(b)!))
      rooms.forEach((id) => inBlock.add(id))
      blocks.push({ of: 'unit', base: units[f.unit]!.name, label: f.label, rooms })
    }
  }

  // Block types: blocks whose rooms' types pair one to one, and whose base is the same.
  interface Draft { of: RepeatKind; base: string; use: string | null; members: RepeatMember[]; roomTypes: number[] }
  const drafts: Draft[] = []
  const blockKey = new Map<string, Draft>()
  const memberOf = (label: string, rooms: readonly string[]): RepeatMember => {
    const floors = rooms.map((id) => printById.get(id)!.floor).sort((a, b) => (floorOrder.get(a) ?? 0) - (floorOrder.get(b) ?? 0))
    return { label, floor: floors[0]!, rooms, net: rooms.reduce((sum, id) => sum + printById.get(id)!.net, 0) }
  }
  const sortedBlocks = [...blocks].sort((a, b) => {
    const fa = memberOf(a.label, a.rooms).floor
    const fb = memberOf(b.label, b.rooms).floor
    return (floorOrder.get(fa) ?? 0) - (floorOrder.get(fb) ?? 0) || compareIds(a.label, b.label)
  })
  for (const block of sortedBlocks) {
    const types = block.rooms.map((id) => roomTypeIndex.get(id)!)
    const key = JSON.stringify([block.of, block.base, [...types].sort((a, b) => a - b)])
    let draft = blockKey.get(key)
    if (draft === undefined) {
      draft = { of: block.of, base: block.base, use: null, members: [], roomTypes: types }
      blockKey.set(key, draft)
      drafts.push(draft)
    }
    draft.members.push(memberOf(block.label, block.rooms))
  }
  roomTypes.forEach((members, i) => {
    const single = members.filter((p) => !inBlock.has(p.id))
    if (single.length === 0) return
    drafts.push({ of: 'room', base: members[0]!.use ?? 'room', use: members[0]!.use, members: single.map((p) => memberOf(p.id, [p.id])), roomTypes: [i] })
  })

  // Names: one name per base, lettered when it holds several types, most first, then largest, then first id.
  const roomTypeName = new Map<number, string>()
  const named = new Map<Draft, string>()
  const byBase = new Map<string, Draft[]>()
  for (const d of drafts) byBase.set(d.base, [...(byBase.get(d.base) ?? []), d])
  const firstId = (d: Draft): string => d.members[0]!.label
  for (const [base, list] of byBase) {
    list.sort((a, b) => b.members.length - a.members.length || hundredths(b.members[0]!.net) - hundredths(a.members[0]!.net) || compareIds(firstId(a), firstId(b)))
    list.forEach((d, i) => named.set(d, list.length === 1 ? base : `${base} ${letter(i)}`))
  }
  // A room's own type, for the rooms of a block: its single type's name when it has one, else its use lettered apart.
  const roomOnlyBases = new Map<string, number[]>()
  roomTypes.forEach((members, i) => {
    const single = drafts.find((d) => d.of === 'room' && d.roomTypes[0] === i)
    if (single !== undefined) roomTypeName.set(i, named.get(single)!)
    else {
      const base = members[0]!.use ?? 'room'
      roomOnlyBases.set(base, [...(roomOnlyBases.get(base) ?? []), i])
    }
  })
  for (const [base, list] of roomOnlyBases) {
    const n = byBase.get(base)?.length ?? 0
    list.forEach((i, k) => roomTypeName.set(i, n === 0 && list.length === 1 ? base : `${base} ${letter(n + k)}`))
  }

  const types: RepeatType[] = drafts.map((d) => {
    const members = [...d.members].sort((a, b) => (floorOrder.get(a.floor) ?? 0) - (floorOrder.get(b.floor) ?? 0) || compareIds(a.label, b.label))
    const floors: RepeatFloor[] = []
    for (const m of members) {
      const last = floors[floors.length - 1]
      if (last !== undefined && last.floor === m.floor) floors[floors.length - 1] = { ...last, count: last.count + 1, where: [...last.where, m.label] }
      else floors.push({ floor: m.floor, count: 1, where: [m.label] })
    }
    return {
      name: named.get(d)!,
      of: d.of,
      count: members.length,
      net: members[0]!.net,
      total: members.reduce((sum, m) => sum + m.net, 0),
      use: d.use,
      rooms: d.of === 'room' ? [] : members[0]!.rooms.map((id) => roomTypeName.get(roomTypeIndex.get(id)!)!),
      floors,
      members,
    }
  })
  const kindOrder: Record<RepeatKind, number> = { flat: 0, unit: 1, room: 2 }
  types.sort((a, b) => kindOrder[a.of] - kindOrder[b.of] || b.count - a.count || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))

  const typeOfRoom = new Map<string, string>()
  const roomTypeOf = new Map<string, string>()
  for (const p of prints) roomTypeOf.set(p.id, roomTypeName.get(roomTypeIndex.get(p.id)!)!)
  for (const t of types) for (const m of t.members) for (const id of m.rooms) typeOfRoom.set(id, t.name)
  leftOut.sort((a, b) => order(a, b))
  return { types, typeOfRoom, roomTypeOf, leftOut, fromText: units.length > 0, rule: REPEATS_RULE }
}
