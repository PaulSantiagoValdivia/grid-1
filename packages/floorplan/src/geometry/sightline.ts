/**
 * ARE-106: the sightline through an opening, the line itself.
 *
 * The hole's two ends on its wall's axis give the line's cross axis (`across`) and the band's
 * width; the middle line runs square to it from the middle of the hole, to both sides. Every wall
 * on the opening's floor (a curved one by its chords) is read in the line's own coordinates,
 * across and along, cut to the band, and split into its solid stretches and its openings' holes.
 * The band is cut across at every end of those pieces; in each strip the pieces are taken nearest
 * first, and the first solid one hides the rest. So each hole is reached by the strips it is the
 * nearest to, and the band ends where every strip has met something solid.
 *
 * Measured in plan on the walls' centre lines, every door, window and opening taken as open and
 * seen through at any height; a dividing line (a virtual wall) stops nothing. Nothing here says
 * whether a line is wanted: it is a measure.
 */
import type { FloorPlan, Opening, Wall } from './plan'
import { floorOf } from './floors'
import { tolerance } from './tolerances'
import { add, dot, length, normalize, perp, scale, sub, type Vec2 } from './vec2'
import { wallPointAt, wallSegments } from './wall'

/** A wall the middle line crosses, in order along it. */
export interface SightCrossing {
  readonly wall: string
  /** Metres along the line from the middle of the hole. */
  readonly along: number
  /** The opening it passes through there; null for a dividing line. */
  readonly opening: string | null
  readonly virtual: boolean
}

/** A door, window or opening the band reaches. */
export interface SightReach {
  readonly opening: string
  readonly wall: string
  /** Metres along the line to its hole, at the middle of the part seen. */
  readonly along: number
  /** How far its hole's middle is off the middle line, across it, metres. */
  readonly offset: number
  /** How much of its hole's width lies within the band, seen square to the line, metres. */
  readonly overlap: number
  /** How much of that is seen straight through from the first opening, clear of the walls between. */
  readonly seen: number
  /** Whether the middle line passes through it. */
  readonly onLine: boolean
}

/** A wall the band ends on, and how much of the band's width it stops. */
export interface SightStop {
  readonly wall: string
  readonly along: number
  readonly width: number
}

/** One side of the opening: the line running out from it that way. */
export interface SightSide {
  /** The way the line runs, a unit vector on the drawing. */
  readonly direction: Vec2
  /** The walls the middle line passes, in order, up to the one it ends on. */
  readonly crossings: readonly SightCrossing[]
  /** Where the middle line ends: on a solid wall, or null when it leaves past every wall. */
  readonly end: { readonly wall: string; readonly along: number; readonly at: Vec2 } | null
  /** The openings the band reaches, nearest first. */
  readonly reaches: readonly SightReach[]
  /** The walls the band ends on, nearest first. */
  readonly stops: readonly SightStop[]
  /** How much of the band's width leaves past every wall on the floor. */
  readonly leaves: number
}

export interface Sightline {
  readonly opening: string
  readonly wall: string
  readonly floor: string
  /** The middle of the hole, on its wall's axis. */
  readonly at: Vec2
  /** The unit vector across the line, along the hole from its near edge. */
  readonly across: Vec2
  /** The hole's width across the line, the band's width. */
  readonly width: number
  /** The side the wall's left face looks to (its normal), then the other. */
  readonly sides: readonly [SightSide, SightSide]
}

/** Where another opening stands against a sightline. */
export interface SightTo {
  readonly opening: string
  readonly sameFloor: boolean
  /** 0 or 1, the side of the line it is on; null when it is in line with the first's wall, or on another floor. */
  readonly side: 0 | 1 | null
  readonly along: number
  readonly offset: number
  readonly overlap: number
  readonly seen: number
  readonly onLine: boolean
}

type Interval = readonly [number, number]

/** A piece of a wall in the band: solid, a hole, or a dividing line, between two places across. */
interface Piece {
  readonly wall: string
  readonly kind: 'solid' | 'hole' | 'open'
  readonly opening: string | null
  readonly s0: number
  readonly t0: number
  readonly s1: number
  readonly t1: number
}

const tAt = (p: Piece, s: number): number => (p.s1 === p.s0 ? Math.min(p.t0, p.t1) : p.t0 + ((s - p.s0) * (p.t1 - p.t0)) / (p.s1 - p.s0))
const spanOf = (p: Piece): Interval => [Math.min(p.s0, p.s1), Math.max(p.s0, p.s1)]

/**
 * The part of a segment from `a` to `b` (in across, along) inside the band `|s| <= half` and in
 * front of the wall, `t >= near`, as its two fractions, or null.
 */
function clip(a: Vec2, b: Vec2, half: number, near: number): Interval | null {
  let lo = 0
  let hi = 1
  const d = sub(b, a)
  // Each bound as p * u <= q.
  for (const [p, q] of [[-d.x, a.x + half], [d.x, half - a.x], [-d.y, a.y - near]] as const) {
    if (Math.abs(p) < tolerance('noLength')) {
      if (q < 0) return null
      continue
    }
    const r = q / p
    if (p < 0) lo = Math.max(lo, r)
    else hi = Math.min(hi, r)
  }
  return hi - lo > tolerance('noLength') ? [lo, hi] : null
}

