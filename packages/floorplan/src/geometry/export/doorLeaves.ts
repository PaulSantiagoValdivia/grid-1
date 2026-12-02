/**
 * VEW-106: a door's leaves in a building's GLB, each a node of its own on the point it moves about,
 * with what an engine needs to move it in its `extras`, so nothing is worked out from a mesh's
 * bounds.
 *
 * - A swinging leaf (a single door, each leaf of a pair) stands on its hinge (`leafHinge`, VEW-82)
 *   and says where that is on the plan, the axis it turns about in its own frame, the rooms on the
 *   side it opens toward (when the plan states its swing), the angle it stands open in this file
 *   and the angle Grid opens it to.
 * - A sliding leaf (each of a sliding pair, a pocket door's leaf) stands at its foot, the middle of
 *   its footprint at its bottom, and says the way it slides open in its own frame, how far, and how
 *   far it is slid in this file. A leaf of a pair slides toward the other, by the distance between
 *   their middles, so it ends lying over it; a pocket door's slides into its wall toward the end
 *   the door opens toward (`hinge`, C20; the start when unstated), by its own length. With doors
 *   open, the pair's leaf away from that end is slid, and the pocket door's leaf.
 * - A folding or rolling door is none of these: `doorLeaves` gives null and its leaves stay one mesh.
 *
 * Points are in the model's frame (Z up, C4); an axis is written in glTF's (Y up), as the node is.
 * Pure: each answer is a function of what it is given.
 */

import type { SceneOpening, SceneOpeningPart, Vec3 } from '../scene3d'
import type { Vec2 } from '../vec2'
import type { Mesh } from './mesh'
import { openingPartMesh } from './mesh'
import type { GlbPartFacts } from './glbFacts'
import { leafHinge, leafMotion, openAngle, turnAboutUp, yUpOf, type GlbDoorMode } from './glbNodes'
import { limit } from '../tolerances'

/** One leaf as a node: its mesh, the point its node stands at, its turn or its move past that point, and what its extras add. */
export interface DoorLeaf {
  readonly mesh: Mesh
  readonly pivot: Vec3
  /** A swinging leaf turned open: a unit quaternion about up. */
  readonly rotation?: readonly number[]
  /** A sliding leaf slid open: how far its node stands past its pivot, in the model's frame. */
  readonly shift?: Vec3
  readonly extras: Readonly<Record<string, unknown>>
}

const round9 = (v: number): number => Math.round(v * 1e9) / 1e9 + 0
const plain = (p: Vec3): number[] => [round9(p.x), round9(p.y), round9(p.z)]
/** The axis a leaf turns about, in its node's own frame: up. */
const TURN_AXIS = [0, 1, 0]

const unit = (v: Vec2): Vec2 => {
  const length = Math.hypot(v.x, v.y)
  return length > 0 ? { x: v.x / length, y: v.y / length } : { x: 1, y: 0 }
}
const middle = (leaf: SceneOpeningPart): Vec2 => ({
  x: leaf.outline.reduce((s, p) => s + p.x, 0) / leaf.outline.length,
  y: leaf.outline.reduce((s, p) => s + p.y, 0) / leaf.outline.length
})
/** The way a leaf's outline runs along its wall (its first point to its second, `sceneOpening`), and its length that way. */
function runOf(leaf: SceneOpeningPart): { dir: Vec2; length: number } {
  const [p0, p1] = leaf.outline as [Vec2, Vec2]
  return { dir: unit({ x: p1.x - p0.x, y: p1.y - p0.y }), length: Math.hypot(p1.x - p0.x, p1.y - p0.y) }
}

/** The rooms on the face a door opens toward, by the swing the plan states; undefined when it states none or its rooms are not known. */
function opensInto(facts: GlbPartFacts | undefined): readonly string[] | undefined {
  const rooms = facts?.rooms
  if (facts?.swing === undefined || rooms === undefined || Array.isArray(rooms)) return undefined
  const sides = rooms as { readonly left: readonly string[]; readonly right: readonly string[] }
  return facts.swing === 'right' ? sides.right : sides.left
}

/**
 * The leaves of one door as nodes, in the order the scene lists them, or null when its leaves
 * neither swing nor slide (a folding or rolling door), which the writer keeps as one mesh.
 */
export function doorLeaves(opening: SceneOpening, facts: GlbPartFacts | undefined, doors: GlbDoorMode): DoorLeaf[] | null {
  const motion = leafMotion(opening)
  if (motion !== 'swings' && motion !== 'slides') return null
  const leaves = opening.parts.filter((p) => p.part === 'leaf' && p.top > p.bottom)
  const meshes = leaves.map((leaf) => openingPartMesh({ ...opening, parts: [leaf] }, 'leaf'))
  const count = { gridLeaves: leaves.length }
  const out: DoorLeaf[] = []

  if (motion === 'swings') {
    const into = opensInto(facts)
    const angle = limit('doorOpenAngle')
    for (const [k, leaf] of leaves.entries()) {
      const mesh = meshes[k]
      if (!mesh) continue
      const hinge = leafHinge(opening, leaf, facts?.swing)
      const open = doors === 'open'
      out.push({
        mesh,
        pivot: hinge.at,
        ...(open ? { rotation: turnAboutUp(hinge.opens * openAngle()) } : {}),
        extras: {
          gridMotion: motion,
          gridOpens: hinge.opens,
          gridLeaf: k + 1,
          ...count,
          gridHinge: plain(hinge.at),
          gridAxis: TURN_AXIS,
          ...(into === undefined ? {} : { gridOpensInto: into }),
          gridAngle: open ? angle : 0,
          gridOpenAngle: angle
        }
      })
    }
    return out
  }

  // Sliding: toward the other leaf of a pair, else (a pocket door) toward the end it opens toward.
  const towardEnd = facts?.hinge === 'end'
  const along = (leaf: SceneOpeningPart): number => {
    const { dir } = runOf(leaf)
    const m = middle(leaf)
    return m.x * dir.x + m.y * dir.y
  }
  // The pair's leaf that slides open: the one farther from the end the door opens toward.
  const sliding = leaves.length === 2 ? (towardEnd === (along(leaves[0]!) < along(leaves[1]!)) ? 0 : 1) : 0
  for (const [k, leaf] of leaves.entries()) {
    const mesh = meshes[k]
    if (!mesh) continue
    const { dir, length } = runOf(leaf)
    const at = middle(leaf)
    let way: Vec2
    let travel: number
    if (leaves.length === 2) {
      const other = middle(leaves[1 - k]!)
      const d = (other.x - at.x) * dir.x + (other.y - at.y) * dir.y
      way = d >= 0 ? dir : { x: -dir.x, y: -dir.y }
      travel = Math.abs(d)
    } else {
      way = towardEnd ? dir : { x: -dir.x, y: -dir.y }
      travel = length
    }
    const slid = doors === 'open' && k === sliding ? travel : 0
    out.push({
      mesh,
      pivot: { x: at.x, y: at.y, z: leaf.bottom },
      ...(slid > 0 ? { shift: { x: way.x * slid, y: way.y * slid, z: 0 } } : {}),
      extras: {
        gridMotion: motion,
        gridLeaf: k + 1,
        ...count,
        gridSlideAxis: yUpOf({ x: way.x, y: way.y, z: 0 }).map(round9),
        gridTravel: round9(travel),
        gridSlid: round9(slid)
      }
    })
  }
  return out
}
