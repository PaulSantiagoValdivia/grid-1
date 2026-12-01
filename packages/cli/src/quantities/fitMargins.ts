/**
 * CMD-104: what `grid_measure what=fit` adds to "does it fit": the margin on each side of the
 * shape when it stands in the middle of the spot it was found at, the largest shape of the same
 * proportions the room takes, and the clear width at each door on the way out for a body as wide
 * as the shape. An agent asked "how much room beside a 2.5 m engine" reads it, and works out
 * nothing by hand. It measures the room between wall faces and clear of the fixtures, as `fit` does.
 */
import { poleOfInaccessibility, rectInsidePolygon, spotsInside, tolerance, type Vec2 } from '@ongrid/floorplan/geometry'
import type { Survey, SurveyRoom } from './survey'
import { wideRoute } from './use'

type Holes = readonly (readonly Vec2[])[]

/** How far the shape could move in each direction of the drawing (north is up) before it meets a wall or a fixture. */
export interface FitMargins {
  /** Where the shape's middle stands: the spot it was found at, moved to balance each pair of margins. */
  readonly centre: Vec2
  readonly north: number
  readonly east: number
  readonly south: number
  readonly west: number
}

/** The largest shape of the proportions asked that the room takes. */
export interface LargestFit {
  /** A box: its width and depth, as asked (the same way round the shape was asked). */
  readonly width?: number
  readonly depth?: number
  /** A circle: its diameter. */
  readonly diameter?: number
  /** How many times the shape asked for it is (1 is the shape asked, above 1 is room to spare). */
  readonly scale: number
  readonly at: Vec2 | null
  readonly turned: boolean
}

/** A doorway on the way out and the clear width it leaves a body as wide as the shape. */
export interface DoorOut {
  readonly via: string
  readonly type: 'door' | 'window' | 'opening'
  readonly into: string
  readonly clear: number | null
  readonly passes: boolean
  readonly narrowedBy: readonly string[]
}

export interface FitOut {
  /** The width of the body that must get out: a box's narrower side, a circle's diameter. */
  readonly body: number
  readonly found: boolean
  readonly doors: readonly DoorOut[]
}

const STEPS = 200

function insideAt(room: SurveyRoom, holes: Holes, centre: Vec2, halfWidth: number, halfHeight: number): boolean {
  return rectInsidePolygon({ minX: centre.x - halfWidth, minY: centre.y - halfHeight, maxX: centre.x + halfWidth, maxY: centre.y + halfHeight }, room.polygon, holes)
}

/** The margins round a box of this size centred at `centre`: slide it each way until it no longer stands inside. */
export function fitMargins(room: SurveyRoom, clear: Holes, start: Vec2, halfWidth: number, halfHeight: number): FitMargins {
  const holes = clear.length === 0 ? room.holes : [...room.holes, ...clear]
  const xs = room.polygon.map((p) => p.x)
  const ys = room.polygon.map((p) => p.y)
  const reach = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys))
  let centre = start
  const slide = (dx: number, dy: number): number => {
    let ok = 0
    let bad = -1
    for (let i = 1; i <= STEPS; i++) {
      const d = (reach * i) / STEPS
      if (insideAt(room, holes, { x: centre.x + dx * d, y: centre.y + dy * d }, halfWidth, halfHeight)) ok = d
      else { bad = d; break }
    }
    if (bad < 0) return ok
    let lo = ok
    let hi = bad
    while (hi - lo > tolerance('joint')) {
      const mid = (lo + hi) / 2
      if (insideAt(room, holes, { x: centre.x + dx * mid, y: centre.y + dy * mid }, halfWidth, halfHeight)) lo = mid
      else hi = mid
    }
    return lo
  }
  const around = (): { north: number; east: number; south: number; west: number } => ({ north: slide(0, 1), east: slide(1, 0), south: slide(0, -1), west: slide(-1, 0) })
  // Centred: the spot is moved half the difference of each pair, so the two margins match where the room allows.
  const first = around()
  const moved = { x: centre.x + (first.east - first.west) / 2, y: centre.y + (first.north - first.south) / 2 }
  if (!insideAt(room, holes, moved, halfWidth, halfHeight)) return { centre, ...first }
  centre = moved
  return { centre, ...around() }
}

