/**
 * Where a 3D file's zero is, and how big its model is (VEW-97).
 *
 * A GLB is written from the plan's own coordinates, so its zero is wherever the plan's (0, 0) is:
 * the first room's corner, when that is how the plan was drawn. An agent who wants the model on a
 * table, or dropped into an engine's scene, asks for a zero it can use (`origin`) and a size
 * (`scale`, 1:50 or a factor). This works both out against the plan; the GLB writer puts them on
 * its root node and says them in its extras. `origin.ts` still decides the offset a far plan is
 * written near zero by; this moves the file's zero from there.
 *
 * Up is always the ground floor's level: that level is height 0 in the file.
 */
import type { FloorPlan } from '../plan'
import { floorElevations } from '../elevations'
import { planForFloor, resolveFloor } from '../floors'
import { openingPoint } from '../ground'
import { withPatterns } from '../patterns'
import type { Pair2 } from './origin'

/** The origins a model may be written from. */
export const EXPORT_ORIGINS = ['plan', 'centre', 'corner', 'door'] as const
export type ExportOriginWord = (typeof EXPORT_ORIGINS)[number]

/** The factors a model's scale may be, 1:1000 to 1000 times. */
export const MODEL_SCALE_RANGE = { min: 0.001, max: 1000 } as const

/** An origin as asked: a word, or a point on the plan in metres. */
export type ExportOriginAsk = ExportOriginWord | { readonly point: Pair2 }

export interface PlacementAsk {
  readonly origin?: ExportOriginAsk
  /** The factor the model is written at: 0.02 for 1:50. */
  readonly scale?: number
}

/** The ask worked out against the plan. */
export interface Placement {
  /** The point on the plan, in metres, that is the file's zero. */
  readonly at: Pair2
  /** How the origin was asked, `door` with the door's id. */
  readonly origin: { readonly mode: ExportOriginWord | 'point'; readonly door?: string }
  /** The height of the ground floor's level, in metres: the file's zero in height. */
  readonly up: number
  /** The factor the model is written at. */
  readonly scale: number
  /** The scale as it was asked, `1:50` or the factor's text. */
  readonly scaleText: string
}

/** An ask that cannot be met; the message says how to fix it. */
export class PlacementRefused extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'PlacementRefused'
  }
}

/**
 * A scale as written: `1:50` is a fiftieth, a bare number is the factor itself (`0.02`, `2`).
 * Refused when it is neither or lies outside `MODEL_SCALE_RANGE`.
 */
export function readModelScale(text: string): number {
  const given = text.trim()
  const ratio = /^1:([0-9]+(?:\.[0-9]+)?)$/.exec(given)
  const factor = /^[0-9]*\.?[0-9]+$/.test(given) ? Number(given) : Number.NaN
  const value = ratio !== null ? 1 / Number(ratio[1]) : factor
  if (!(value >= MODEL_SCALE_RANGE.min && value <= MODEL_SCALE_RANGE.max)) {
    throw new PlacementRefused(`${JSON.stringify(text)} is not a scale Grid writes a model at: give 1:N (1:50) or a factor (0.02), from 1:${1 / MODEL_SCALE_RANGE.min} to ${MODEL_SCALE_RANGE.max} times.`)
  }
  return value
}

/** An origin as written: a word, or `x,y` in plan metres. */
export function readOrigin(text: string): ExportOriginAsk {
  const given = text.trim().toLowerCase().replace('center', 'centre').replace(/^front[ -_]?door$/, 'door')
  if ((EXPORT_ORIGINS as readonly string[]).includes(given)) return given as ExportOriginWord
  const point = /^(-?[0-9]*\.?[0-9]+)\s*,\s*(-?[0-9]*\.?[0-9]+)$/.exec(given)
  if (point !== null) return { point: [Number(point[1]), Number(point[2])] }
  throw new PlacementRefused(`${JSON.stringify(text)} is not an origin Grid writes from: use ${EXPORT_ORIGINS.join(', ')}, or a point as x,y in metres such as 12.5,-3.`)
}

/** The ground floor's walls' ends, which are its footprint's corners. */
function footprint(plan: FloorPlan, floorId: string): Pair2[] {
  return planForFloor(plan, floorId).walls
    .filter((wall) => wall.virtual !== true)
    .flatMap((wall) => [wall.start, wall.end])
    .filter((p): p is [number, number] => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]))
}

/**
 * The ask worked out against the plan as it is stated: the point that is zero, the ground level
 * and the factor. Null when nothing was asked, so the file is written as it always was.
 */
export function resolvePlacement(stated: FloorPlan, ask: PlacementAsk): Placement | null {
  if (ask.origin === undefined && ask.scale === undefined) return null
  const plan = withPatterns(stated)
  const ground = resolveFloor(plan)
  const scale = ask.scale ?? 1
  const text = scale === 1 && ask.scale === undefined ? '1' : scale < 1 && Number.isInteger(1 / scale) ? `1:${1 / scale}` : String(scale)
  const up = floorElevations(plan).floors.get(ground)?.floorLevel ?? 0
  const origin = ask.origin ?? 'plan'
  const done = (at: Pair2, found: Placement['origin']): Placement => ({ at, origin: found, up, scale, scaleText: text })
  if (typeof origin === 'object') return done(origin.point, { mode: 'point' })
  if (origin === 'plan') return done([0, 0], { mode: 'plan' })
  if (origin === 'door') {
    // The widest door in an outside wall of the ground floor, the lowest id among equals.
    const walls = new Map(planForFloor(plan, ground).walls.map((wall) => [wall.id, wall] as const))
    const doors = planForFloor(plan, ground).openings
      .filter((opening) => opening.type === 'door' && walls.get(opening.wall)?.kind === 'exterior')
      .sort((a, b) => b.width - a.width || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    for (const door of doors) {
      const point = openingPoint(plan, door)
      if (point !== null) return done([point.x, point.y], { mode: 'door', door: door.id })
    }
    throw new PlacementRefused('origin door needs a door in an outside wall of the ground floor, and the plan has none: use centre or corner, or give the point as x,y in metres.')
  }
  const points = footprint(plan, ground)
  if (points.length === 0) throw new PlacementRefused(`origin ${origin} needs walls on the ground floor, and it has none: use plan, or give the point as x,y in metres.`)
  const xs = points.map((p) => p[0])
  const ys = points.map((p) => p[1])
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  return origin === 'corner' ? done([x0, y0], { mode: 'corner' }) : done([(x0 + x1) / 2, (y0 + y1) / 2], { mode: 'centre' })
}

/** What the file says of its placement, in the asset's extras and on the root node: `gridExport`. */
export function placementExtras(placement: Placement): Record<string, unknown> {
  const r = (v: number): number => Math.round(v * 1e6) / 1e6 + 0
  return {
    origin: { mode: placement.origin.mode, ...(placement.origin.door === undefined ? {} : { door: placement.origin.door }), x: r(placement.at[0]), y: r(placement.at[1]) },
    groundLevel: r(placement.up),
    scale: { factor: r(placement.scale), as: placement.scaleText }
  }
}
