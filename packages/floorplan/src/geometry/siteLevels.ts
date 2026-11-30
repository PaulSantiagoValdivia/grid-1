/**
 * ARE-90: the garden's levels: what the site's things (C13) say of the ground, the outdoor steps
 * and ramps between two levels, the retaining walls and the pools as hollows.
 *
 * Every level is in the site's ground datum (C7): metres from the ground floor's floor level.
 *
 * - **The ground.** A thing that states its `level` is part of the ground, as LVL-30's pads and
 *   breaklines are: an area (paving, a deck, a lawn, a pool's edge) or a path's strip is a pad flat
 *   at it; a line (a kerb, a fence's foot) a breakline along it; a point (a tree, a lighting point)
 *   a spot level. A path or steps drawn by their walking line with `levels` are two breaklines,
 *   along the two edges of the strip, rising from the first level at the line's first point to the
 *   second at its last. A retaining wall with `sides` is two breaklines, one on each face, each at
 *   the ground on its side, so the ground steps down across the wall. A thing whose lines cross a
 *   line the site states (a breakline, a pad's edge) or a thing's kept before it is set aside and
 *   named (`setAside`): the ground cannot take two levels where they cross.
 * - **Outdoor steps and ramps** (`outdoorSteps`): steps with `levels` climb their rise in risers
 *   worked out as a stair's are (LVL-3: the number that brings twice the riser plus the going
 *   nearest `stairStepLength`, one flight, its last riser onto the top), or in the `risers` the
 *   plan states; the run is the walking line's length, or, for steps drawn as a shape, its length
 *   along its longest edge. A path with `levels` is a ramp: its slope is the rise over its length.
 * - **Retaining walls** (`retainingWalls`): the ground on each side and the height held back.
 * - **Pools** (`poolHollows`): each pool as a hollow under its level (the ground at its middle when
 *   it states none), `depth` deep, else `waterDrawnDepth`, for the section to draw as water over
 *   its bed.
 *
 * Nothing here judges a riser, a going, a slope or a wall against a figure: the plan is drawn and
 * measured, never checked against a code. Pure, and never throws.
 */

import { SITE_THING_SHAPES, type SiteThing, type WaterBody } from '../types/floorplan'
import type { FloorPlan } from './plan'
import { pathRings } from './plot'
import { limit, tolerance } from './tolerances'
import type { Vec2 } from './vec2'
import { fromTuple, signedArea } from './vec2'

/** A point of the ground with its level. */
export interface ThingLevel {
  readonly at: Vec2
  readonly level: number
}

/** What one thing adds to the ground: pads, lines and points, all from the thing `thing`. */
export interface ThingGroundPart {
  readonly thing: string
  readonly pads: readonly { readonly ring: readonly Vec2[]; readonly level: number }[]
  readonly lines: readonly (readonly ThingLevel[])[]
  readonly points: readonly ThingLevel[]
}

/** The things' part of the ground, and the things set aside because their lines cross another's. */
export interface ThingGround {
  readonly parts: readonly ThingGroundPart[]
  readonly setAside: readonly string[]
}

type Site = NonNullable<FloorPlan['site']>

const finite = (p: readonly [number, number]): boolean => Number.isFinite(p[0]) && Number.isFinite(p[1])
const pointsOf = (thing: SiteThing): Vec2[] => (thing.points ?? []).filter(finite).map(fromTuple)

/** The ring without a last point that repeats the first. */
function openRing(points: readonly Vec2[]): Vec2[] {
  const last = points.at(-1)
  return points.length > 1 && last !== undefined && last.x === points[0]!.x && last.y === points[0]!.y ? points.slice(0, -1) : [...points]
}

/** How far along the line each of its points is, from its first. */
function distances(points: readonly Vec2[]): number[] {
  const out = [0]
  for (let i = 1; i < points.length; i++) out.push(out[i - 1]! + Math.hypot(points[i]!.x - points[i - 1]!.x, points[i]!.y - points[i - 1]!.y))
  return out
}

