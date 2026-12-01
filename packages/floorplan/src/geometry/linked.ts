/**
 * LVL-37: the copies of a part, on the floors of a typical floor (`floorTypes`) and on the
 * placements of a unit type (`unitTypes`).
 *
 * The plan keeps every copy whole in its lists; a type only says which floors, or which groups of
 * rooms, are copies of one another. Two parts are copies when one stands where the other does,
 * carried from its copy to the other: on two floors of a typical floor, in the same place (floors
 * share one origin, C5); on two placements of a unit, from the box round one placement's rooms to
 * the other's, and mirrored in it when one of the two is a mirror image and the other is not.
 * Walls are copies by their ends and thickness, rooms by their outline, openings by their wall's
 * copy and their middle, and fixtures by their kind, place and turn. A wall that rises through
 * both floors (C19) is one wall, and so is no copy of itself. A part a type lists as `own` has no
 * copies, and a copy changed apart no longer stands where the others do, so it has none either.
 *
 * Pure: a plan in, the copies out. The CLI carries a change to them (`edit/linked.ts`).
 */
import type { FloorPlan, Item, Opening, Room, UnitMirror, Wall } from '../types/floorplan'
import { floorOf, planFloors } from './floors'
import { indexPlan } from './plan'
import { tryRoomPolygon } from './room'
import { wallStandsOn } from './through'
import { tolerance } from './tolerances'
import { wallPointAt } from './wall'

type Pair = readonly [number, number]

/** The lists of parts whose copies are found. */
export type LinkedList = 'walls' | 'rooms' | 'openings' | 'items'

/** One copy of a typical floor (a floor) or of a unit type (a placement), with the box points are carried in. */
export interface LinkedCopy {
  /** The floor's id, or the placement's. */
  readonly id: string
  readonly floor: string
  /** The rooms that are the copy: every room of a whole typical floor. */
  readonly rooms: readonly string[]
  /** The box round the copy's rooms, for a unit; null for a floor, whose points stay where they are. */
  readonly box: { readonly min: Pair; readonly max: Pair } | null
  readonly mirror: UnitMirror | null
}

/** A typical floor or a unit type, as its copies. */
export interface LinkedGroup {
  readonly kind: 'floor' | 'unit'
  readonly id: string
  readonly name: string
  readonly copies: readonly LinkedCopy[]
  /** Only these rooms of each floor are typical (a core); null for a whole floor. */
  readonly scoped: boolean
  readonly own: ReadonlySet<string>
}

/** How a point is carried from one copy to another. */
export interface Carry {
  readonly point: (p: Pair) => [number, number]
  /** The copy is the other's mirror image: its left is the other's right. */
  readonly flip: boolean
}

/** One part's copy: its id, where it is and how to carry the part's points to it. */
export interface PartCopy extends Carry {
  readonly id: string
  readonly group: string
  readonly copy: string
  readonly floor: string
  /** For a wall: its copy runs the other way. For an opening: its wall's copy does. */
  readonly reversed: boolean
  /** A unit was stepped through to reach it, so walls are found by their line. */
  readonly loose: boolean
}

/** A place a part added on one copy goes to on another: its floor, the carry there and the copies stepped through. */
export interface CopyPlace extends Carry {
  readonly floor: string
  /** A unit was stepped through, so walls are found by their line. */
  readonly loose: boolean
  readonly steps: ReadonlyArray<{ readonly kind: 'floor' | 'unit'; readonly from: string; readonly to: string; readonly fromFloor: string; readonly toFloor: string }>
}

/** One copy a part is in, and the other copies a part added beside it goes to. */
export interface CopyHome {
  readonly group: LinkedGroup
  readonly copy: LinkedCopy
}

const near = (a: Pair, b: Pair, within: number): boolean => Math.hypot(a[0] - b[0], a[1] - b[1]) <= within
const roundish = (a: number, b: number, within: number): boolean => Math.abs(a - b) <= within

