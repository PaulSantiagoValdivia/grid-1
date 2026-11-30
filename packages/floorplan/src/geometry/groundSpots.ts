/**
 * VEW-86: the ground through its stated levels, and its profile along a line.
 *
 * With spot levels stated (`site.spotLevels`, C7), the ground is not one even slope: it passes
 * through every stated level. The levels are triangulated (Delaunay, Bowyer and Watson's way) and
 * the ground is read linearly inside each triangle; outside the triangles, at the nearest point of
 * their outer edges, so it runs on level from the last level stated. Levels that lie along one line
 * alone are read along that line and level across it; one level alone is the ground everywhere.
 * Two levels at one point are taken as their mean.
 *
 * LVL-30: lines of levels (a breakline's points, a pad's edge, each with its level) are edges of
 * the triangles: each piece of one the triangles miss is split at its middle, at the level read
 * along it, until it is made of their edges (a conforming triangulation; `groundSplitsMost` caps
 * the points added), so the ground runs straight along it and bends there. `facets` gives the
 * ground as planar pieces (the triangles, a strip beyond each outer edge and a wedge at each outer
 * corner, or bands across one line of levels), for a surface drawn in 3D exactly as `at` reads it.
 *
 * `along` gives the ground's profile between two points of the plan: its level at each end, where
 * the line crosses an edge of a triangle and where it passes a stated level, the straight runs
 * between them merged. Inside the triangles that is the ground exactly; outside them, close to it.
 *
 * Pure, and never throws.
 */

import { limit, tolerance } from './tolerances'
import type { Vec2 } from './vec2'

/** VEW-86: a ground profile: `[distance along, level]` points, the distance rising, read linearly between them. */
export type GroundProfile = readonly (readonly [number, number])[]

/** One level at a point of the plan. */
export interface SpotPoint {
  readonly at: Vec2
  readonly level: number
}

/** The ground through its stated levels. */
export interface SpotGround {
  /** The ground's level at a point of the plan. */
  readonly at: (p: Vec2) => number
  /** The ground's profile from `a` to `b`, the distance along measured from `a`, in metres. */
  readonly along: (a: Vec2, b: Vec2) => GroundProfile
  /** LVL-30: the ground as planar pieces that cover the plan out to `reach` metres past every point stated, each as `at` reads it. */
  readonly facets: (reach: number) => GroundFacet[]
}

type Tri = readonly [number, number, number]

const sub = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x - b.x, y: a.y - b.y })
const cross = (a: Vec2, b: Vec2): number => a.x * b.y - a.y * b.x

/** A point added to the list, or the one already within `noLength` of it, its level summed in. */
function indexer(): { points: { at: Vec2; sum: number; count: number }[]; add: (p: SpotPoint) => number | null } {
  const points: { at: Vec2; sum: number; count: number }[] = []
  const near = tolerance('noLength')
  const add = (p: SpotPoint): number | null => {
    if (!Number.isFinite(p.at.x) || !Number.isFinite(p.at.y) || !Number.isFinite(p.level)) return null
    const i = points.findIndex((q) => Math.hypot(q.at.x - p.at.x, q.at.y - p.at.y) <= near)
    if (i < 0) {
      points.push({ at: p.at, sum: p.level, count: 1 })
      return points.length - 1
    }
    points[i]!.sum += p.level
    points[i]!.count += 1
    return i
  }
  return { points, add }
}

/** Whether `p` lies inside the circle through the triangle's corners (counter-clockwise). */
function inCircle(a: Vec2, b: Vec2, c: Vec2, p: Vec2): boolean {
  const [ax, ay, bx, by, cx, cy] = [a.x - p.x, a.y - p.y, b.x - p.x, b.y - p.y, c.x - p.x, c.y - p.y]
  return (ax * ax + ay * ay) * (bx * cy - cx * by) - (bx * bx + by * by) * (ax * cy - cx * ay) + (cx * cx + cy * cy) * (ax * by - bx * ay) > 0
}

const edgeKey = (u: number, v: number): string => (u < v ? `${u},${v}` : `${v},${u}`)

