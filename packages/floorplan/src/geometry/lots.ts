/**
 * ARE-95 (C13): the lots of a community, as `site.lots` states them, and the house placed on each
 * by reference.
 *
 * - A lot is the site's own, never a room: its area and the length round it are measured from its
 *   corners, its middle is the middle of its area, and nothing asks the ground between lots to be
 *   filled. Two lots that share ground (more than `areaReported`) are listed as overlapping, as a
 *   figure, never refused.
 * - A house is a plan file of the project, read by the caller and given here as its footprint
 *   (`siteMeasures`' footprint: every floor at or above its ground floor seen from above). It is
 *   mirrored left to right across the up line through the middle of the footprint's box, turned
 *   counter-clockwise about that middle, and that middle is put at the house's `at`, else the
 *   lot's middle. Nothing of the house plan is copied into this one.
 *
 * Pure: plain data in and out. Never throws on a plan the schema reads.
 */
import type { MultiPolygon, Pair } from 'polygon-clipping'
import type { FloorPlan, Lot, LotHouse } from '../types/floorplan'
import { boxOfRings, cutOutline, intersectionArea, multiArea, ringArea } from './polygons'
import { ringFault } from './ring'
import { tolerance } from './tolerances'

type Point = readonly [number, number]

/** One lot as the plan states it, measured. */
export interface PlanLot {
  readonly id: string
  readonly label: string | null
  readonly status: string | null
  readonly type: string | null
  readonly view: string | null
  /** Its corners, without a last point that repeats the first. */
  readonly points: readonly Point[]
  /** In square metres; 0 for a lot that crosses itself. */
  readonly area: number
  /** The length round it, in metres. */
  readonly perimeter: number
  /** The middle of its area, where its words are written and its house stands unless told. */
  readonly middle: Point
  /** True when its edges cross each other: it is drawn, and its area is not measured. */
  readonly crosses: boolean
  readonly house: LotHouse | null
}

/** A house's footprint placed on its lot. */
export interface PlacedHouse {
  /** The footprint where it stands, in this plan's metres. */
  readonly pieces: MultiPolygon
  /** Its area, m². */
  readonly area: number
  /** How much of it lies outside its lot, m²: 0 when it stands inside. */
  readonly outside: number
  /** Its area against the lot's, 0 to 1; null for a lot with no area. */
  readonly coverage: number | null
  /** Where the middle of its footprint stands, and how it was turned and mirrored. */
  readonly at: Point
  readonly turn: number
  readonly mirror: boolean
}

/** Two lots that share ground, and how much. */
export interface LotOverlap {
  readonly a: string
  readonly b: string
  readonly area: number
}

/** The corners of a ring without a last point written on the first again. */
function openRing(points: readonly Point[]): Point[] {
  const first = points[0]
  const last = points.at(-1)
  const closed = points.length > 1 && first !== undefined && last !== undefined && first[0] === last[0] && first[1] === last[1]
  return closed ? points.slice(0, -1) : [...points]
}

/** The middle of a ring's area; the average of its corners when it encloses none. */
export function ringMiddle(points: readonly Point[]): Point {
  let twice = 0
  let cx = 0
  let cy = 0
  for (let i = 0; i < points.length; i++) {
    const [ax, ay] = points[i]!
    const [bx, by] = points[(i + 1) % points.length]!
    const cross = ax * by - bx * ay
    twice += cross
    cx += (ax + bx) * cross
    cy += (ay + by) * cross
  }
  if (Math.abs(twice / 2) < tolerance('areaReported')) {
    const n = Math.max(points.length, 1)
    return [points.reduce((s, p) => s + p[0], 0) / n, points.reduce((s, p) => s + p[1], 0) / n]
  }
  return [cx / (3 * twice), cy / (3 * twice)]
}