/** The line moved `by` metres to its left (right when negative), each point along the mean of the normals of the pieces it joins. */
function offsetLine(points: readonly Vec2[], by: number): Vec2[] {
  const normals: Vec2[] = []
  for (let i = 0; i + 1 < points.length; i++) {
    const d = { x: points[i + 1]!.x - points[i]!.x, y: points[i + 1]!.y - points[i]!.y }
    const l = Math.hypot(d.x, d.y)
    normals.push(l > 0 ? { x: -d.y / l, y: d.x / l } : { x: 0, y: 0 })
  }
  return points.map((p, i) => {
    const a = normals[Math.max(0, i - 1)]!
    const b = normals[Math.min(normals.length - 1, i)]!
    const m = { x: a.x + b.x, y: a.y + b.y }
    const l = Math.hypot(m.x, m.y)
    const n = l > 0 ? { x: m.x / l, y: m.y / l } : a
    // Out to the mitre, so a bend keeps the strip's width.
    const k = l > 0 ? by / Math.max(0.5, (n.x * a.x + n.y * a.y)) : by
    return { x: p.x + n.x * k, y: p.y + n.y * k }
  })
}

/** The line's points with their levels, rising evenly by distance from `from` at its first point to `to` at its last. */
function rising(points: readonly Vec2[], from: number, to: number): ThingLevel[] {
  const along = distances(points)
  const total = along.at(-1) ?? 0
  return points.map((at, i) => ({ at, level: total > 0 ? from + ((to - from) * along[i]!) / total : from }))
}

/** Whether steps are drawn by their walking line (points and a width), not as a shape. */
export const walkedSteps = (thing: Pick<SiteThing, 'kind' | 'width'>): boolean => thing.kind === 'steps' && thing.width !== undefined

/** What one thing adds to the ground, before any crossing is looked for; null when it adds nothing. */
function groundPart(thing: SiteThing): ThingGroundPart | null {
  const points = pointsOf(thing)
  const shape = SITE_THING_SHAPES[thing.kind]
  const part = (pads: ThingGroundPart['pads'], lines: ThingGroundPart['lines'], spots: ThingGroundPart['points']): ThingGroundPart | null =>
    pads.length + lines.length + spots.length === 0 ? null : { thing: thing.id, pads, lines, points: spots }
  // A retaining wall: the ground on each face, at the level of its side.
  if (thing.kind === 'retaining-wall' && thing.sides !== undefined && points.length >= 2) {
    const half = (thing.width ?? limit('retainingWallDrawn')) / 2
    return part([], [offsetLine(points, half).map((at) => ({ at, level: thing.sides!.left })), offsetLine(points, -half).map((at) => ({ at, level: thing.sides!.right }))], [])
  }
  const walked = shape === 'strip' || walkedSteps(thing) || (shape === 'line' && thing.width !== undefined)
  // A path or steps between two levels: the two edges of the strip, rising along it.
  if (thing.levels !== undefined && walked && thing.width !== undefined && points.length >= 2) {
    const [from, to] = thing.levels
    const half = thing.width / 2
    return part([], [rising(offsetLine(points, half), from, to), rising(offsetLine(points, -half), from, to)], [])
  }
  const level = thing.level
  if (level === undefined) return null
  if (walked && thing.width !== undefined && points.length >= 2) return part(pathRings(points, thing.width).map((ring) => ({ ring, level })), [], [])
  if (shape === 'line' || (shape === 'any' && points.length === 2)) return points.length >= 2 ? part([], [points.map((at) => ({ at, level }))], []) : null
  if (shape === 'area' || (shape === 'any' && points.length >= 3)) {
    const ring = openRing(points)
    return ring.length >= 3 && Math.abs(signedArea(ring)) > tolerance('noArea') ? part([{ ring, level }], [], []) : null
  }
  const at = thing.at !== undefined && finite(thing.at) ? fromTuple(thing.at) : null
  return at === null ? null : part([], [], [{ at, level }])
}

type Piece = readonly [Vec2, Vec2]

/** Whether two pieces cross at a point inside both: touching at an end, or running along each other, is not crossing. */
function cross(a: Piece, b: Piece): boolean {
  const side = (p: Vec2, q: Vec2, r: Vec2): number => {
    const v = (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x)
    return Math.abs(v) <= tolerance('onLine') ? 0 : Math.sign(v)
  }
  return side(a[0], a[1], b[0]) * side(a[0], a[1], b[1]) < 0 && side(b[0], b[1], a[0]) * side(b[0], b[1], a[1]) < 0
}