/** The pieces of one wall in front of the hole, on one side. */
function piecesOf(wall: Wall, openings: readonly Opening[], own: Opening, toLine: (p: Vec2) => Vec2, half: number): Piece[] {
  let segments: ReturnType<typeof wallSegments>
  try {
    segments = wallSegments(wall)
  } catch {
    return []
  }
  const holes = openings.filter((o) => o.wall === wall.id).map((o) => ({ id: o.id, from: o.offset, to: o.offset + o.width }))
  const out: Piece[] = []
  for (const seg of segments) {
    // The opening's own wall is passed where the hole is.
    if (wall.id === own.wall && seg.to > own.offset && seg.from < own.offset + own.width) continue
    const a = toLine(seg.start)
    const b = toLine(seg.end)
    const kept = clip(a, b, half, tolerance('joint'))
    if (kept === null) continue
    const along = (f: number): number => seg.from + f * (seg.to - seg.from)
    const at = (s: number): Vec2 => {
      const f = seg.to === seg.from ? 0 : (s - seg.from) / (seg.to - seg.from)
      return add(a, scale(sub(b, a), f))
    }
    const from = along(kept[0])
    const to = along(kept[1])
    // The stretch cut at every hole's ends.
    const cuts = [from, to, ...holes.flatMap((h) => [h.from, h.to]).filter((x) => x > from && x < to)].sort((x, y) => x - y)
    for (let i = 0; i + 1 < cuts.length; i += 1) {
      const lo = cuts[i]!
      const hi = cuts[i + 1]!
      if (hi - lo < tolerance('noLength')) continue
      const mid = (lo + hi) / 2
      const hole = holes.find((h) => h.from <= mid && mid <= h.to)
      const p = at(lo)
      const q = at(hi)
      out.push({ wall: wall.id, kind: wall.virtual === true ? 'open' : hole === undefined ? 'solid' : 'hole', opening: hole?.id ?? null, s0: p.x, t0: p.y, s1: q.x, t1: q.y })
    }
  }
  return out
}

function sideOf(plan: FloorPlan, opening: Opening, at: Vec2, across: Vec2, direction: Vec2, half: number): SightSide {
  const floor = floorOf(plan.walls.find((w) => w.id === opening.wall)!)
  const toLine = (p: Vec2): Vec2 => ({ x: dot(sub(p, at), across), y: dot(sub(p, at), direction) })
  const pieces = plan.walls.filter((w) => floorOf(w) === floor).flatMap((w) => piecesOf(w, plan.openings, opening, toLine, half))
  const none = tolerance('noLength')
  const covers = (p: Piece, s: number): boolean => {
    const [lo, hi] = spanOf(p)
    return hi - lo > none && lo - none <= s && s <= hi + none
  }

  // The middle line: the pieces across s = 0, nearest first, to the first solid one.
  const crossings: SightCrossing[] = []
  let end: SightSide['end'] = null
  for (const p of pieces.filter((x) => covers(x, 0)).sort((x, y) => tAt(x, 0) - tAt(y, 0))) {
    const along = tAt(p, 0)
    if (p.kind === 'solid') {
      end = { wall: p.wall, along, at: add(at, scale(direction, along)) }
      break
    }
    if (crossings.some((c) => c.wall === p.wall && Math.abs(c.along - along) < tolerance('joint'))) continue
    crossings.push({ wall: p.wall, along, opening: p.opening, virtual: p.kind === 'open' })
  }
  if (end !== null) crossings.push({ wall: end.wall, along: end.along, opening: null, virtual: false })

  // The band, strip by strip between every end of a piece.
  const cuts = [...new Set([-half, half, ...pieces.flatMap((p) => spanOf(p)).filter((s) => s > -half && s < half)])].sort((a, b) => a - b)
  const seen = new Map<string, { width: number; along: number; wall: string }>()
  const stops = new Map<string, { width: number; along: number }>()
  let leaves = 0
  for (let i = 0; i + 1 < cuts.length; i += 1) {
    const width = cuts[i + 1]! - cuts[i]!
    if (width < none) continue
    const s = (cuts[i]! + cuts[i + 1]!) / 2
    let stopped = false
    for (const p of pieces.filter((x) => covers(x, s)).sort((x, y) => tAt(x, s) - tAt(y, s))) {
      if (p.kind === 'solid') {
        const stop = stops.get(p.wall)
        stops.set(p.wall, { width: (stop?.width ?? 0) + width, along: Math.min(stop?.along ?? Infinity, tAt(p, s)) })
        stopped = true
        break
      }
      if (p.kind === 'hole' && p.opening !== null) {
        const was = seen.get(p.opening)
        seen.set(p.opening, { width: (was?.width ?? 0) + width, along: Math.min(was?.along ?? Infinity, tAt(p, s)), wall: p.wall })
      }
    }
    if (!stopped) leaves += width
  }

  const reaches: SightReach[] = []
  const least = tolerance('sightlineOverlap')
  for (const [id, found] of seen) {
    if (found.width < least) continue
    const other = plan.openings.find((o) => o.id === id)!
    const placed = holeAcross(plan, other, toLine, half)
    if (placed === null) continue
    reaches.push({ opening: id, wall: found.wall, along: found.along, offset: placed.offset, overlap: placed.overlap, seen: Math.min(found.width, placed.overlap), onLine: crossings.some((c) => c.opening === id) })
  }
  reaches.sort((a, b) => a.along - b.along)
  return {
    direction,
    crossings,
    end,
    reaches,
    stops: [...stops].filter(([, s]) => s.width >= least || stops.size === 1).map(([wall, s]) => ({ wall, along: s.along, width: s.width })).sort((a, b) => a.along - b.along),
    leaves: leaves < least ? 0 : leaves,
  }
}