/**
 * The Delaunay triangles of the points, counter-clockwise, by index; none when they lie on one
 * line. LVL-30: with `pieces` (pairs of indices, a breakline's or a pad edge's), each piece the
 * triangles miss is split at its middle, the level there read along it, and the point inserted,
 * until every part of it is an edge of a triangle or `groundSplitsMost` points are added. The
 * points added are pushed onto `points` and `levels`.
 */
function triangulate(points: Vec2[], levels: number[], pieces: readonly (readonly [number, number])[]): Tri[] {
  const n0 = points.length
  if (n0 < 3) return []
  const xs = points.map((p) => p.x)
  const ys = points.map((p) => p.y)
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const span = Math.max(x1 - x0, y1 - y0, 1)
  const mid = { x: (x0 + x1) / 2, y: (y0 + y1) / 2 }
  // A triangle round them all, far out, its corners first and taken away at the end.
  const all: Vec2[] = [{ x: mid.x - 64 * span, y: mid.y - 32 * span }, { x: mid.x + 64 * span, y: mid.y - 32 * span }, { x: mid.x, y: mid.y + 64 * span }]
  let tris: Tri[] = [[0, 1, 2]]
  const insert = (p: Vec2): void => {
    const i = all.length
    all.push(p)
    const bad = tris.filter(([a, b, c]) => inCircle(all[a]!, all[b]!, all[c]!, p))
    const edges = new Map<string, [number, number]>()
    for (const [a, b, c] of bad) {
      for (const [u, v] of [[a, b], [b, c], [c, a]] as const) {
        const key = edgeKey(u, v)
        if (edges.has(key)) edges.delete(key)
        else edges.set(key, [u, v])
      }
    }
    const gone = new Set(bad)
    tris = tris.filter((t) => !gone.has(t))
    for (const [u, v] of edges.values()) if (cross(sub(all[v]!, all[u]!), sub(p, all[u]!)) > 0) tris.push([u, v, i])
  }
  for (const p of points) insert(p)
  const real = (): Tri[] => tris.filter(([a, b, c]) => a >= 3 && b >= 3 && c >= 3).map(([a, b, c]): Tri => [a - 3, b - 3, c - 3])
  if (real().length === 0) return []
  // LVL-30: every breakline and pad edge made an edge of the triangles.
  let queue = pieces.filter(([u, v]) => u !== v)
  let added = 0
  const most = limit('groundSplitsMost')
  while (queue.length > 0) {
    const present = new Set<string>()
    for (const [a, b, c] of tris) for (const [u, v] of [[a, b], [b, c], [c, a]] as const) present.add(edgeKey(u, v))
    const next: [number, number][] = []
    let split = false
    for (const [u, v] of queue) {
      if (present.has(edgeKey(u + 3, v + 3))) continue
      if (added >= most) continue
      const [pu, pv] = [points[u]!, points[v]!]
      const m = points.length
      points.push({ x: (pu.x + pv.x) / 2, y: (pu.y + pv.y) / 2 })
      levels.push((levels[u]! + levels[v]!) / 2)
      insert(points[m]!)
      added += 1
      split = true
      next.push([u, m], [m, v])
    }
    if (!split) break
    queue = next
  }
  return real()
}

/** LVL-30: each piece of `line` (indices in order), split at every other point that lies on it. */
function linePieces(line: readonly number[], points: readonly Vec2[]): [number, number][] {
  const near = tolerance('noLength')
  const out: [number, number][] = []
  for (let k = 1; k < line.length; k++) {
    const [u, v] = [line[k - 1]!, line[k]!]
    if (u === v) continue
    const [pu, pv] = [points[u]!, points[v]!]
    const d = sub(pv, pu)
    const len2 = d.x * d.x + d.y * d.y
    const on = points
      .map((p, i) => ({ i, t: (d.x * (p.x - pu.x) + d.y * (p.y - pu.y)) / len2, off: Math.abs(cross(d, sub(p, pu))) / Math.sqrt(len2) }))
      .filter((o) => o.i !== u && o.i !== v && o.t > 0 && o.t < 1 && o.off <= near)
      .sort((a, b) => a.t - b.t)
    const chain = [u, ...on.map((o) => o.i), v]
    for (let j = 1; j < chain.length; j++) out.push([chain[j - 1]!, chain[j]!])
  }
  return out
}