const chainPieces = (chain: readonly Vec2[], closed: boolean): Piece[] => {
  const out: Piece[] = []
  for (let i = 0; i + 1 < chain.length; i++) out.push([chain[i]!, chain[i + 1]!])
  if (closed && chain.length >= 3) out.push([chain.at(-1)!, chain[0]!])
  return out
}

/** The pieces of the lines the site itself states: its breaklines and its pads' edges. */
function statedPieces(site: Site): Piece[] {
  const out: Piece[] = []
  for (const line of site.breaklines ?? []) out.push(...chainPieces(line.points.map((p) => ({ x: p[0], y: p[1] })), false))
  for (const pad of site.pads ?? []) out.push(...chainPieces(openRing(pad.points.map(fromTuple)), true))
  return out
}

const partPieces = (part: ThingGroundPart): Piece[] => [...part.pads.flatMap((pad) => chainPieces(pad.ring, true)), ...part.lines.flatMap((line) => chainPieces(line.map((p) => p.at), false))]

const NONE: ThingGround = { parts: [], setAside: [] }
const kept = new WeakMap<Site, ThingGround>()

/** The things' part of the ground: see the module's header. Kept with a frozen site it is read from. */
export function thingGround(site: Site | undefined): ThingGround {
  if (site === undefined) return NONE
  const known = kept.get(site)
  if (known !== undefined) return known
  const found = workOutThingGround(site)
  // Only a frozen site is kept: one that may still change is worked out again.
  if (Object.isFrozen(site) && Object.isFrozen(site.things ?? [])) kept.set(site, found)
  return found
}

function workOutThingGround(site: Site): ThingGround {
  const things = site.things ?? []
  if (!things.some((t) => t.level !== undefined || t.levels !== undefined || t.sides !== undefined)) return NONE
  const parts: ThingGroundPart[] = []
  const setAside: string[] = []
  const taken = statedPieces(site)
  for (const thing of things) {
    const part = groundPart(thing)
    if (part === null) continue
    const own = partPieces(part)
    if (own.some((p) => taken.some((q) => cross(p, q)))) {
      setAside.push(thing.id)
      continue
    }
    parts.push(part)
    taken.push(...own)
  }
  return { parts, setAside }
}

/** Whether any thing of the site states a level the ground passes through. */
export const statesThingLevels = (site: Site | undefined): boolean => thingGround(site).parts.length > 0

/** Outdoor steps or a ramp between two levels, worked out. */
export interface OutdoorStep {
  readonly id: string
  readonly kind: 'steps' | 'ramp'
  readonly label: string | null
  readonly low: number
  readonly high: number
  /** How far it climbs, metres: `high - low`. */
  readonly rise: number
  /** How far it runs on plan, along its walking line (steps drawn as a shape: along its longest edge). */
  readonly run: number
  /** Steps: how many risers, and whether the plan states them; null on a ramp. */
  readonly risers: number | null
  readonly risersStated: boolean
  /** Steps: each riser's height and each tread's going, metres; null on a ramp. */
  readonly riser: number | null
  readonly going: number | null
  /** A ramp: its slope in percent, rise over run times 100; null on steps. */
  readonly slope: number | null
}

/** The most risers outdoor steps are tried with when the plan states none, as a stair is. */
const MOST_RISERS = 600

/** The number of risers that brings twice the riser plus the going nearest the stride: a stair's rule (LVL-3), one flight. */
export function outdoorRisers(rise: number, run: number): number {
  const stride = limit('stairStepLength')
  let best = 2
  let bestScore = Infinity
  for (let n = 2; n <= MOST_RISERS; n++) {
    const score = Math.abs((2 * rise) / n + run / (n - 1) - stride)
    if (score < bestScore) {
      best = n
      bestScore = score
    }
  }
  return best
}