/** Another opening's hole in the line's coordinates: its middle's offset across, its overlap with the band, and its distance along. */
function holeAcross(plan: FloorPlan, other: Opening, toLine: (p: Vec2) => Vec2, half: number): { offset: number; overlap: number; along: number } | null {
  const wall = plan.walls.find((w) => w.id === other.wall)
  if (wall === undefined) return null
  let ends: [Vec2, Vec2, Vec2]
  try {
    ends = [wallPointAt(wall, other.offset), wallPointAt(wall, other.offset + other.width), wallPointAt(wall, other.offset + other.width / 2)]
  } catch {
    return null
  }
  const [a, b, mid] = ends.map(toLine) as [Vec2, Vec2, Vec2]
  const lo = Math.max(-half, Math.min(a.x, b.x))
  const hi = Math.min(half, Math.max(a.x, b.x))
  return { offset: mid.x, overlap: Math.max(0, hi - lo), along: mid.y }
}

/** The opening's hole: its middle, the unit vector across it and its width. Null when it has none to measure. */
function holeOf(plan: FloorPlan, opening: Opening): { at: Vec2; across: Vec2; width: number } | null {
  const wall = plan.walls.find((w) => w.id === opening.wall)
  if (wall === undefined) return null
  try {
    const a = wallPointAt(wall, opening.offset)
    const b = wallPointAt(wall, opening.offset + opening.width)
    const width = length(sub(b, a))
    if (width < tolerance('sightlineOverlap')) return null
    return { at: wallPointAt(wall, opening.offset + opening.width / 2), across: normalize(sub(b, a)), width }
  } catch {
    return null
  }
}

/**
 * The sightline through an opening: the middle line and the band as wide as its hole, to both
 * sides. Null when the opening, or its wall, is not in the plan or has no width to measure.
 */
export function planSightline(plan: FloorPlan, openingId: string): Sightline | null {
  const opening = plan.openings.find((o) => o.id === openingId)
  if (opening === undefined) return null
  const hole = holeOf(plan, opening)
  if (hole === null) return null
  const wall = plan.walls.find((w) => w.id === opening.wall)!
  const half = hole.width / 2
  const normal = perp(hole.across)
  const sides = [normal, scale(normal, -1)].map((direction) => sideOf(plan, opening, hole.at, hole.across, direction, half)) as [SightSide, SightSide]
  return { opening: opening.id, wall: wall.id, floor: floorOf(wall), at: hole.at, across: hole.across, width: hole.width, sides }
}

/** Where another opening stands against the sightline: its side, distance, offset, overlap and the width seen straight through. */
export function sightlineTo(plan: FloorPlan, line: Sightline, otherId: string): SightTo | null {
  const other = plan.openings.find((o) => o.id === otherId)
  const wall = other === undefined ? undefined : plan.walls.find((w) => w.id === other.wall)
  if (other === undefined || wall === undefined) return null
  const empty = { opening: other.id, side: null, along: 0, offset: 0, overlap: 0, seen: 0, onLine: false }
  if (floorOf(wall) !== line.floor) return { ...empty, sameFloor: false }
  const toLine = (p: Vec2): Vec2 => ({ x: dot(sub(p, line.at), line.across), y: dot(sub(p, line.at), perp(line.across)) })
  const placed = holeAcross(plan, other, toLine, line.width / 2)
  if (placed === null) return { ...empty, sameFloor: true }
  const side: 0 | 1 | null = Math.abs(placed.along) < tolerance('joint') ? null : placed.along > 0 ? 0 : 1
  const reach = side === null ? undefined : line.sides[side].reaches.find((r) => r.opening === other.id)
  const overlap = placed.overlap < tolerance('sightlineOverlap') ? 0 : placed.overlap
  return { opening: other.id, sameFloor: true, side, along: Math.abs(placed.along), offset: placed.offset, overlap, seen: reach?.seen ?? 0, onLine: reach?.onLine ?? false }
}
