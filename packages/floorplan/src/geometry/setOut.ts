/**
 * CNT-67: where each fixture is set out from: the wall faces a person on site measures it from.
 *
 * A fixture is set out along its own axes. Its centre line, the line from its back to its front
 * through its middle, is measured from the nearer wall face to its left or its right; its front
 * from the wall face behind it. Each face is the first a line from the fixture's middle meets,
 * along its axis, on its floor: a wall's whole body, so a door in it does not end the face. A
 * virtual wall and a wall to be demolished are no face. When the face behind is within
 * `setOutBacksOnto` of its back, it backs onto that wall.
 *
 * Its outlet is given when Grid knows one. The plan holds no outlet, so it is the waste Grid's
 * own symbol draws, for the kinds whose symbol draws one (a shower's in its middle, a bath's at
 * its left end): a point of the drawing, to be checked against the maker's sheet.
 *
 * Distances are along the fixture's axes, so for a fixture square to its walls they are the
 * square distances to the faces. Pure: a plan in, figures out.
 */

import type { Item } from '../types/floorplan'
import type { FloorPlan, Wall } from './plan'
import { floorOf } from './floors'
import { itemKindDefinition, type ItemGroup } from './itemKinds'
import { tolerance } from './tolerances'
import type { Vec2 } from './vec2'
import { add, cross, dot, scale, sub } from './vec2'
import { wallLength, wallSlicePolygon } from './wall'

/** A wall face a fixture is set out from: the wall, how far its face is from the fixture's middle along the axis, and where the axis meets it. */
export interface SetOutFace {
  readonly wall: string
  readonly reach: number
  readonly at: Vec2
}

/** The face to the fixture's left or right its centre line is set out from: `centre` is the centre line's distance from it. */
export interface SetOutSide extends SetOutFace {
  /** Left or right of the fixture, seen from its front. */
  readonly toward: 'left' | 'right'
  readonly centre: number
}

/** The face behind the fixture: `front` is its front's distance from it, `gap` its back's. */
export interface SetOutBack extends SetOutFace {
  readonly front: number
  readonly gap: number
  /** Where the fixture's front meets its centre line. */
  readonly frontAt: Vec2
}

/** The waste Grid's symbol draws, its point and its distances from the two faces (null with no face). */
export interface SetOutOutlet {
  readonly at: Vec2
  readonly fromSide: number | null
  readonly fromBack: number | null
}

export interface ItemSetOut {
  readonly id: string
  readonly kind: string
  readonly group: ItemGroup
  readonly floor: string
  /** The middle of its footprint, as the plan states it. */
  readonly at: Vec2
  /** Degrees, counter-clockwise, as the plan states it (0 when it states none). */
  readonly turn: number
  /** Its own axes: `across` from its left to its right seen from its front, `front` from its back to its front. */
  readonly across: Vec2
  readonly front: Vec2
  readonly width: number
  readonly depth: number
  /** The nearer face to its left or right; null when no wall lies either way. */
  readonly side: SetOutSide | null
  /** The face behind it; null when no wall lies behind it. */
  readonly back: SetOutBack | null
  /** The wall it backs onto, the face behind it within `setOutBacksOnto` of its back; null when it stands free. */
  readonly backsOnto: string | null
  /** Its outlet, when Grid's symbol for its kind draws one; else null. */
  readonly outlet: SetOutOutlet | null
}

/** A wall's whole body on the plan, as a face to measure to. */
interface Body {
  readonly wall: string
  readonly outline: readonly Vec2[]
}

/** The walls that are faces to set out from, by floor. */
function bodiesByFloor(plan: FloorPlan): Map<string, Body[]> {
  const out = new Map<string, Body[]>()
  for (const wall of plan.walls as readonly Wall[]) {
    if (wall.virtual === true || wall.phase === 'demolished') continue
    let outline: Vec2[]
    try {
      outline = wallSlicePolygon(wall, 0, wallLength(wall))
    } catch {
      // A wall that cannot be built is reported by its own checks.
      continue
    }
    if (outline.length < 3) continue
    const list = out.get(floorOf(wall)) ?? []
    list.push({ wall: wall.id, outline })
    out.set(floorOf(wall), list)
  }
  return out
}