/** The groups the plan's typical floors and unit types make, with what they name that is in the plan. */
export function linkedGroups(plan: FloorPlan): LinkedGroup[] {
  const floors = new Set(planFloors(plan).map((floor) => floor.id))
  const rooms = new Map(plan.rooms.map((room) => [room.id, room]))
  const groups: LinkedGroup[] = []
  for (const type of plan.floorTypes ?? []) {
    const ids = type.floors.filter((id, i) => floors.has(id) && type.floors.indexOf(id) === i)
    if (ids.length < 2) continue
    const scoped = type.rooms !== undefined && type.rooms.length > 0
    const first = scoped ? type.rooms!.filter((id) => rooms.get(id) !== undefined && floorOf(rooms.get(id)!) === ids[0]) : []
    if (scoped && first.length === 0) continue
    const copies = ids.map((floor, i): LinkedCopy => ({
      id: floor,
      floor,
      rooms: scoped ? (i === 0 ? first : []) : plan.rooms.filter((room) => floorOf(room) === floor).map((room) => room.id),
      box: null,
      mirror: null,
    }))
    groups.push({ kind: 'floor', id: type.id, name: type.name ?? type.id, copies, scoped, own: new Set(type.own ?? []) })
  }
  const index = indexPlan(plan)
  for (const type of plan.unitTypes ?? []) {
    const copies: LinkedCopy[] = []
    for (const placement of type.placements) {
      const held = placement.rooms.map((id) => rooms.get(id)).filter((room): room is Room => room !== undefined)
      if (held.length === 0) continue
      const floor = placement.floor ?? floorOf(held[0]!)
      const points = held.filter((room) => floorOf(room) === floor).flatMap((room) => tryRoomPolygon(room, index) ?? [])
      if (points.length === 0) continue
      const xs = points.map((p) => p.x)
      const ys = points.map((p) => p.y)
      copies.push({
        id: placement.id,
        floor,
        rooms: held.filter((room) => floorOf(room) === floor).map((room) => room.id),
        box: { min: [Math.min(...xs), Math.min(...ys)], max: [Math.max(...xs), Math.max(...ys)] },
        mirror: placement.mirror ?? null,
      })
    }
    if (copies.length < 2) continue
    groups.push({ kind: 'unit', id: type.id, name: type.name ?? type.id, copies, scoped: true, own: new Set(type.own ?? []) })
  }
  return groups
}

/** How a point is carried from copy `from` to copy `to` of one group. */
export function carryBetween(from: LinkedCopy, to: LinkedCopy): Carry {
  if (from.box === null || to.box === null) return { point: (p) => [p[0], p[1]], flip: false }
  const a = from.box
  const b = to.box
  const flip = (from.mirror !== null) !== (to.mirror !== null)
  return {
    flip,
    point: (p) => {
      // Into the type's own frame, undoing the first copy's mirror, then out through the other's.
      let u = p[0] - a.min[0]
      let v = p[1] - a.min[1]
      if (from.mirror === 'east-west') u = a.max[0] - a.min[0] - u
      if (from.mirror === 'north-south') v = a.max[1] - a.min[1] - v
      if (to.mirror === 'east-west') u = b.max[0] - b.min[0] - u
      if (to.mirror === 'north-south') v = b.max[1] - b.min[1] - v
      return [b.min[0] + u, b.min[1] + v]
    },
  }
}

/** The copies of every part, found as they are asked for. */
export class LinkedParts {
  readonly groups: readonly LinkedGroup[]
  private readonly plan: FloorPlan
  private readonly index: ReturnType<typeof indexPlan>
  private readonly polygons = new Map<string, Pair[] | null>()
  private readonly walls: Map<string, Wall>
  private readonly openings: Map<string, Opening>
  private readonly items: Map<string, Item>
  private readonly rooms: Map<string, Room>
  /** For a scoped floor type, the rooms of each floor that are copies of the first floor's. */
  private readonly scopedRooms = new Map<string, readonly string[]>()
  /** The walls standing on each floor, and its rooms and items, as they are asked for. */
  private readonly floorParts = new Map<string, { walls: Wall[]; rooms: Room[]; items: Item[] }>()
  private byWall: Map<string, Opening[]> | null = null