/** A level plane over the plan, `level = c + gx * x + gy * y`. */
export interface GroundPlane {
  readonly c: number
  readonly gx: number
  readonly gy: number
}

/** LVL-30: a planar piece of the ground: its outline on plan, counter-clockwise, and its plane. */
export interface GroundFacet {
  readonly outline: readonly Vec2[]
  readonly plane: GroundPlane
}

/** The plane through three points with levels; null when they lie on one line. */
function planeThrough(a: Vec2, la: number, b: Vec2, lb: number, c: Vec2, lc: number): GroundPlane | null {
  const [ab, ac] = [sub(b, a), sub(c, a)]
  const det = cross(ab, ac)
  if (!(Math.abs(det) > 0)) return null
  const gx = ((lb - la) * ac.y - (lc - la) * ab.y) / det
  const gy = ((lc - la) * ab.x - (lb - la) * ac.x) / det
  return { c: la - gx * a.x - gy * a.y, gx, gy }
}

/** The plane that rises from `la` at `a` to `lb` at `b` along the line through them, and is level across it. */
function planeAlong(a: Vec2, la: number, b: Vec2, lb: number): GroundPlane {
  const d = sub(b, a)
  const len2 = d.x * d.x + d.y * d.y
  if (!(len2 > 0)) return { c: la, gx: 0, gy: 0 }
  const gx = ((lb - la) * d.x) / len2
  const gy = ((lb - la) * d.y) / len2
  return { c: la - gx * a.x - gy * a.y, gx, gy }
}

