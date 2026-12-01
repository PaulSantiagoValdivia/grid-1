/**
 * CMD-100: a floor of the plan's list found by its id without reading the list through. A site
 * of hundreds of buildings has a thousand floors or more, and the geometry asks for one floor's
 * record (its outline, its level) for every floor in turn: read through each time, that grows
 * with the square of the floors.
 *
 * A frozen list (a loaded plan's, which never changes in place) is indexed once and the index
 * kept with it; a list that may still change is read through as before. The first entry of an
 * id wins, as `Array.prototype.find` gives it.
 */
import type { Floor } from '../types/floorplan'

const indexes = new WeakMap<readonly Floor[], ReadonlyMap<string, Floor>>()

/** The floor `id` names in `floors`, the first of that id, or undefined. */
export function floorById(floors: readonly Floor[] | undefined, id: string): Floor | undefined {
  if (floors === undefined) return undefined
  if (!Object.isFrozen(floors)) return floors.find((floor) => floor.id === id)
  let index = indexes.get(floors)
  if (index === undefined) {
    const byId = new Map<string, Floor>()
    for (const floor of floors) if (!byId.has(floor.id)) byId.set(floor.id, floor)
    index = byId
    indexes.set(floors, index)
  }
  return index.get(id)
}