  private on(floor: string): { walls: Wall[]; rooms: Room[]; items: Item[] } {
    let parts = this.floorParts.get(floor)
    if (parts === undefined) {
      parts = {
        walls: this.plan.walls.filter((wall) => wallStandsOn(this.plan, wall, floor)),
        rooms: this.plan.rooms.filter((room) => floorOf(room) === floor),
        items: (this.plan.items ?? []).filter((item) => floorOf(item) === floor),
      }
      this.floorParts.set(floor, parts)
    }
    return parts
  }

  private openingsIn(wall: string): readonly Opening[] {
    if (this.byWall === null) {
      this.byWall = new Map()
      for (const opening of this.plan.openings) this.byWall.set(opening.wall, [...(this.byWall.get(opening.wall) ?? []), opening])
    }
    return this.byWall.get(wall) ?? []
  }

  constructor(plan: FloorPlan) {
    this.plan = plan
    this.index = indexPlan(plan)
    this.groups = linkedGroups(plan)
    this.walls = new Map(plan.walls.map((wall) => [wall.id, wall]))
    this.openings = new Map(plan.openings.map((opening) => [opening.id, opening]))
    this.items = new Map((plan.items ?? []).map((item) => [item.id, item]))
    this.rooms = new Map(plan.rooms.map((room) => [room.id, room]))
  }

  /** Whether the plan links anything. */
  get any(): boolean {
    return this.groups.length > 0
  }

  private polygon(room: Room): Pair[] | null {
    if (!this.polygons.has(room.id)) {
      const polygon = tryRoomPolygon(room, this.index)
      this.polygons.set(room.id, polygon === null ? null : polygon.map((p): Pair => [p.x, p.y]))
    }
    return this.polygons.get(room.id)!
  }

  /** The rooms of a copy, a scoped floor type's other floors' found from the first floor's. */
  roomsOf(group: LinkedGroup, copy: LinkedCopy): readonly string[] {
    if (!(group.kind === 'floor' && group.scoped) || copy === group.copies[0]) return copy.rooms
    const key = `${group.id}\u0000${copy.id}`
    if (!this.scopedRooms.has(key)) {
      const first = group.copies[0]!
      const carry = carryBetween(first, copy)
      const found = first.rooms.flatMap((id) => {
        const room = this.rooms.get(id)
        const copied = room === undefined ? null : this.roomCopy(room, copy.floor, carry)
        return copied === null ? [] : [copied]
      })
      this.scopedRooms.set(key, found)
    }
    return this.scopedRooms.get(key)!
  }

  /** The walls round a copy's rooms (and their holes). */
  private wallsOf(group: LinkedGroup, copy: LinkedCopy): Set<string> {
    const out = new Set<string>()
    for (const id of this.roomsOf(group, copy)) {
      const room = this.rooms.get(id)
      if (room === undefined) continue
      for (const wall of room.boundary) out.add(wall)
      for (const hole of room.holes ?? []) for (const wall of hole) out.add(wall)
    }
    return out
  }