/** The first face a line from `from` along `dir` meets, or null when it meets none. */
function firstFace(from: Vec2, dir: Vec2, bodies: readonly Body[]): SetOutFace | null {
  let best: SetOutFace | null = null
  for (const body of bodies) {
    const ring = body.outline
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i]!
      const edge = sub(ring[(i + 1) % ring.length]!, a)
      const denominator = cross(dir, edge)
      if (Math.abs(denominator) <= tolerance('parallel') * Math.hypot(edge.x, edge.y)) continue
      const toA = sub(a, from)
      const reach = cross(toA, edge) / denominator
      const along = cross(toA, dir) / denominator
      if (reach <= tolerance('noLength') || along < 0 || along > 1) continue
      if (best === null || reach < best.reach) best = { wall: body.wall, reach, at: add(from, scale(dir, reach)) }
    }
  }
  return best
}

/**
 * Where Grid's symbol draws a kind's waste, in shares of its footprint (`u` from its left, `v`
 * from its back, each -0.5 to 0.5), or null for a kind whose symbol draws none. The same shares
 * as the symbols in `itemKinds.ts`: a shower falls to its middle; a bath's waste is drawn a
 * quarter of its shorter side in from its left end.
 */
function drawnWaste(item: Item): readonly [number, number] | null {
  if (item.kind === 'shower') return [0, 0]
  if (item.kind === 'bath') return [-0.5 + (0.25 * Math.min(item.size[0], item.size[1])) / item.size[0], 0]
  return null
}

const finite = (item: Item): boolean => [item.at[0], item.at[1], item.size[0], item.size[1], item.turn ?? 0].every(Number.isFinite) && item.size[0] > 0 && item.size[1] > 0

/**
 * The set-out of the plan's fixtures and furniture, in plan order; a point, a kind Grid does not
 * hold and an item with figures that cannot be drawn are left out. `floor` keeps one floor's.
 */
export function itemSetOut(plan: FloorPlan, options: { readonly floor?: string; readonly groups?: readonly ItemGroup[] } = {}): ItemSetOut[] {
  const groups = options.groups ?? ['fixture', 'furniture']
  const items = (plan.items ?? []).filter((item) => (options.floor === undefined || floorOf(item) === options.floor) && finite(item))
  if (items.length === 0) return []
  const bodies = bodiesByFloor(plan)
  const out: ItemSetOut[] = []
  for (const item of items) {
    const group = itemKindDefinition(item.kind)?.group
    if (group === undefined || !groups.includes(group)) continue
    const turn = item.turn ?? 0
    const radians = (turn * Math.PI) / 180
    const across: Vec2 = { x: Math.cos(radians), y: Math.sin(radians) }
    const front: Vec2 = { x: -Math.sin(radians), y: Math.cos(radians) }
    const at: Vec2 = { x: item.at[0], y: item.at[1] }
    const [width, depth] = item.size
    const faces = bodies.get(floorOf(item)) ?? []

    const left = firstFace(at, scale(across, -1), faces)
    const right = firstFace(at, across, faces)
    const nearer = left !== null && (right === null || left.reach <= right.reach) ? { face: left, toward: 'left' as const } : right === null ? null : { face: right, toward: 'right' as const }
    const side: SetOutSide | null = nearer === null ? null : { ...nearer.face, toward: nearer.toward, centre: nearer.face.reach }

    const behind = firstFace(at, scale(front, -1), faces)
    const back: SetOutBack | null = behind === null ? null : { ...behind, front: behind.reach + depth / 2, gap: behind.reach - depth / 2, frontAt: add(at, scale(front, depth / 2)) }
    const backsOnto = back !== null && back.gap <= tolerance('setOutBacksOnto') ? back.wall : null

    const waste = drawnWaste(item)
    let outlet: SetOutOutlet | null = null
    if (waste !== null) {
      const point = add(at, add(scale(across, waste[0] * width), scale(front, waste[1] * depth)))
      const offset = sub(point, at)
      const fromSide = side === null ? null : side.reach + (side.toward === 'left' ? 1 : -1) * dot(offset, across)
      const fromBack = back === null ? null : back.reach + dot(offset, front)
      outlet = { at: point, fromSide, fromBack }
    }

    out.push({ id: item.id, kind: item.kind, group, floor: floorOf(item), at, turn, across, front, width, depth, side, back, backsOnto, outlet })
  }
  return out
}
