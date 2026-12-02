/**
 * WRT-104: a glass wall in plan. A wall whose type is glazed (`wallGlazed`: a curtain wall, a
 * glazed partition) is drawn as glass, not as solid wall: its cut filled as a window's is, and
 * one glass line along the middle of each of its solid runs, straight or along its curve, broken
 * where a door or window stands in it. The drawing draws these lines and works out none.
 *
 * Pure: no React, no Three, no DOM.
 */
import type { FloorPlan, Opening, Wall } from './plan'
import type { Vec2 } from './vec2'
import { curvePointAt, curveStationsBetween, wallCurve } from './arc'
import { wallGlazed } from './partTypes'
import { wallParts, wallPointAt } from './wall'

/** The glass lines of a glazed wall, one per solid run along its middle; null for a wall that is not glass. */
export function glassLines(plan: Pick<FloorPlan, 'types'>, wall: Wall, openings: readonly Opening[]): readonly (readonly Vec2[])[] | null {
  if (wall.virtual === true || !wallGlazed(plan, wall)) return null
  const curve = wallCurve(wall)
  return wallParts(wall, openings)
    .filter((part) => part.kind === 'solid' && part.to > part.from)
    .map((part) => (curve === null ? [wallPointAt(wall, part.from), wallPointAt(wall, part.to)] : curveStationsBetween(curve, part.from, part.to).map((s) => curvePointAt(curve, s))))
}