  /** Whether a part is in a copy: on its floor for a whole floor, else in or round its rooms. */
  private inCopy(list: LinkedList, id: string, group: LinkedGroup, copy: LinkedCopy): boolean {
    if (group.own.has(id)) return false
    if (group.kind === 'floor' && !group.scoped) {
      if (list === 'walls') {
        const wall = this.walls.get(id)
        return wall !== undefined && wallStandsOn(this.plan, wall, copy.floor)
      }
      if (list === 'rooms') return this.rooms.get(id) !== undefined && floorOf(this.rooms.get(id)!) === copy.floor
      if (list === 'openings') {
        const opening = this.openings.get(id)
        const wall = opening === undefined ? undefined : this.walls.get(opening.wall)
        return wall !== undefined && wallStandsOn(this.plan, wall, copy.floor)
      }
      const item = this.items.get(id)
      return item !== undefined && floorOf(item) === copy.floor
    }
    if (list === 'rooms') return this.roomsOf(group, copy).includes(id)
    if (list === 'walls') return this.wallsOf(group, copy).has(id)
    if (list === 'openings') {
      const opening = this.openings.get(id)
      return opening !== undefined && this.wallsOf(group, copy).has(opening.wall)
    }
    const item = this.items.get(id)
    return item !== undefined && floorOf(item) === copy.floor && this.inRooms(item.at, group, copy)
  }

  /** Whether a point on a copy's floor lies in one of its rooms. */
  inRooms(point: Pair, group: LinkedGroup, copy: LinkedCopy): boolean {
    return this.roomsOf(group, copy).some((id) => {
      const room = this.rooms.get(id)
      const polygon = room === undefined ? null : this.polygon(room)
      return polygon !== null && pointIn(point, polygon)
    })
  }

  /** The copies a part is in: each group and copy that holds it. */
  homesOf(list: LinkedList, id: string): CopyHome[] {
    const homes: CopyHome[] = []
    for (const group of this.groups) {
      for (const copy of group.copies) if (this.inCopy(list, id, group, copy)) homes.push({ group, copy })
    }
    return homes
  }

  /** The copies a room is in, or a point on a floor (for a part added there). */
  homesAt(floor: string, point: Pair | null, room: string | null): CopyHome[] {
    const homes: CopyHome[] = []
    for (const group of this.groups) {
      for (const copy of group.copies) {
        if (copy.floor !== floor) continue
        if (group.kind === 'floor' && !group.scoped) homes.push({ group, copy })
        else if (room !== null ? this.roomsOf(group, copy).includes(room) : point !== null && this.inRooms(point, group, copy)) homes.push({ group, copy })
      }
    }
    return homes
  }

  /** Every copy of a part on the other copies of every group it is in (but the groups `skip` names). */
  copiesOf(list: LinkedList, id: string, skip: ReadonlySet<string> = new Set()): PartCopy[] {
    const out: PartCopy[] = []
    const seen = new Set<string>([id])
    for (const { group, copy } of this.homesOf(list, id)) {
      if (skip.has(group.id)) continue
      for (const other of group.copies) {
        if (other === copy) continue
        const carry = carryBetween(copy, other)
        const found = this.copyOn(list, id, other.floor, carry, group.kind === 'unit')
        if (found === null || seen.has(found.id) || group.own.has(found.id) || !this.inCopy(list, found.id, group, other)) continue
        seen.add(found.id)
        out.push({ ...carry, ...found, group: group.id, copy: other.id, floor: other.floor, loose: group.kind === 'unit' })
      }
    }
    return out
  }

  /**
   * Every copy of a part, and every copy of those (a unit placed on a typical floor has copies on
   * each floor and in each placement), each with the carry from the part to it.
   */
  reach(list: LinkedList, id: string): PartCopy[] {
    const out: PartCopy[] = []
    const seen = new Set<string>([id])
    // A copy reached through a group has its other copies in that group already: only the others are asked.
    const queue: Array<{ id: string; carry: Carry; reversed: boolean; loose: boolean; via: string | null }> = [{ id, carry: { point: (p) => [p[0], p[1]], flip: false }, reversed: false, loose: false, via: null }]
    while (queue.length > 0) {
      const from = queue.shift()!
      for (const copy of this.copiesOf(list, from.id, new Set(from.via === null ? [] : [from.via]))) {
        if (seen.has(copy.id)) continue
        seen.add(copy.id)
        const carry: Carry = { point: (p) => copy.point(from.carry.point(p)), flip: from.carry.flip !== copy.flip }
        const reached: PartCopy = { ...copy, ...carry, reversed: from.reversed !== copy.reversed, loose: from.loose || copy.loose }
        out.push(reached)
        queue.push({ id: copy.id, carry, reversed: reached.reversed, loose: reached.loose, via: copy.group })
      }
    }
    return out
  }