/** The ground through `points`, bending along `lines`: see the module's header. */
export function spotGround(given: readonly SpotPoint[], lines: readonly (readonly SpotPoint[])[] = []): SpotGround {
  const index = indexer()
  for (const p of given) index.add(p)
  const chains = lines.map((line) => line.map((p) => index.add(p)).filter((i): i is number => i !== null))
  if (index.points.length === 0) return { at: () => 0, along: (a, b) => [[0, 0], [Math.hypot(b.x - a.x, b.y - a.y), 0]], facets: (reach) => [{ outline: square({ x: 0, y: 0 }, reach), plane: { c: 0, gx: 0, gy: 0 } }] }
  const at0 = index.points.map((q) => q.at)
  const levels = index.points.map((q) => q.sum / q.count)
  const pieces = chains.flatMap((chain) => linePieces(chain, at0))
  const tris = triangulate(at0, levels, pieces)
  const points: SpotPoint[] = at0.map((at, i) => ({ at, level: levels[i]! }))
  // The outer edges: each edge of one triangle only; for points on one line, the line between them in order.
  let outer: [number, number][]
  if (tris.length > 0) {
    const count = new Map<string, [number, number, number]>()
    for (const [a, b, c] of tris) {
      for (const [u, v] of [[a, b], [b, c], [c, a]] as const) {
        const key = edgeKey(u, v)
        const seen = count.get(key)
        count.set(key, seen === undefined ? [u, v, 1] : [seen[0], seen[1], seen[2] + 1])
      }
    }
    outer = [...count.values()].filter((e) => e[2] === 1).map((e) => [e[0], e[1]])
  } else {
    const first = at0[0]!
    const far = at0.reduce((best, p) => (Math.hypot(p.x - first.x, p.y - first.y) > Math.hypot(best.x - first.x, best.y - first.y) ? p : best), first)
    const d = sub(far, first)
    const order = at0.map((p, i) => ({ i, t: d.x * (p.x - first.x) + d.y * (p.y - first.y) })).sort((a, b) => a.t - b.t)
    outer = order.slice(1).map((o, k) => [order[k]!.i, o.i])
  }
  const edges = (() => {
    const keys = new Set<string>()
    const out: [number, number][] = [...outer]
    for (const [u, v] of outer) keys.add(edgeKey(u, v))
    for (const [a, b, c] of tris) {
      for (const [u, v] of [[a, b], [b, c], [c, a]] as const) {
        const key = edgeKey(u, v)
        if (!keys.has(key)) {
          keys.add(key)
          out.push([u, v])
        }
      }
    }
    return out
  })()
  const near = tolerance('noLength')

  const at = (p: Vec2): number => {
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) return points[0]!.level
    for (const [a, b, c] of tris) {
      const [pa, pb, pc] = [at0[a]!, at0[b]!, at0[c]!]
      const area = cross(sub(pb, pa), sub(pc, pa))
      if (!(area > 0)) continue
      const wa = cross(sub(pb, p), sub(pc, p)) / area
      const wb = cross(sub(pc, p), sub(pa, p)) / area
      const wc = 1 - wa - wb
      const slack = near / Math.sqrt(area)
      if (wa >= -slack && wb >= -slack && wc >= -slack) return wa * points[a]!.level + wb * points[b]!.level + wc * points[c]!.level
    }
    if (outer.length === 0) return points[0]!.level
    let best = Infinity
    let level = points[0]!.level
    for (const [u, v] of outer) {
      const [pu, pv] = [at0[u]!, at0[v]!]
      const d = sub(pv, pu)
      const len2 = d.x * d.x + d.y * d.y
      const t = len2 > 0 ? Math.max(0, Math.min(1, (d.x * (p.x - pu.x) + d.y * (p.y - pu.y)) / len2)) : 0
      const dist = Math.hypot(pu.x + d.x * t - p.x, pu.y + d.y * t - p.y)
      if (dist < best) {
        best = dist
        level = points[u]!.level + (points[v]!.level - points[u]!.level) * t
      }
    }
    return level
  }

  const along = (a: Vec2, b: Vec2): GroundProfile => {
    const d = sub(b, a)
    const length = Math.hypot(d.x, d.y)
    if (!(length > near)) return [[0, at(a)], [length, at(b)]]
    const ts = new Set<number>([0, 1])
    for (const [u, v] of edges) {
      const [pu, pv] = [at0[u]!, at0[v]!]
      const e = sub(pv, pu)
      const denom = cross(d, e)
      if (Math.abs(denom) <= near * near) continue
      const w = sub(pu, a)
      const t = cross(w, e) / denom
      const s = cross(w, d) / denom
      if (t > 0 && t < 1 && s >= 0 && s <= 1) ts.add(t)
    }
    for (const p of at0) {
      const t = (d.x * (p.x - a.x) + d.y * (p.y - a.y)) / (length * length)
      if (t > 0 && t < 1) ts.add(t)
    }
    const raw = [...ts].sort((x, y) => x - y).map((t): [number, number] => [t * length, at({ x: a.x + d.x * t, y: a.y + d.y * t })])
    // The straight runs merged: a point on the line between its neighbours adds nothing.
    const out: [number, number][] = [raw[0]!]
    for (let i = 1; i < raw.length; i++) {
      const p = raw[i]!
      const last = out[out.length - 1]!
      if (!(p[0] - last[0] > near)) continue
      const next = raw[i + 1]
      if (next !== undefined && out.length >= 1) {
        const k = (p[0] - last[0]) / (next[0] - last[0])
        if (Math.abs(last[1] + (next[1] - last[1]) * k - p[1]) <= near) continue
      }
      out.push(p)
    }
    return out
  }

  // LVL-30: the ground as planar pieces out to `reach` from every point stated.
  const facets = (reach: number): GroundFacet[] => {
    const r = Number.isFinite(reach) && reach > 0 ? reach : 1
    const out: GroundFacet[] = []
    const shift = (p: Vec2, d: Vec2, k: number): Vec2 => ({ x: p.x + d.x * k, y: p.y + d.y * k })
    if (tris.length > 0) {
      for (const [a, b, c] of tris) {
        const plane = planeThrough(at0[a]!, points[a]!.level, at0[b]!, points[b]!.level, at0[c]!, points[c]!.level)
        if (plane !== null) out.push({ outline: [at0[a]!, at0[b]!, at0[c]!], plane })
      }
      // Each outer edge runs counter-clockwise round the triangles, so the outside lies to its right.
      const normal = new Map<number, { into: Vec2 | null; from: Vec2 | null }>()
      for (const [u, v] of outer) {
        const [pu, pv] = [at0[u]!, at0[v]!]
        const d = sub(pv, pu)
        const len = Math.hypot(d.x, d.y)
        if (!(len > near)) continue
        const n = { x: d.y / len, y: -d.x / len }
        out.push({ outline: [pu, shift(pu, n, r), shift(pv, n, r), pv], plane: planeAlong(pu, points[u]!.level, pv, points[v]!.level) })
        normal.set(v, { into: n, from: normal.get(v)?.from ?? null })
        normal.set(u, { into: normal.get(u)?.into ?? null, from: n })
      }
      // At each outer corner, the wedge between its two edges' strips, level at the corner's level.
      for (const [i, { into, from }] of normal) {
        if (into === null || from === null) continue
        const start = Math.atan2(into.y, into.x)
        let turn = Math.atan2(from.y, from.x) - start
        while (turn < 0) turn += 2 * Math.PI
        while (turn >= 2 * Math.PI) turn -= 2 * Math.PI
        if (!(turn > near)) continue
        const steps = Math.max(1, Math.ceil(turn / (Math.PI / 8)))
        const out2 = r / Math.cos(turn / steps / 2)
        const p = at0[i]!
        const fan = Array.from({ length: steps + 1 }, (_, k) => shift(p, { x: Math.cos(start + (turn * k) / steps), y: Math.sin(start + (turn * k) / steps) }, out2))
        out.push({ outline: [p, ...fan], plane: { c: points[i]!.level, gx: 0, gy: 0 } })
      }
      return out
    }
    if (outer.length === 0) return [{ outline: square(at0[0]!, r), plane: { c: points[0]!.level, gx: 0, gy: 0 } }]
    // Points on one line: a band across the line between each two, and level past its ends.
    const [f, l] = [outer[0]![0], outer[outer.length - 1]![1]]
    const line = sub(at0[l]!, at0[f]!)
    const len = Math.hypot(line.x, line.y)
    const d = len > 0 ? { x: line.x / len, y: line.y / len } : { x: 1, y: 0 }
    const across = { x: -d.y, y: d.x }
    const band = (p: Vec2, q: Vec2): Vec2[] => [shift(p, across, -r), shift(q, across, -r), shift(q, across, r), shift(p, across, r)]
    for (const [u, v] of outer) out.push({ outline: band(at0[u]!, at0[v]!), plane: planeAlong(at0[u]!, points[u]!.level, at0[v]!, points[v]!.level) })
    out.push({ outline: band(shift(at0[f]!, d, -r), at0[f]!), plane: { c: points[f]!.level, gx: 0, gy: 0 } })
    out.push({ outline: band(at0[l]!, shift(at0[l]!, d, r)), plane: { c: points[l]!.level, gx: 0, gy: 0 } })
    return out
  }

  return { at, along, facets }
}

