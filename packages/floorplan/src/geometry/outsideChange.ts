/**
 * CMD-66: what a change did to the outside of the building, so that every write and edit says it,
 * whether or not a brief is kept beside the plan.
 *
 * The outline is the one a slab covers (`slabOutline`) of the building alone (`buildingPlan`: a
 * walled balcony or garden is no part of it), as the building will be after the work. For each
 * floor in both versions, the box round the outline gives the sides that went out or came in and
 * the overall size, to the outside faces of the walls. A box that stayed with floor added or taken
 * away inside it is said as a change within the same size. North is the top of the drawing.
 *
 * Pure: two plans in, sentences out. Neither plan is changed, and it never throws on a plan the
 * schema reads: an outline that cannot be worked out on one side only is said as not told.
 */
import polygonClipping from 'polygon-clipping'
import type { MultiPolygon } from 'polygon-clipping'
import { joined, name, num, said, type Said } from '../messages/say'
import type { MessageKey } from '../messages/en'
import { METRES, showArea, showLength, type Display } from '../types/units'
import { planInState } from './phases'
import { indexPlan, type FloorPlan, type Room } from './plan'
import { floorOf, planFloors } from './floors'
import { buildingPlan } from './outdoor'
import { validatePlan } from './validate'
import { outlineKnown, slabOutline } from './outline'
import { tryRoomPolygon } from './room'
import { boxOfRings, multiArea, type Box } from './polygons'
import { tolerance } from './tolerances'

export interface OutsideChangeOptions {
  /** The whole plan was mirrored or turned: only a change of the overall size is said. */
  readonly whole?: boolean
  /** The later plan may be drawn from another origin (rooms text or a scan written again). */
  readonly redrawn?: boolean
  /** How lengths and areas are shown; metres when left out. */
  readonly display?: Display
}

type Shift = readonly [number, number]

interface FloorOutside {
  readonly id: string
  readonly name: string
  readonly level: number
  /** The outline's pieces, none when the walls close no floor; null when it cannot be worked out. */
  readonly pieces: MultiPolygon | null
}

const boxOf = (pieces: MultiPolygon): Box => boxOfRings(pieces.flatMap((piece) => piece))

function outsides(stated: FloorPlan): FloorOutside[] {
  const after = planInState(stated, 'after')
  const plan = buildingPlan(after)
  const broken = validatePlan(plan, indexPlan(plan), { spaces: false }).broken
  return planFloors(plan).map((floor) => {
    const outline = slabOutline(plan, floor.id, broken)
    return { id: floor.id, name: floor.name || floor.id, level: floor.level, pieces: outlineKnown(outline) ? outline.pieces : null }
  })
}

/**
 * Where the later plan's origin is: none when any room that kept its floor, id and size stayed where
 * it was; else the offset most such rooms moved by, and none when two offsets lead.
 */
function originShift(before: FloorPlan, after: FloorPlan): Shift {
  const boxes = (plan: FloorPlan): Map<string, Box> => {
    const index = indexPlan(plan)
    const key = (room: Room): string => `${floorOf(room)}|${room.id}`
    return new Map(
      plan.rooms.flatMap((room) => {
        const ring = tryRoomPolygon(room, index)
        return ring === null || ring.length < 3 ? [] : [[key(room), boxOfRings([ring.map((p): [number, number] => [p.x, p.y])])] as const]
      })
    )
  }
  const least = tolerance('diffMovement')
  const later = boxes(after)
  const found: { shift: Shift; count: number }[] = []
  for (const [key, was] of boxes(before)) {
    const is = later.get(key)
    if (is === undefined || Math.abs(is.x1 - is.x0 - (was.x1 - was.x0)) >= least || Math.abs(is.y1 - is.y0 - (was.y1 - was.y0)) >= least) continue
    const shift: Shift = [is.x0 - was.x0, is.y0 - was.y0]
    const same = found.find((f) => Math.abs(f.shift[0] - shift[0]) < least && Math.abs(f.shift[1] - shift[1]) < least)
    if (same) same.count += 1
    else found.push({ shift, count: 1 })
  }
  if (found.some((f) => Math.hypot(...f.shift) < least)) return [0, 0]
  const most = Math.max(0, ...found.map((f) => f.count))
  const leading = found.filter((f) => f.count === most)
  return leading.length === 1 ? leading[0]!.shift : [0, 0]
}

const moveBy = (pieces: MultiPolygon, [dx, dy]: Shift): MultiPolygon =>
  pieces.map((piece) => piece.map((ring) => ring.map(([x, y]): [number, number] => [x + dx, y + dy])))

interface Words {
  readonly length: (metres: number) => ReturnType<typeof num>
  readonly area: (squareMetres: number) => ReturnType<typeof num>
  readonly size: (box: Box) => Said
}

function wordsIn(display: Display): Words {
  const length = (metres: number) => num(showLength(metres, display))
  return {
    length,
    area: (squareMetres) => num(showArea(squareMetres, display)),
    size: (box) => said('outside.size', { width: length(box.x1 - box.x0), depth: length(box.y1 - box.y0) })
  }
}

/** Whether two boxes have another width or depth. */
function resized(a: Box, b: Box): boolean {
  const least = tolerance('diffMovement')
  return Math.abs(a.x1 - a.x0 - (b.x1 - b.x0)) >= least || Math.abs(a.y1 - a.y0 - (b.y1 - b.y0)) >= least
}

