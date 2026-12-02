/**
 * The rooms and routes that need to be accessible, marked and taken off (WRT-107,
 * `grid_mark_accessible`): a patch of the plan's own `accessible` (C14), as every change is. Rooms
 * and routes come from the call's own arguments or as rooms text's accessible lines
 * (`accessibleOfLine` in `rooms/accessible.ts`), so a call and a line mark the same thing.
 *
 * What `unmark`, `unmark_routes` or `replace` takes off goes first; then each room and route is
 * added, once: one marked already is said and kept where it is. A room the plan does not have
 * refuses the whole call, with nothing written (a line of rooms text keeps it and says so; a call
 * is asked to name the room it means). It is a mark of what is needed, never a finding.
 */
import { english, joined, said, type Said } from '@ongrid/floorplan/messages'
import { likelyMeant } from '@ongrid/floorplan/types/nearest'
import type { Accessible, AccessibleRoute } from '@ongrid/floorplan/types/floorplan'
import type { Survey } from '../quantities/survey'
import { emptyPatch, type Patch } from './edits'
import { EditRefused } from './refused'

export interface AccessibleRequest {
  /** Rooms to mark, each with where it came from, to lead a refusal (`rooms[1]`, `lines[0]`). */
  readonly rooms: readonly { readonly id: string; readonly from: string }[]
  /** Routes to mark, the same way. */
  readonly routes: readonly { readonly route: AccessibleRoute; readonly from: string }[]
  /** Rooms whose mark is taken off. */
  readonly unmark: readonly string[]
  /** Routes taken off. */
  readonly unmarkRoutes: readonly AccessibleRoute[]
  /** Every mark taken off first. */
  readonly replace: boolean
}

const refuse = (sentence: Said): never => {
  throw new EditRefused(english(sentence))
}
const sameRoute = (a: AccessibleRoute, b: AccessibleRoute): boolean => a.to === b.to && a.from === b.from
const fromWords = (route: AccessibleRoute): Said | string => (route.from === undefined ? '' : said('edit.accessible.fromRoom', { room: route.from }))
const routeWords = (route: AccessibleRoute): string => `${route.from === undefined ? '' : `${route.from} `}to ${route.to}`

/** The plan's accessible mark with the ones named taken off and the new ones added, a line for each. */
export function markAccessible(survey: Survey, request: AccessibleRequest): Patch {
  const plan = survey.plan
  if (request.rooms.length === 0 && request.routes.length === 0 && request.unmark.length === 0 && request.unmarkRoutes.length === 0 && !request.replace) refuse(said('edit.accessible.nothing'))
  const before = plan.accessible ?? {}
  let rooms = request.replace ? [] : [...(before.rooms ?? [])]
  let routes = request.replace ? [] : [...(before.routes ?? [])]
  const lines: string[] = request.replace && (before.rooms !== undefined || before.routes !== undefined) ? [english(said('edit.accessible.cleared'))] : []
  for (const [k, id] of request.unmark.entries()) {
    if (!rooms.includes(id)) refuse(said('edit.accessible.notMarked', { from: `unmark[${k}]`, what: id, list: joined(rooms.length === 0 ? ['-'] : rooms, 'join.comma') }))
    rooms = rooms.filter((r) => r !== id)
    lines.push(english(said('edit.accessible.unmarked', { room: id })))
  }
  for (const [k, route] of request.unmarkRoutes.entries()) {
    if (!routes.some((r) => sameRoute(r, route))) refuse(said('edit.accessible.notMarked', { from: `unmark_routes[${k}]`, what: routeWords(route), list: joined(routes.length === 0 ? ['-'] : routes.map(routeWords), 'join.comma') }))
    routes = routes.filter((r) => !sameRoute(r, route))
    lines.push(english(said('edit.accessible.unmarkedRoute', { from: fromWords(route), to: route.to })))
  }
  const ids = plan.rooms.map((r) => r.id)
  const known = new Set(ids)
  const room = (id: string, from: string): void => {
    if (known.has(id)) return
    const meant = likelyMeant(id, ids)
    refuse(said('edit.accessible.unknownRoom', { from, room: id, nearest: meant === null ? '' : said('edit.accessible.nearest', { nearest: meant }) }))
  }
  for (const { id, from } of request.rooms) {
    room(id, from)
    if (rooms.includes(id)) {
      lines.push(english(said('edit.accessible.already', { what: id })))
      continue
    }
    rooms.push(id)
    lines.push(english(said('edit.accessible.room', { room: id })))
  }
  for (const { route, from } of request.routes) {
    if (route.from !== undefined) room(route.from, from)
    room(route.to, from)
    if (routes.some((r) => sameRoute(r, route))) {
      lines.push(english(said('edit.accessible.already', { what: routeWords(route) })))
      continue
    }
    routes.push(route)
    lines.push(english(said('edit.accessible.route', { from: fromWords(route), to: route.to })))
  }
  const accessible: Accessible = { ...(rooms.length === 0 ? {} : { rooms }), ...(routes.length === 0 ? {} : { routes }) }
  const none = rooms.length === 0 && routes.length === 0
  lines.push(english(said(none ? 'edit.accessible.none' : 'edit.accessible.note')))
  return {
    ...emptyPatch(lines),
    plan: { accessible: none ? null : accessible },
    extra: { accessible: { rooms, routes } },
  }
}
