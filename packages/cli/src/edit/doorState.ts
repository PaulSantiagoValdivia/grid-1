/**
 * A door's state set and taken off (ARE-104, `grid_set_door_state`): "the north stair is closed
 * for three months", "the plant room door is kept locked", "the side door is exit only", and back
 * again, without taking the door out of the plan. The state is the opening's `state`
 * (`DOOR_STATES`), which the route graph alone reads (`floorGraph`): routes, the walk and the
 * way-out check follow it. `in-use` takes it out.
 *
 * A window is never a way through, so it takes no state. Doors already in the state asked for are
 * said as such; when every door named is, the change is refused, so nothing is written for nothing.
 *
 * Pure: the plan as read in, a patch out.
 */
import { english, joined, name, said, type Value } from '@ongrid/floorplan/messages'
import type { DoorState, Opening } from '@ongrid/floorplan/types/floorplan'
import type { Survey } from '../quantities/survey'
import { emptyPatch, type OpeningChange, type Patch } from './edits'
import { EditRefused } from './refused'

/** The state asked for: one of `DOOR_STATES`, or `in-use` to take it off. */
export type DoorStateAsked = DoorState | 'in-use'

const kindOf = (opening: Opening): string => (opening.type === 'door' ? 'door' : 'opening')
const doorsSaid = (ids: readonly string[]): Value => joined(ids.map((id) => name(id)), 'join.comma', 'join.and')

/** The doors (by id, each in the plan) set to `state`, as a patch of their openings. */
export function setDoorState(survey: Survey, doors: readonly string[], state: DoorStateAsked): Patch {
  const byId = new Map(survey.plan.openings.map((o) => [o.id, o] as const))
  const said_: string[] = []
  const already: string[] = []
  const changes = new Map<string, OpeningChange>()
  for (const id of [...new Set(doors)]) {
    const opening = byId.get(id)!
    if (opening.type === 'window') throw new EditRefused(english(said('edit.doorState.window', { via: name(id) })))
    const now = opening.state ?? 'in-use'
    if (now === state) {
      already.push(id)
      continue
    }
    const values = { kind: kindOf(opening), via: name(id) }
    if (state === 'in-use') {
      changes.set(id, { state: null })
      said_.push(english(said('edit.doorState.cleared', { ...values, was: said(`doorState.${now as DoorState}`) })))
    } else {
      changes.set(id, { state })
      said_.push(english(state === 'exit-only' ? said('edit.doorState.exitOnly', values) : said('edit.doorState.closed', { ...values, state: said(`doorState.${state}`) })))
    }
  }
  if (changes.size === 0) throw new EditRefused(english(said('edit.doorState.unchanged', { doors: doorsSaid(already) })))
  if (already.length > 0) said_.push(english(said('edit.doorState.already', { doors: doorsSaid(already) })))
  const patch = emptyPatch(said_)
  for (const [id, change] of changes) (patch.openings as Map<string, OpeningChange>).set(id, change)
  return patch
}
