/**
 * ARE-104: the doors a route leaves out for their state (an opening's `state`, read by the route
 * graph alone, `floorGraph`): on the floors it crosses, each door locked or out of use, and, on a
 * way that is not a way out, each exit-only door. Said under a route's answer and listed in its
 * data (`doorStates`), found or not, so a route that goes round a closed stair says why.
 */
import { joined, name, say, said } from '@ongrid/floorplan/messages'
import { wayGraph } from './measure'
import { roomCalledById, type Survey } from './survey'

export interface DoorLeftOut {
  readonly via: string
  readonly state: 'locked' | 'out-of-use' | 'exit-only'
  readonly between: readonly string[]
}

/** The doors left out for their state on `floors`; the exit-only ones only when the way is not a way out. */
export function doorsLeftOut(survey: Survey, floors: readonly string[], out: boolean): DoorLeftOut[] {
  const found: DoorLeftOut[] = []
  for (const floor of [...new Set(floors)]) {
    const graph = wayGraph(survey, floor, true)
    for (const door of graph.closed) found.push({ via: door.opening, state: door.state, between: door.rooms })
    if (out) continue
    for (const via of graph.exitOnly) {
      const rooms = [...graph.next].flatMap(([room, ways]) => (ways.some((w) => w.via === via) ? [room] : []))
      found.push({ via, state: 'exit-only', between: [...new Set(rooms)].sort() })
    }
  }
  return found
}

/** One line per door left out, in Grid's words. */
export function doorsLeftOutLines(survey: Survey, doors: readonly DoorLeftOut[]): string[] {
  return doors.map((door) => {
    const kind = survey.plan.openings.find((o) => o.id === door.via)?.type === 'door' ? 'door' : 'opening'
    const rooms = joined(door.between.map((id) => ({ name: roomCalledById(survey, id) })), 'join.and')
    const values = { kind, via: name(door.via), rooms, state: said(`doorState.${door.state}`) }
    return say('en', door.state === 'exit-only' ? 'route.doorState.exitOnly' : 'route.doorState.closed', values)
  })
}
