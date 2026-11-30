/**
 * VEW-91: the site's ponds and lakes (`site.water`, `WaterBodySchema`), worked out from their
 * shoreline at normal water level, the top of the bank, the shelf under the water and the slope of
 * their sides.
 *
 * The shape at any level is the shoreline moved out (above the water) or in (below it) by how far
 * the side has run across at that level: above the water `slope` across per metre up, to the top of
 * the bank; below it `slope` per metre down to the shelf, the shelf's `width` level, and `slope`
 * again to the bottom. A shape moved by a distance is the shoreline with every point within that
 * distance of its edge added or taken away (edge strips and corner discs, `polygon-clipping`), so
 * its corners round as graded ground does. Every figure is the drawing's, measured; none is a rule.
 *
 * Levels are in the site's ground datum: metres from the ground floor's floor level.
 */
import type { MultiPolygon, Pair, Polygon } from 'polygon-clipping'
import type { FloorPlan, WaterBody } from '../types/floorplan'
import { cutOutline, multiArea, ringArea } from './polygons'
import { limit, tolerance } from './tolerances'

/** A water body's shoreline, counter-clockwise, without a closing point. */
export function shoreline(water: Pick<WaterBody, 'points'>): Pair[] {
  const ring = water.points.map(([x, y]): Pair => [x, y])
  const last = ring.at(-1)
  if (ring.length > 1 && last !== undefined && last[0] === ring[0]![0] && last[1] === ring[0]![1]) ring.pop()
  return ringArea(ring) < 0 ? ring.reverse() : ring
}

/** How long the shoreline is, round its edge. */
export function shorelineLength(water: Pick<WaterBody, 'points'>): number {
  const ring = shoreline(water)
  return ring.reduce((sum, a, i) => {
    const b = ring[(i + 1) % ring.length]!
    return sum + Math.hypot(b[0] - a[0], b[1] - a[1])
  }, 0)
}

/** Every point within `distance` of the ring's edge: a strip along each edge and a disc at each corner. */
function edgeBand(ring: readonly Pair[], distance: number): Polygon[] {
  const steps = Math.max(3, Math.round(limit('waterCornerSteps')))
  const shapes: Polygon[] = []
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length]!
    const length = Math.hypot(b[0] - a[0], b[1] - a[1])
    if (length > 0) {
      const nx = (-(b[1] - a[1]) / length) * distance
      const ny = ((b[0] - a[0]) / length) * distance
      shapes.push([[[a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny], [b[0] - nx, b[1] - ny], [a[0] - nx, a[1] - ny], [a[0] + nx, a[1] + ny]]])
    }
    // The disc is drawn round its corner a little outside the circle, so a side stays as far out.
    const r = distance / Math.cos(Math.PI / steps)
    const disc: Pair[] = []
    for (let k = 0; k < steps; k++) {
      const t = (2 * Math.PI * k) / steps
      disc.push([a[0] + r * Math.cos(t), a[1] + r * Math.sin(t)])
    }
    disc.push(disc[0]!)
    shapes.push([disc])
  })
  return shapes
}

/** The shoreline moved out by `across` (in when negative): its pieces, none when it closes up. */
export function waterOutlineAt(water: Pick<WaterBody, 'points'>, across: number): MultiPolygon {
  const ring = shoreline(water)
  const shape: Polygon = [[...ring, ring[0]!]]
  if (Math.abs(across) <= tolerance('samePoint')) return [shape]
  const band = edgeBand(ring, Math.abs(across))
  return cutOutline(across > 0 ? 'union' : 'difference', shape, band) ?? []
}

/** The levels a water body's figures are read between: its bottom (null when not stated), shelf, water and bank top. */
export interface WaterLevels {
  readonly bottom: number | null
  readonly shelf: number | null
  readonly level: number
  readonly bank: number | null
}

export function waterLevels(water: WaterBody): WaterLevels {
  return {
    bottom: water.bottom ?? null,
    shelf: water.shelf === undefined ? null : water.level - water.shelf.depth,
    level: water.level,
    bank: water.bank ?? null,
  }
}

/**
 * How far the side has run across from the shoreline at level `z`, out positive and in negative.
 * At the shelf's own level it is the shelf's outer edge, or with `belowShelf` its inner edge.
 */
export function acrossAt(water: WaterBody, z: number, belowShelf = false): number {
  const slope = water.slope ?? 0
  if (z >= water.level) return (z - water.level) * slope
  const down = water.level - z
  const shelf = water.shelf
  if (shelf === undefined || down < shelf.depth || (down === shelf.depth && !belowShelf)) return -down * slope
  return -(down * slope + shelf.width)
}