/** The largest box of the proportions asked (or circle) the room takes, clear of the fixtures. */
export function largestFit(room: SurveyRoom, clear: Holes, shape: { width: number; depth: number } | { diameter: number }): LargestFit {
  const holes = clear.length === 0 ? room.holes : [...room.holes, ...clear]
  if ('diameter' in shape) {
    const pole = poleOfInaccessibility(room.polygon, undefined, holes)
    const diameter = 2 * pole.distance
    return { diameter, scale: diameter / shape.diameter, at: pole.point, turned: false }
  }
  const spot = (scale: number): { at: Vec2; turned: boolean } | null => {
    const along = spotsInside(room.polygon, (shape.width * scale) / 2, (shape.depth * scale) / 2, holes)
    if (along.length > 0) return { at: along[0]!, turned: false }
    const turned = spotsInside(room.polygon, (shape.depth * scale) / 2, (shape.width * scale) / 2, holes)
    return turned.length > 0 ? { at: turned[0]!, turned: true } : null
  }
  const xs = room.polygon.map((p) => p.x)
  const ys = room.polygon.map((p) => p.y)
  const across = Math.max(...xs) - Math.min(...xs)
  const up = Math.max(...ys) - Math.min(...ys)
  let lo = 0
  let hi = Math.max(across, up) / Math.min(shape.width, shape.depth)
  let best: { at: Vec2; turned: boolean } | null = null
  while (hi - lo > tolerance('joint')) {
    const mid = (lo + hi) / 2
    const found = spot(mid)
    if (found === null) hi = mid
    else { lo = mid; best = found }
  }
  return { width: shape.width * lo, depth: shape.depth * lo, scale: lo, at: best?.at ?? null, turned: best?.turned ?? false }
}

/** The clear width of each doorway on the way out of the room, for a body as wide as the shape. */
export function fitOut(survey: Survey, room: SurveyRoom, shape: { width: number; depth: number } | { diameter: number }): FitOut {
  const body = 'diameter' in shape ? shape.diameter : Math.min(shape.width, shape.depth)
  const wide = wideRoute(survey, room.facts.id, 'outside', body)
  const way = wide === null ? null : (wide.way ?? wide.shortest)
  if (way === null) return { body, found: false, doors: [] }
  const doors = way.steps
    .filter((s): s is typeof s & { type: 'door' | 'window' | 'opening' } => s.type !== 'open side')
    .map((s) => ({ via: s.via, type: s.type, into: s.into, clear: s.clear, passes: s.clear !== null && s.clear + tolerance('joint') >= body, narrowedBy: s.narrowedBy }))
  return { body, found: true, doors }
}

/** The lines and the data `what=fit` adds to its answer (CMD-104). */
export function fitExtras(
  survey: Survey,
  room: SurveyRoom,
  shape: { width: number; depth: number } | { diameter: number },
  fit: { readonly fits: boolean; readonly at: Vec2 | null; readonly turned: boolean },
  clear: Holes,
  L: (metres: number) => string
): { lines: string[]; data: { margins: FitMargins | null; largest: LargestFit; out: FitOut } } {
  const lines: string[] = []
  let margins: FitMargins | null = null
  if (fit.fits && fit.at !== null) {
    const [w, d] = 'diameter' in shape ? [shape.diameter, shape.diameter] : fit.turned ? [shape.depth, shape.width] : [shape.width, shape.depth]
    margins = fitMargins(room, clear, fit.at, w / 2, d / 2)
    lines.push(`Margin on each side with it centred between the walls (north is up the drawing): north ${L(margins.north)}, east ${L(margins.east)}, south ${L(margins.south)}, west ${L(margins.west)}; each is how far it could slide that way before it met a wall or a fixture.`)
  }
  const largest = largestFit(room, clear, shape)
  if ('diameter' in shape) lines.push(`The largest circle the room takes is ${L(largest.diameter!)} across.`)
  else lines.push(`The largest rectangle of these proportions the room takes is ${L(largest.width!)} × ${L(largest.depth!)} (${largest.scale.toFixed(2)} times the one asked)${largest.turned ? ', turned a quarter' : ''}.`)
  const out = fitOut(survey, room, shape)
  if (!out.found) lines.push(`No way out of the room to the outside is found through the plan's doors and openings, so no door is measured for a body ${L(out.body)} wide.`)
  else if (out.doors.length === 0) lines.push(`The way out has no door or opening to pass, only open sides.`)
  else lines.push(`Clear width at each doorway on the way out, for a body ${L(out.body)} wide (a box's narrower side, a circle's diameter): ${out.doors.map((x) => `${x.type} "${x.via}" ${x.clear === null ? 'none' : L(x.clear)} (${x.passes ? 'passes' : 'too narrow'})`).join(', ')}.`)
  return { lines, data: { margins, largest, out } }
}