/** How far a shape runs along its longest edge: its extent in that direction. */
function runAlongLongest(ring: readonly Vec2[]): number {
  let dir = { x: 1, y: 0 }
  let longest = 0
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i]!
    const b = ring[(i + 1) % ring.length]!
    const l = Math.hypot(b.x - a.x, b.y - a.y)
    if (l > longest) {
      longest = l
      dir = { x: (b.x - a.x) / l, y: (b.y - a.y) / l }
    }
  }
  const along = ring.map((p) => p.x * dir.x + p.y * dir.y)
  return along.length === 0 ? 0 : Math.max(...along) - Math.min(...along)
}

/** The site's steps and ramps between two levels, worked out, in the plan's order. */
export function outdoorSteps(site: Site | undefined): OutdoorStep[] {
  const out: OutdoorStep[] = []
  for (const thing of site?.things ?? []) {
    if (thing.levels === undefined || !(thing.kind === 'steps' || thing.kind === 'path')) continue
    const points = pointsOf(thing)
    const [a, b] = thing.levels
    const [low, high] = a <= b ? [a, b] : [b, a]
    const rise = high - low
    const lined = thing.kind === 'path' || walkedSteps(thing)
    const run = lined ? (distances(points).at(-1) ?? 0) : runAlongLongest(openRing(points))
    const label = thing.label ?? null
    if (thing.kind === 'path') {
      out.push({ id: thing.id, kind: 'ramp', label, low, high, rise, run, risers: null, risersStated: false, riser: null, going: null, slope: run > 0 ? (rise / run) * 100 : null })
      continue
    }
    const stated = thing.risers !== undefined
    const risers = rise > tolerance('sameFloorLevel') ? (thing.risers ?? outdoorRisers(rise, run)) : (thing.risers ?? null)
    out.push({
      id: thing.id, kind: 'steps', label, low, high, rise, run,
      risers, risersStated: stated,
      riser: risers === null || risers === 0 ? null : rise / risers,
      going: risers === null || risers < 2 ? null : run / (risers - 1),
      slope: null,
    })
  }
  return out
}

/** A retaining wall with the ground on each side. */
export interface RetainingWall {
  readonly id: string
  readonly label: string | null
  readonly left: number
  readonly right: number
  /** The height of ground it holds back: the higher side less the lower. */
  readonly held: number
  /** Which side is the higher; null when both are at one level. */
  readonly high: 'left' | 'right' | null
  /** How long it is along its line. */
  readonly length: number
}

/** The site's retaining walls that state their sides, in the plan's order. */
export function retainingWalls(site: Site | undefined): RetainingWall[] {
  return (site?.things ?? []).flatMap((thing): RetainingWall[] => {
    if (thing.kind !== 'retaining-wall' || thing.sides === undefined) return []
    const { left, right } = thing.sides
    const held = Math.abs(left - right)
    return [{ id: thing.id, label: thing.label ?? null, left, right, held, high: held <= tolerance('sameFloorLevel') ? null : left > right ? 'left' : 'right', length: distances(pointsOf(thing)).at(-1) ?? 0 }]
  })
}

/**
 * The site's pools as hollows, each shaped as a water body (VEW-91) with upright sides: its water
 * at its `level` (else at `groundAt` its middle), its bottom `depth` under it (else none, so it is
 * drawn `waterDrawnDepth` deep).
 */
export function poolHollows(site: Site | undefined, groundAt: (p: Vec2) => number): WaterBody[] {
  return (site?.things ?? []).flatMap((thing): WaterBody[] => {
    if (thing.kind !== 'pool') return []
    const ring = openRing(pointsOf(thing))
    if (ring.length < 3 || !(Math.abs(signedArea(ring)) > tolerance('noArea'))) return []
    const middle = { x: ring.reduce((s, p) => s + p.x, 0) / ring.length, y: ring.reduce((s, p) => s + p.y, 0) / ring.length }
    const level = thing.level ?? groundAt(middle)
    if (!Number.isFinite(level)) return []
    return [{ id: thing.id, points: ring.map((p): [number, number] => [p.x, p.y]), level, ...(thing.depth === undefined ? {} : { bottom: level - thing.depth }), ...(thing.label === undefined ? {} : { label: thing.label }) }]
  })
}