/** The area of the water body's shape at level `z`; nothing below its bottom. */
function areaAt(water: WaterBody, z: number, belowShelf: boolean, cache: Map<number, number>): number {
  const across = acrossAt(water, z, belowShelf)
  const known = cache.get(across)
  if (known !== undefined) return known
  const area = multiArea(waterOutlineAt(water, across))
  cache.set(across, area)
  return area
}

/** The volume between two levels, `low` up to `high`, inside the water body's sides; levels past its bottom or bank top are read at them. */
export function waterVolumeBetween(water: WaterBody, low: number, high: number): number {
  const bottom = water.bottom ?? -Infinity
  const top = water.bank ?? water.level
  const z0 = Math.max(Math.min(low, high), bottom)
  const z1 = Math.min(Math.max(low, high), top)
  if (!(z1 > z0) || !Number.isFinite(z0)) return 0
  const cache = new Map<number, number>()
  // The stretches the sides are smooth over: split at the shelf and at the water's level.
  const cuts = [z0, ...[waterLevels(water).shelf, water.level].filter((z): z is number => z !== null && z > z0 && z < z1), z1]
  const steps = 2 * Math.max(1, Math.round(limit('waterVolumeSteps') / 2))
  const shelfLevel = waterLevels(water).shelf
  let volume = 0
  for (let i = 0; i + 1 < cuts.length; i++) {
    const a = cuts[i]!
    const b = cuts[i + 1]!
    // A stretch below the shelf reads the shelf's inner edge at its top.
    const below = shelfLevel !== null && b <= shelfLevel
    const h = (b - a) / steps
    let sum = 0
    for (let k = 0; k <= steps; k++) {
      const weight = k === 0 || k === steps ? 1 : k % 2 === 1 ? 4 : 2
      sum += weight * areaAt(water, a + k * h, below, cache)
    }
    volume += (sum * h) / 3
  }
  return volume
}

/** A water body's figures, in metres, square metres and cubic metres; null where the site does not state what one needs. */
export interface WaterFigures {
  readonly id: string
  readonly label: string | null
  readonly level: number
  readonly bank: number | null
  readonly bottom: number | null
  readonly slope: number | null
  /** The area of the water at its normal level. */
  readonly area: number
  /** How long its shoreline is at its normal level. */
  readonly shoreline: number
  /** The water no deeper than the shelf: between the shoreline and the shelf's inner edge. */
  readonly shelfBand: number | null
  /** The area inside the top of the bank. */
  readonly bankArea: number | null
  /** The volume from the bottom up to the normal water level. */
  readonly volumeBelow: number | null
  /** The volume from the normal water level up to the top of the bank. */
  readonly volumeAbove: number | null
}

export function waterFigures(water: WaterBody): WaterFigures {
  const area = multiArea(waterOutlineAt(water, 0))
  return {
    id: water.id,
    label: water.label ?? null,
    level: water.level,
    bank: water.bank ?? null,
    bottom: water.bottom ?? null,
    slope: water.slope ?? null,
    area,
    shoreline: shorelineLength(water),
    shelfBand: water.shelf === undefined ? null : area - multiArea(waterOutlineAt(water, acrossAt(water, water.level - water.shelf.depth, true))),
    bankArea: water.bank === undefined ? null : multiArea(waterOutlineAt(water, acrossAt(water, water.bank))),
    volumeBelow: water.bottom === undefined ? null : waterVolumeBetween(water, water.bottom, water.level),
    volumeAbove: water.bank === undefined ? null : waterVolumeBetween(water, water.level, water.bank),
  }
}

/** The site's water bodies, none when it states none. */
export const planWater = (plan: Pick<FloorPlan, 'site'>): readonly WaterBody[] => plan.site?.water ?? []

/** The rings a water body is drawn with on plan: its shoreline, the shelf's inner edge and the top of the bank. */
export interface WaterDrawing {
  readonly id: string
  readonly label: string
  readonly level: number
  readonly shoreline: Pair[]
  readonly shelfEdge: Pair[][]
  readonly bankTop: Pair[][]
}

const outerRings = (pieces: MultiPolygon): Pair[][] => pieces.flatMap((polygon) => polygon).map((ring) => ring.slice(0, -1))