  /**
   * The other places a part added at `point` on `floor` (in `room`, when it is known) goes to: each
   * other copy of every copy it stands in, and theirs, with the carry there and the steps taken.
   * `homes`, when given, are the copies it stands in (an opening's: its wall's).
   */
  placesOf(floor: string, point: Pair | null, room: string | null, homes: CopyHome[] | null = null): CopyPlace[] {
    const out: CopyPlace[] = []
    const seen = new Set<string>()
    const start: CopyPlace = { floor, point: (p) => [p[0], p[1]], flip: false, loose: false, steps: [] }
    const queue: Array<{ place: CopyPlace; homes: CopyHome[] }> = [{ place: start, homes: homes ?? this.homesAt(floor, point, room) }]
    for (const home of queue[0]!.homes) seen.add(`${home.group.id}\u0000${home.copy.id}`)
    while (queue.length > 0) {
      const { place, homes } = queue.shift()!
      for (const { group, copy } of homes) {
        for (const other of group.copies) {
          const key = `${group.id}\u0000${other.id}`
          if (other === copy || seen.has(key)) continue
          seen.add(key)
          const step = carryBetween(copy, other)
          const next: CopyPlace = {
            floor: other.floor,
            point: (p) => step.point(place.point(p)),
            flip: place.flip !== step.flip,
            loose: place.loose || group.kind === 'unit',
            steps: [...place.steps, { kind: group.kind, from: copy.id, to: other.id, fromFloor: copy.floor, toFloor: other.floor }],
          }
          out.push(next)
          const there = point === null ? null : next.point(point)
          const onward = this.homesAt(other.floor, there, null).filter((h) => !seen.has(`${h.group.id}\u0000${h.copy.id}`))
          for (const h of onward) seen.add(`${h.group.id}\u0000${h.copy.id}`)
          queue.push({ place: next, homes: onward })
        }
      }
    }
    return out
  }

  /** The copy of a part in a place `placesOf` or `reach` gave, and whether it runs the other way. */
  copyIn(list: LinkedList, id: string, place: Carry & { readonly floor: string; readonly loose: boolean }): { id: string; reversed: boolean } | null {
    return this.copyOn(list, id, place.floor, place, place.loose)
  }

  /** The other copies of every group a part is in, missed: those where no copy of it stands. */
  missedFor(list: LinkedList, id: string, found: readonly PartCopy[]): Array<{ group: string; copy: string }> {
    const reached = new Set(found.map((copy) => `${copy.group}\u0000${copy.copy}`))
    const missed: Array<{ group: string; copy: string }> = []
    for (const { group, copy } of this.homesOf(list, id)) {
      for (const other of group.copies) {
        if (other !== copy && !reached.has(`${group.id}\u0000${other.id}`)) missed.push({ group: group.id, copy: other.id })
      }
    }
    return missed
  }

  /** The part on `floor` that stands where `id` does once carried, and whether it runs the other way. */
  private copyOn(list: LinkedList, id: string, floor: string, carry: Carry, loose: boolean): { id: string; reversed: boolean } | null {
    if (list === 'walls') {
      const wall = this.walls.get(id)
      return wall === undefined ? null : this.wallCopy(wall, floor, carry, loose)
    }
    if (list === 'rooms') {
      const room = this.rooms.get(id)
      const found = room === undefined ? null : this.roomCopy(room, floor, carry)
      return found === null ? null : { id: found, reversed: false }
    }
    if (list === 'openings') {
      const opening = this.openings.get(id)
      return opening === undefined ? null : this.openingCopy(opening, floor, carry, loose)
    }
    const item = this.items.get(id)
    return item === undefined ? null : this.itemCopy(item, floor, carry)
  }

