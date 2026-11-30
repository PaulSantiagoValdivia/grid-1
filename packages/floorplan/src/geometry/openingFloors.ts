/**
 * An opening's floor on a wall through floors (LVL-38, C19).
 *
 * A wall that rises `through` floors is one wall on every floor it stands on, and its openings
 * state their sill from the wall's own floor (C2). An opening MAY instead state `floor`, one of the
 * floors its wall stands on: its sill is then measured from that floor's level, as a door of that
 * floor would be, so a core written once holds a door on every floor, and the door keeps to its
 * floor when the floors' levels change.
 *
 * `withOpeningFloors` reads every such opening into a plain one, its sill from the wall's own floor
 * and `floor` taken off, so whatever reads the result reads openings as it always has; reading a
 * read plan again changes nothing. It runs with the patterns (`expandPatterns`), the one reading
 * every reader passes. A floor the wall does not stand on is said, and that opening read from the
 * wall's own floor.
 *
 * Pure, and never throws.
 */

import type { FloorPlan, Opening, Wall } from './plan'
import type { Issue } from './validate'
import { floorOf } from './floors'
import { wallFloorIds, wallStretches } from './through'
import { english, joined, name, said } from '../messages/say'
import { withSaid } from './issueWords'

/** Whether any opening of the plan names a floor. */
export function hasOpeningFloors(plan: Pick<FloorPlan, 'openings'>): boolean {
  return plan.openings.some((o) => o.floor !== undefined)
}

/** The floors a wall stands on, or its own alone when they cannot be worked out. */
function floorsOfWall(plan: FloorPlan, wall: Wall): string[] {
  try {
    return wallFloorIds(plan, wall)
  } catch {
    return [floorOf(wall)]
  }
}

/**
 * How far above a wall's foot (its own floor's level) the wall's stretch on `floorId` starts: 0 on
 * its own floor, the floor's level less the wall's own on a floor it rises through, and null on a
 * floor it does not stand on.
 */
export function floorRise(plan: FloorPlan, wall: Wall, floorId: string): number | null {
  if (floorId === floorOf(wall)) return 0
  if (!floorsOfWall(plan, wall).includes(floorId)) return null
  try {
    const stretch = wallStretches(plan, wall).stretches.find((s) => s.floor === floorId)
    return stretch === undefined || !Number.isFinite(stretch.from) ? null : stretch.from
  } catch {
    return null
  }
}

/**
 * How high a floor's stretch of a wall is: from that floor's level to the next floor's in the
 * wall's span, or to the wall's top on its top floor; the wall's height on a wall of one floor, and
 * null on a floor the wall does not stand on.
 */
export function floorStretchHeight(plan: FloorPlan, wall: Wall, floorId: string): number | null {
  try {
    const stretch = wallStretches(plan, wall).stretches.find((s) => s.floor === floorId)
    return stretch === undefined ? null : stretch.to - stretch.from
  } catch {
    return floorId === floorOf(wall) ? wall.height : null
  }
}

/**
 * Where an opening of a plan as stated stands up its wall, in metres above the wall's foot: from
 * its sill, read from the floor it names (else the wall's own), to its head.
 */
export function openingBand(plan: FloorPlan, wall: Wall, opening: Pick<Opening, 'sill' | 'height' | 'floor'>): readonly [number, number] {
  const rise = opening.floor === undefined ? 0 : floorRise(plan, wall, opening.floor) ?? 0
  return [rise + opening.sill, rise + opening.sill + opening.height]
}

/** A height above a wall's foot, kept to the micrometre, as a person writes a length. */
const written = (metres: number): number => Number(metres.toFixed(6)) + 0

/**
 * The plan with every opening that names a floor read into a plain opening (its sill from its
 * wall's own floor, no `floor`), and what could not be read: one `opening/floor-not-on-wall` per
 * opening whose wall does not stand on the floor it names. A plan whose openings name no floor is
 * given back as it is.
 */
export function withOpeningFloors(plan: FloorPlan): { readonly plan: FloorPlan; readonly issues: readonly Issue[] } {
  if (!hasOpeningFloors(plan)) return { plan, issues: [] }
  const walls = new Map<string, Wall>()
  for (const wall of plan.walls) if (!walls.has(wall.id)) walls.set(wall.id, wall)
  const issues: Issue[] = []
  const openings = plan.openings.map((opening): Opening => {
    if (opening.floor === undefined) return opening
    const { floor, ...rest } = opening
    const wall = walls.get(opening.wall)
    // An opening on no wall is said by the drawing check (`opening/missing-wall`).
    if (wall === undefined) return rest
    const rise = floorRise(plan, wall, floor)
    if (rise === null) {
      const own = floorOf(wall)
      const on = said('issue.part.floorNotOnWall.on', { wall: name(wall.id), floors: joined(floorsOfWall(plan, wall).map((f) => name(f)), 'join.comma') })
      const sentence = said('issue.opening/floor-not-on-wall', { opening: name(opening.id), floor: name(floor), wall: name(wall.id), own: name(own), on })
      issues.push(withSaid({ entity: 'opening', id: opening.id, code: 'opening/floor-not-on-wall', severity: 'warning', message: english(sentence) }, sentence))
      return rest
    }
    return rise === 0 ? rest : { ...rest, sill: written(opening.sill + rise) }
  })
  return { plan: { ...plan, openings }, issues }
}
