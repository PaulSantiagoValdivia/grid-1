/**
 * WRT-109: a window whose top follows the roof, written `height to roof` on a window line:
 *
 *   window <id> in <room> <side>, <place>, <w> wide, sill <m>, height to roof [, fixed]
 *
 * gable glazing from the floor to the ridge as one window. The line gives no height: once the plan
 * is written, and so its roof known, the window's `height` is its highest reach above its sill
 * (`roofWindows`), and `toRoof` keeps its top on the roof's underside (`geometry/roofOpenings.ts`).
 * A window that would have no height somewhere under the roof is refused; a door, a doorless
 * opening, and a line that also gives a height or a head, are refused when read.
 *
 * Pure: the plan as written in, its windows' heights set in place.
 */
import { safeParseFloorPlan, type Opening } from '../types/floorplan'
import { headLow, headReach, openingHead } from '../geometry/roofOpenings'
import { tolerance } from '../geometry/tolerances'
import { english, num, said } from '../messages/say'
import { f2 } from './words'

/** Why a line's `height to roof` cannot be read, or null when it can. */
export function toRoofRefused(line: number, kind: Opening['type'], id: string, sized: boolean): string | null {
  if (kind !== 'window') return english(said('rooms.toRoof.kind', { line, kind, id }))
  return sized ? english(said('rooms.toRoof.sized', { line, id })) : null
}

/** Sets each window that follows the roof to its reach above its sill, on the plan as written; says each that would have no height. */
export function roofWindows(plan: { walls: readonly unknown[]; openings: Opening[] }): { problems: { id: string; message: string }[] } {
  const problems: { id: string; message: string }[] = []
  if (!plan.openings.some((o) => o.toRoof === true)) return { problems }
  const parsed = safeParseFloorPlan(plan)
  if (parsed === null) return { problems }
  const walls = new Map(parsed.walls.map((w) => [w.id, w]))
  for (const written of plan.openings) {
    if (written.toRoof !== true) continue
    const opening = parsed.openings.find((o) => o.id === written.id)
    const wall = walls.get(written.wall)
    if (opening === undefined || wall === undefined) continue
    const head = openingHead(parsed, opening, wall)
    if (head === null) continue
    if (!(headLow(head) > opening.sill + tolerance('noLength'))) {
      problems.push({ id: written.id, message: english(said('rooms.toRoof.under', { id: written.id, low: num(f2(headLow(head))), sill: num(f2(opening.sill)) })) })
      continue
    }
    ;(written as { height: number }).height = Math.round((headReach(head) - opening.sill) * 10000) / 10000
  }
  return { problems }
}