  /**
   * A wall's copy: the wall whose ends stand where its ends are carried. On a unit, where a wall's
   * ends meet the middles of walls round the unit that need not be alike, the wall on the same
   * line, as thick, that shares the most of its length with it, at least half the shorter's.
   */
  private wallCopy(wall: Wall, floor: string, carry: Carry, loose: boolean): { id: string; reversed: boolean } | null {
    const within = tolerance('linkedPlace')
    const start = carry.point(wall.start)
    const end = carry.point(wall.end)
    let best: { id: string; reversed: boolean; shared: number } | null = null
    for (const other of this.on(floor).walls) {
      if (other.id === wall.id || !roundish(other.thickness, wall.thickness, within)) continue
      if ((other.arc === undefined) !== (wall.arc === undefined)) continue
      if (near(other.start, start, within) && near(other.end, end, within)) return { id: other.id, reversed: false }
      if (near(other.start, end, within) && near(other.end, start, within)) return { id: other.id, reversed: true }
      if (!loose || wall.arc !== undefined) continue
      const shared = sharedLength(start, end, other.start, other.end, within)
      if (shared === null) continue
      const shorter = Math.min(Math.hypot(end[0] - start[0], end[1] - start[1]), Math.hypot(other.end[0] - other.start[0], other.end[1] - other.start[1]))
      if (shared < shorter / 2 || (best !== null && best.shared >= shared)) continue
      const along = (end[0] - start[0]) * (other.end[0] - other.start[0]) + (end[1] - start[1]) * (other.end[1] - other.start[1])
      best = { id: other.id, reversed: along < 0, shared }
    }
    return best === null ? null : { id: best.id, reversed: best.reversed }
  }

  private roomCopy(room: Room, floor: string, carry: Carry): string | null {
    const polygon = this.polygon(room)
    if (polygon === null) return null
    const within = tolerance('linkedPlace')
    const carried = polygon.map((p) => carry.point(p))
    for (const other of this.on(floor).rooms) {
      if (other.id === room.id) continue
      const shape = this.polygon(other)
      if (shape === null || shape.length !== carried.length) continue
      if (carried.every((p) => shape.some((q) => near(p, q, within)))) return other.id
    }
    return null
  }

  private openingCopy(opening: Opening, floor: string, carry: Carry, loose: boolean): { id: string; reversed: boolean } | null {
    const wall = this.walls.get(opening.wall)
    if (wall === undefined) return null
    const host = this.wallCopy(wall, floor, carry, loose)
    if (host === null) return null
    const within = tolerance('linkedPlace')
    const middle = carry.point(pair(wallPointAt(wall, opening.offset + opening.width / 2)))
    for (const other of this.openingsIn(host.id)) {
      if (other.wall !== host.id || other.id === opening.id || other.type !== opening.type || !roundish(other.width, opening.width, within)) continue
      const otherWall = this.walls.get(other.wall)!
      if (near(pair(wallPointAt(otherWall, other.offset + other.width / 2)), middle, within)) return { id: other.id, reversed: host.reversed }
    }
    return null
  }

  private itemCopy(item: Item, floor: string, carry: Carry): { id: string; reversed: boolean } | null {
    const within = tolerance('linkedPlace')
    const at = carry.point(item.at)
    for (const other of this.on(floor).items) {
      if (other.id === item.id || other.kind !== item.kind) continue
      if (near(other.at, at, within) && (carry.flip || roundish(other.turn ?? 0, item.turn ?? 0, within))) return { id: other.id, reversed: false }
    }
    return null
  }