/** The sides of the box that went out or came in. */
function sidesMoved(a: Box, b: Box, words: Words): Said[] {
  const sides: readonly (readonly [number, MessageKey, MessageKey])[] = [
    [b.y1 - a.y1, 'outside.out.north', 'outside.in.north'],
    [a.y0 - b.y0, 'outside.out.south', 'outside.in.south'],
    [b.x1 - a.x1, 'outside.out.east', 'outside.in.east'],
    [a.x0 - b.x0, 'outside.out.west', 'outside.in.west']
  ]
  return sides.flatMap(([out, grew, shrank]) => (Math.abs(out) < tolerance('diffMovement') ? [] : [said(out > 0 ? grew : shrank, { by: words.length(Math.abs(out)) })]))
}

/** The floor added to and taken from an outline, in m²; null when the two cannot be cut. */
function areaMoved(a: MultiPolygon, b: MultiPolygon): { readonly added: number; readonly taken: number } | null {
  try {
    return { added: multiArea(polygonClipping.difference(b, a)), taken: multiArea(polygonClipping.difference(a, b)) }
  } catch {
    return null
  }
}

/** What happened to one floor's outline, or null when it stayed. */
function floorSaid(was: MultiPolygon, is: MultiPolygon, whole: boolean, words: Words): Said | null {
  const a = boxOf(was)
  const b = boxOf(is)
  const sizes = { before: words.size(a), after: words.size(b) }
  if (whole) return resized(a, b) ? said('outside.resized', sizes) : null
  const sides = sidesMoved(a, b, words)
  if (sides.length > 0) return said('outside.moved', { sides: joined(sides, 'join.comma', 'join.and'), ...sizes })
  const moved = areaMoved(was, is)
  if (moved === null) return null
  const parts = [
    ...(moved.added < tolerance('areaReported') ? [] : [said('outside.added', { area: words.area(moved.added) })]),
    ...(moved.taken < tolerance('areaReported') ? [] : [said('outside.taken', { area: words.area(moved.taken) })])
  ]
  return parts.length === 0 ? null : said('outside.within', { parts: joined(parts, 'join.comma', 'join.and'), size: sizes.after })
}

/** What the change from `before` to `after` did to the outside outline and overall size; empty when nothing. */
export function outsideChange(before: FloorPlan, after: FloorPlan, options: OutsideChangeOptions = {}): Said[] {
  const words = wordsIn(options.display ?? METRES)
  const whole = options.whole === true
  const shift: Shift = options.redrawn === true ? originShift(before, after) : [0, 0]
  const was = outsides(before).map((floor) => ({ ...floor, pieces: floor.pieces === null ? null : moveBy(floor.pieces, shift) }))
  const is = outsides(after)
  // Floors are paired by id; what is left, by level.
  const taken = new Set(is.filter((floor) => was.some((other) => other.id === floor.id)).map((floor) => floor.id))
  const pairOf = (floor: FloorOutside): FloorOutside | undefined => {
    const own = is.find((other) => other.id === floor.id)
    if (own !== undefined) return own
    const level = is.find((other) => other.level === floor.level && !taken.has(other.id))
    if (level !== undefined) taken.add(level.id)
    return level
  }

  const found: { sentence: Said; key: string; floors: string[] }[] = []
  const add = (sentence: Said, floor: string): void => {
    const key = JSON.stringify(sentence)
    const same = found.find((f) => f.key === key)
    if (same) same.floors.push(floor)
    else found.push({ sentence, key, floors: [floor] })
  }
  for (const floor of was) {
    const other = pairOf(floor)
    if (other === undefined) continue
    const a = floor.pieces
    const b = other.pieces
    const drawn = (pieces: MultiPolygon | null): pieces is MultiPolygon => pieces !== null && pieces.length > 0
    if (drawn(a) && drawn(b)) {
      const sentence = floorSaid(a, b, whole, words)
      if (sentence !== null) add(sentence, other.name)
    } else if (drawn(a) || drawn(b)) add(said(drawn(a) ? 'outside.unknown.now' : 'outside.unknown.before'), other.name)
  }

  const manyFloors = Math.max(was.length, is.length) > 1
  if (found.length > 0) {
    return found.map(({ sentence, floors }) =>
      !manyFloors
        ? sentence
        : said(floors.length === 1 ? 'outside.floor' : 'outside.floors', { floors: joined(floors.map((floor) => name(floor)), 'join.comma', 'join.and'), change: sentence })
    )
  }
  // No floor in both changed: a floor added or removed may still change the size round them all.
  const all = (floors: readonly FloorOutside[]): MultiPolygon => floors.flatMap((floor) => floor.pieces ?? [])
  const a = all(was)
  const b = all(is)
  if (a.length === 0 || b.length === 0 || was.some((f) => f.pieces === null) || is.some((f) => f.pieces === null)) return []
  const boxes = { a: boxOf(a), b: boxOf(b) }
  const changed = whole ? resized(boxes.a, boxes.b) : sidesMoved(boxes.a, boxes.b, words).length > 0
  return changed ? [said('outside.allFloors', { before: words.size(boxes.a), after: words.size(boxes.b) })] : []
}
