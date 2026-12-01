/**
 * ARE-92: massing in 3D. A massing floor (C17: an outline and no walls, `isMassing`) is drawn as
 * a solid block from its floor to its ceiling, so a block of storeys reads as stacked volumes and
 * not as bare plates; and the 3D camera frames the floors' outlines as well as the walls, so a
 * plan of massing alone, which has no walls, is framed at all.
 *
 * Kept apart from `planBounds`, which the ground and `grid write` read as the walls' extent.
 * Pure: a plan in, plain data out. Never throws on a plan the schema reads.
 */
import type { FloorPlan } from './plan'
import type { SceneSolid } from './scene3d'
import { computeBounds, planBounds, type Bounds } from './floorplan'
import { floorElevations } from './elevations'
import { planFloors, wholePlan } from './floors'
import { isMassing, statedOutline } from './massing'
import type { Vec2 } from './vec2'

/**
 * The floor a scene is built for: the slice's own, else the plan's one floor; null for a whole
 * plan of several floors, which is never drawn as one storey.
 */
function sceneFloor(plan: FloorPlan): string | null {
  const { floor } = wholePlan(plan)
  if (floor !== null) return floor
  const floors = planFloors(plan)
  return floors.length === 1 ? floors[0]!.id : null
}

/**
 * The block a massing floor is drawn as: its outline, solid from its floor (0, the storey's own
 * height) to its clear height. Null when the floor is not massing.
 */
export function massingBlock(plan: FloorPlan): SceneSolid | null {
  const floor = sceneFloor(plan)
  if (floor === null || !isMassing(plan, floor)) return null
  const outline = statedOutline(plan, floor)
  if (outline === null) return null
  const ring = outline[0]!.slice(0, -1).map(([x, y]): Vec2 => ({ x, y }))
  const height = floorElevations(wholePlan(plan).whole).floors.get(floor)?.clearHeight ?? 0
  if (!(height > 0)) return null
  return { pieces: [{ outline: ring, holes: [] }], bottom: 0, top: height }
}

/**
 * What the 3D camera frames: the walls (`planBounds`) and every outline a floor states. A plan
 * with neither gives the empty bounds `planBounds` gives.
 */
export function framedBounds(plan: FloorPlan): Bounds {
  const walls = planBounds(plan)
  const outlines = (plan.floors ?? []).flatMap((floor) => (floor.outline ?? []).filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1])).map(([x, y]): Vec2 => ({ x, y })))
  if (outlines.length === 0) return walls
  return computeBounds(plan.walls.length === 0 ? outlines : [walls.min, walls.max, ...outlines])
}