export function waterDrawing(water: WaterBody): WaterDrawing {
  const across = water.bank === undefined ? 0 : acrossAt(water, water.bank)
  return {
    id: water.id,
    label: water.label ?? '',
    level: water.level,
    shoreline: shoreline(water),
    shelfEdge: water.shelf === undefined ? [] : outerRings(waterOutlineAt(water, acrossAt(water, water.level - water.shelf.depth, true))),
    bankTop: water.bank === undefined || across <= tolerance('samePoint') ? [] : outerRings(waterOutlineAt(water, across)),
  }
}

/**
 * The bed's level under a point `inside` metres in from the shoreline: down the side, across the
 * shelf and down again, no lower than the bottom (or `waterDrawnDepth` below the water, drawn only,
 * when the site states none).
 */
export function bedLevelAt(water: WaterBody, inside: number): number {
  const slope = water.slope ?? 0
  const floor = water.bottom ?? water.level - limit('waterDrawnDepth')
  const shelf = water.shelf
  let down: number
  if (slope === 0) down = shelf !== undefined && inside < shelf.width ? shelf.depth : Infinity
  else if (shelf === undefined) down = inside / slope
  else if (inside <= shelf.depth * slope) down = inside / slope
  else if (inside <= shelf.depth * slope + shelf.width) down = shelf.depth
  else down = shelf.depth + (inside - shelf.depth * slope - shelf.width) / slope
  return Math.max(floor, water.level - down)
}

/** How far a point is inside the shoreline, to its nearest edge; negative outside it. */
export function insideShoreline(water: Pick<WaterBody, 'points'>, x: number, y: number): number {
  const ring = shoreline(water)
  let nearest = Infinity
  let inside = false
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length]!
    const dx = b[0] - a[0]
    const dy = b[1] - a[1]
    const length2 = dx * dx + dy * dy
    const t = length2 === 0 ? 0 : Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / length2))
    nearest = Math.min(nearest, Math.hypot(x - (a[0] + t * dx), y - (a[1] + t * dy)))
    if (a[1] > y !== b[1] > y && x < a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0])) inside = !inside
  })
  return inside ? nearest : -nearest
}

/** A stretch of a line through a water body: from `x0` to `x1` metres along the line, the water's level and its bed. */
export interface WaterCrossing {
  readonly id: string
  readonly x0: number
  readonly x1: number
  readonly level: number
  /** The bed along the stretch, `[x, level]`, from `x0` to `x1`. */
  readonly bed: [number, number][]
}

/**
 * Where the line from `from` to `to` runs through the site's water, each stretch with its bed.
 * ARE-90: `more`, other bodies of water to cross after the site's own: its pools as hollows.
 */
export function waterCrossings(plan: Pick<FloorPlan, 'site'>, from: readonly [number, number], to: readonly [number, number], more: readonly WaterBody[] = []): WaterCrossing[] {
  const length = Math.hypot(to[0] - from[0], to[1] - from[1])
  if (length === 0) return []
  const ux = (to[0] - from[0]) / length
  const uy = (to[1] - from[1]) / length
  const steps = Math.max(2, Math.round(limit('waterCornerSteps')))
  const crossings: WaterCrossing[] = []
  for (const water of [...planWater(plan), ...more]) {
    const ring = shoreline(water)
    // Where the line crosses the shoreline, as distances along it.
    const hits: number[] = []
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length]!
      const ex = b[0] - a[0]
      const ey = b[1] - a[1]
      const den = ux * ey - uy * ex
      if (den === 0) return
      const t = ((a[0] - from[0]) * ey - (a[1] - from[1]) * ex) / den
      const s = ((a[0] - from[0]) * uy - (a[1] - from[1]) * ux) / den
      if (s >= 0 && s < 1 && t >= 0 && t <= length) hits.push(t)
    })
    const ends = [0, ...hits.sort((p, q) => p - q), length]
    for (let i = 0; i + 1 < ends.length; i++) {
      const x0 = ends[i]!
      const x1 = ends[i + 1]!
      if (x1 - x0 <= tolerance('samePoint')) continue
      const mid = (x0 + x1) / 2
      if (insideShoreline(water, from[0] + ux * mid, from[1] + uy * mid) <= 0) continue
      const bed: [number, number][] = []
      for (let k = 0; k <= steps; k++) {
        const x = x0 + ((x1 - x0) * k) / steps
        bed.push([x, bedLevelAt(water, Math.max(0, insideShoreline(water, from[0] + ux * x, from[1] + uy * x)))])
      }
      crossings.push({ id: water.id, x0, x1, level: water.level, bed })
    }
  }
  return crossings
}