/** One lot, measured. */
export function planLot(lot: Lot): PlanLot {
  const points = openRing(lot.points)
  const crosses = points.length < 3 || ringFault(points.map(([x, y]) => ({ x, y }))) !== null
  let perimeter = 0
  for (let i = 0; i < points.length; i++) {
    const [ax, ay] = points[i]!
    const [bx, by] = points[(i + 1) % points.length]!
    perimeter += Math.hypot(bx - ax, by - ay)
  }
  return {
    id: lot.id,
    label: lot.label ?? null,
    status: lot.status ?? null,
    type: lot.type ?? null,
    view: lot.view ?? null,
    points,
    area: crosses ? 0 : ringArea(points as Pair[]),
    perimeter,
    middle: ringMiddle(points),
    crosses,
    house: lot.house ?? null,
  }
}

/** Every lot the site states, measured, in the plan's order. */
export function planLots(plan: Pick<FloorPlan, 'site'>): PlanLot[] {
  return (plan.site?.lots ?? []).map(planLot)
}

/** Each pair of lots that shares more than `areaReported` of ground, in plan order. */
export function lotOverlaps(lots: readonly PlanLot[]): LotOverlap[] {
  const out: LotOverlap[] = []
  const sound = lots.filter((lot) => !lot.crosses)
  const boxes = sound.map((lot) => boxOfRings([lot.points as Pair[]]))
  sound.forEach((a, i) => {
    for (let j = i + 1; j < sound.length; j++) {
      const [p, q] = [boxes[i]!, boxes[j]!]
      if (!(p.x0 < q.x1 && q.x0 < p.x1 && p.y0 < q.y1 && q.y0 < p.y1)) continue
      let shared = 0
      try {
        shared = intersectionArea([a.points as Pair[]], [sound[j]!.points as Pair[]])
      } catch {
        shared = 0
      }
      if (shared >= tolerance('areaReported')) out.push({ a: a.id, b: sound[j]!.id, area: shared })
    }
  })
  return out
}

/**
 * The move of a house plan's point onto the lot: mirrored left to right about the middle of the
 * footprint's box when `mirror`, turned `turn` degrees counter-clockwise about it, and that middle
 * put at `at`.
 */
export function houseTransform(middle: Point, at: Point, turn: number, mirror: boolean): (p: Point) => [number, number] {
  const radians = (turn * Math.PI) / 180
  const [c, s] = [Math.cos(radians), Math.sin(radians)]
  return ([x, y]) => {
    const dx = (x - middle[0]) * (mirror ? -1 : 1)
    const dy = y - middle[1]
    return [at[0] + dx * c - dy * s, at[1] + dx * s + dy * c]
  }
}

/**
 * A house plan's footprint placed on its lot as the lot's `house` says, with the share of the lot
 * it covers and how much of it lies outside the lot. Null when the footprint is empty.
 */
export function placeHouse(lot: PlanLot, footprint: MultiPolygon): PlacedHouse | null {
  if (footprint.length === 0 || lot.house === null) return null
  const box = boxOfRings(footprint.flatMap((polygon) => polygon))
  const middle: Point = [(box.x0 + box.x1) / 2, (box.y0 + box.y1) / 2]
  const at: Point = lot.house.at ?? lot.middle
  const turn = lot.house.turn ?? 0
  const mirror = lot.house.mirror === true
  const move = houseTransform(middle, at, turn, mirror)
  // A mirror reverses each ring's way round; the clipping library takes either.
  const pieces: MultiPolygon = footprint.map((polygon) => polygon.map((ring) => ring.map((p) => move(p) as Pair)))
  const area = multiArea(pieces)
  const outsideCut = lot.crosses ? null : cutOutline('difference', pieces, [[lot.points as Pair[]]])
  const outside = lot.crosses ? area : outsideCut === null ? 0 : multiArea(outsideCut)
  return {
    pieces,
    area,
    outside: outside < tolerance('areaReported') ? 0 : outside,
    coverage: lot.area > 0 ? area / lot.area : null,
    at,
    turn,
    mirror,
  }
}