  /**
   * Where an opening `width` wide whose middle is at `middle` on wall `wallId` lies on that wall's
   * copy `copyWall`, carried: its offset from the copy's start.
   */
  offsetOn(wallId: string, offset: number, width: number, copyWall: string, carry: Carry): number | null {
    const wall = this.walls.get(wallId)
    const copy = this.walls.get(copyWall)
    if (wall === undefined || copy === undefined || copy.arc !== undefined) return null
    const middle = carry.point(pair(wallPointAt(wall, offset + width / 2)))
    const dx = copy.end[0] - copy.start[0]
    const dy = copy.end[1] - copy.start[1]
    const length = Math.hypot(dx, dy)
    if (length === 0) return null
    return ((middle[0] - copy.start[0]) * dx + (middle[1] - copy.start[1]) * dy) / length - width / 2
  }

  /** A part by its list and id, as the plan holds it. */
  part(list: LinkedList, id: string): Wall | Room | Opening | Item | undefined {
    return list === 'walls' ? this.walls.get(id) : list === 'rooms' ? this.rooms.get(id) : list === 'openings' ? this.openings.get(id) : this.items.get(id)
  }
}

const pair = (p: { x: number; y: number }): Pair => [p.x, p.y]

/**
 * How much of segment a-b lies along segment c-d, when both lie on one line (each end of one no
 * further than `within` from the other's line); null when they do not.
 */
function sharedLength(a: Pair, b: Pair, c: Pair, d: Pair, within: number): number | null {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const length = Math.hypot(dx, dy)
  if (length === 0) return null
  const ux = dx / length
  const uy = dy / length
  const off = (p: Pair): number => Math.abs((p[0] - a[0]) * uy - (p[1] - a[1]) * ux)
  if (off(c) > within || off(d) > within) return null
  const along = (p: Pair): number => (p[0] - a[0]) * ux + (p[1] - a[1]) * uy
  const lo = Math.max(0, Math.min(along(c), along(d)))
  const hi = Math.min(length, Math.max(along(c), along(d)))
  return hi > lo ? hi - lo : null
}

/** Whether a point lies inside a polygon (even-odd). */
function pointIn(p: Pair, polygon: readonly Pair[]): boolean {
  let inside = false
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i]!
    const b = polygon[j]!
    if (a[1] > p[1] !== b[1] > p[1] && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside
  }
  return inside
}

/** What a floor range names: the floors' ids in floor order, or the words no floor answers to. */
export type FloorRange = { readonly floors: string[] } | { readonly unknown: string[] }

/**
 * The floors a range of floors names, in floor order (`level`): `l04-l33` (every floor from the
 * one to the other, either way round), `f1,f3,l10-l12`, a floor by its id or its name, or `all`.
 * A word that is a floor's id or name is that floor even when it holds a dash.
 */
export function floorsInRange(plan: FloorPlan, range: string | readonly string[]): FloorRange {
  const floors = planFloors(plan)
  const find = (word: string): number => {
    const w = word.trim()
    const byId = floors.findIndex((floor) => floor.id === w)
    if (byId >= 0) return byId
    const lower = w.toLowerCase()
    return floors.findIndex((floor) => floor.name.trim().toLowerCase() === lower)
  }
  const words = (typeof range === 'string' ? range.split(',') : range.flatMap((part) => part.split(','))).map((w) => w.trim()).filter((w) => w.length > 0)
  const picked = new Set<number>()
  const unknown: string[] = []
  for (const word of words) {
    if (word.toLowerCase() === 'all') {
      floors.forEach((_, i) => picked.add(i))
      continue
    }
    const one = find(word)
    if (one >= 0) {
      picked.add(one)
      continue
    }
    let spanned = false
    for (let at = word.indexOf('-'); at > 0; at = word.indexOf('-', at + 1)) {
      const from = find(word.slice(0, at))
      const to = find(word.slice(at + 1))
      if (from < 0 || to < 0) continue
      for (let i = Math.min(from, to); i <= Math.max(from, to); i++) picked.add(i)
      spanned = true
      break
    }
    if (!spanned) unknown.push(word)
  }
  if (unknown.length > 0) return { unknown }
  return { floors: [...picked].sort((a, b) => a - b).map((i) => floors[i]!.id) }
}
