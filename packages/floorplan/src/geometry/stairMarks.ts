/**
 * A stair's written marks on the plan (VEW-98): UP and its riser count on the floor it rises
 * from, DN and the same count on the floor it arrives on, and on that upper floor the edge of the
 * opening the stair leaves in the slab and the guard along it.
 *
 * The opening is the stair's flights and landings joined, as the slab is opened over a stated
 * stair (`envelope.ts`). The guard is every edge of it but the one along the arrival riser, where
 * people step off the stair onto the floor.
 *
 * Only shapes and a word in plan metres come out; the pen and the text are the look's. Kept apart
 * from `stairSymbol.ts` so a stair of another shape needs only to say its flights and landings.
 *
 * Pure, and never throws.
 */

import type { MultiPolygon } from 'polygon-clipping'
import type { StairLayout } from './stairs'
import type { Vec2 } from './vec2'
import { add, distance, normalize, scale, sub } from './vec2'
import { cutOutline, ringOf } from './polygons'

/** How far beyond its end the word stands off the stair, as a share of the stair's width. */
const WORD_OFFSET = 1 / 2

export interface StairMarks {
  /** `up` on the floor the stair rises from, `down` on the floor it arrives on. */
  readonly word: 'up' | 'down'
  /** The stair's risers, as stated or worked out. */
  readonly risers: number
  /** Where the word is written, on the walking line's axis just outside the end it marks. */
  readonly at: Vec2
  /** The opening in the slab, upper floor only: each ring of it, as points. */
  readonly opening: readonly (readonly Vec2[])[]
  /** The guard along it, upper floor only: runs of points, the arrival edge left out. */
  readonly guard: readonly (readonly Vec2[])[]
}

const pointOf = (p: readonly [number, number]): Vec2 => ({ x: p[0], y: p[1] })

/** The opening's rings (outer rings and holes alike) from the flights and landings joined. */
function openingRings(stair: StairLayout): Vec2[][] {
  const parts = [...stair.flights.map((f) => f.outline), ...stair.landings.map((l) => l.outline)].map((ring): MultiPolygon => [[ringOf(ring)]])
  const joined = cutOutline('union', parts[0] ?? [], parts.slice(1))
  return (joined ?? []).flatMap((polygon) => polygon.map((ring) => ring.slice(0, -1).map(pointOf)))
}

/** The distance from `p` to the segment `a`-`b`. */
function toSegment(p: Vec2, a: Vec2, b: Vec2): number {
  const ab = sub(b, a)
  const len2 = ab.x * ab.x + ab.y * ab.y
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * ab.x + (p.y - a.y) * ab.y) / len2))
  return distance(p, add(a, scale(ab, t)))
}

/** The marks of a laid-out stair as the floor at its `end` draws them. */
export function stairMarks(stair: StairLayout, end: 'lower' | 'upper'): StairMarks {
  const line = stair.line
  const upper = end === 'upper'
  const tip = line[upper ? line.length - 1 : 0]
  const next = line[upper ? line.length - 2 : 1]
  const away = tip !== undefined && next !== undefined && distance(tip, next) > 0 ? normalize(sub(tip, next)) : { x: 0, y: 0 }
  const at = tip === undefined ? { x: 0, y: 0 } : add(tip, scale(away, stair.width * WORD_OFFSET))
  if (!upper) return { word: 'up', risers: stair.risers, at, opening: [], guard: [] }

  const opening = openingRings(stair)
  // The arrival edge: the last riser's line, across the last flight at its top.
  const last = stair.flights[stair.flights.length - 1]?.riserLines.at(-1)
  const open = (a: Vec2, b: Vec2): boolean => last !== undefined && toSegment(a, last[0], last[1]) < stair.going / 2 && toSegment(b, last[0], last[1]) < stair.going / 2
  const guard: Vec2[][] = []
  for (const ring of opening) {
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length]!
      if (!open(a, b)) guard.push([a, b])
    })
  }
  return { word: 'down', risers: stair.risers, at, opening, guard }
}