/** A square `r` round a point, counter-clockwise. */
function square(p: Vec2, r: number): Vec2[] {
  return [{ x: p.x - r, y: p.y - r }, { x: p.x + r, y: p.y - r }, { x: p.x + r, y: p.y + r }, { x: p.x - r, y: p.y + r }]
}

/** VEW-86: a profile's level at `x`: read linearly between its points, level beyond its ends. */
export function profileAt(profile: GroundProfile, x: number): number {
  const first = profile[0]
  if (first === undefined) return 0
  if (x <= first[0]) return first[1]
  for (let i = 1; i < profile.length; i++) {
    const [x1, z1] = profile[i]!
    if (x <= x1) {
      const [x0, z0] = profile[i - 1]!
      return x1 - x0 > 0 ? z0 + ((z1 - z0) * (x - x0)) / (x1 - x0) : z1
    }
  }
  return profile[profile.length - 1]![1]
}

/** VEW-86: a profile's points strictly between `x0` and `x1`, in order, with its level at each end: the ground line from one to the other. */
export function profileBetween(profile: GroundProfile, x0: number, x1: number): [number, number][] {
  return [[x0, profileAt(profile, x0)], ...profile.filter(([x]) => x > x0 && x < x1).map(([x, z]): [number, number] => [x, z]), [x1, profileAt(profile, x1)]]
}

/** VEW-86: the highest and the lowest ground of a profile from `x0` to `x1`. */
export function profileRange(profile: GroundProfile, x0: number, x1: number): { readonly low: number; readonly high: number } {
  const zs = profileBetween(profile, x0, x1).map(([, z]) => z)
  return { low: Math.min(...zs), high: Math.max(...zs) }
}
